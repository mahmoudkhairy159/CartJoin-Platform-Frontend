import { type ComponentFixture, TestBed } from '@angular/core/testing';
import { LiveProduct } from './live-product';
import { guestDemo, GuestResponseError, type Frame } from './product-demo-client';

describe('Guest tour input', () => {
  let fixture: ComponentFixture<LiveProduct>;
  let viewer: LiveProduct;
  let frame: Frame;

  beforeEach(async () => {
    frame = {
      id: 'demo', title: 'Products', path: '/products', width: 720, height: 460,
      image: 'data:image/png;base64,AA==', actions: [], canBack: true, textField: null,
    };
    vi.stubGlobal('Image', class { src = ''; decode() { return Promise.resolve(); } });
    vi.stubGlobal('ResizeObserver', class { observe() {} disconnect() {} });
    vi.spyOn(Element.prototype, 'clientWidth', 'get').mockReturnValue(frame.width);
    vi.spyOn(Element.prototype, 'clientHeight', 'get').mockReturnValue(frame.height);
    vi.spyOn(guestDemo, 'open').mockResolvedValue(frame);
    vi.spyOn(guestDemo, 'release').mockImplementation(() => {});
    fixture = TestBed.createComponent(LiveProduct);
    viewer = fixture.componentInstance;
    fixture.detectChanges();
    await vi.waitFor(() => expect(viewer.ready()).toBe(true));
  });

  afterEach(() => {
    fixture.destroy();
    vi.restoreAllMocks();
    vi.unstubAllGlobals();
  });

  it('waits for the routed chapter and measures the new workspace before opening one session', async () => {
    fixture.componentRef.setInput('startView', 'catalog');
    fixture.detectChanges();
    await vi.waitFor(() => expect(viewer.ready()).toBe(true));
    const opens = vi.mocked(guestDemo.open).mockClear();
    const picked = vi.fn();
    viewer.roleChange.subscribe(picked);
    viewer.switchRole('user');
    fixture.detectChanges();
    expect(picked).toHaveBeenCalledWith('user');
    expect(opens).not.toHaveBeenCalled();
    expect(viewer.role()).toBe('tenant');

    const viewport = { width: 1080, height: 690 };
    fixture.nativeElement.querySelector('.inline-screen').style.setProperty('--demo-storefront-overview-width', '1080');
    opens.mockResolvedValueOnce({ ...frame, ...viewport });
    fixture.componentRef.setInput('role', 'user');
    fixture.componentRef.setInput('startView', 'shop');
    fixture.detectChanges();
    await vi.waitFor(() => expect(opens).toHaveBeenCalledTimes(1));
    expect(opens).toHaveBeenCalledWith('user', 'en', viewport, 'shop', expect.any(AbortSignal));
    await vi.waitFor(() => expect(viewer.ready()).toBe(true));
  });

  it.each(['en', 'ar'] as const)('reuses the responsive %s preview on failure and can switch workspaces offline', async (lang) => {
    let fail!: (error: Error) => void;
    const opens = vi.mocked(guestDemo.open).mockClear();
    opens.mockImplementationOnce(() => new Promise<Frame>((_, reject) => { fail = reject; }));
    fixture.componentRef.setInput('lang', lang);
    fixture.componentRef.setInput('role', 'user');
    fixture.detectChanges();
    await vi.waitFor(() => expect(opens).toHaveBeenCalledTimes(1));
    fixture.detectChanges();
    const root: HTMLElement = fixture.nativeElement;
    const poster = root.querySelector('img.poster');
    expect(poster?.getAttribute('src')).toBe(`/tour-screens/user-home-native-${lang}.webp`);
    expect(poster?.getAttribute('srcset')).toContain(`/tour-screens/user-home-native-${lang}-480w.webp`);
    fail(new Error('Renderer unavailable'));
    await vi.waitFor(() => expect(viewer.error()).toBe(true));
    fixture.detectChanges();
    expect(root.querySelector('img.saved-image')).toBe(poster);

    opens.mockRejectedValueOnce(new Error('Renderer unavailable'));
    fixture.componentRef.setInput('role', 'vendor');
    fixture.componentRef.setInput('startView', 'settlements');
    fixture.detectChanges();
    await vi.waitFor(() => expect(opens).toHaveBeenCalledTimes(2));
    await vi.waitFor(() => expect(viewer.error()).toBe(true));
    fixture.detectChanges();
    expect(root.querySelector('img.saved-image')?.getAttribute('src')).toBe(`/tour-screens/vendor-settlements-${lang}.webp`);
  });

  it('uses the same localized workspace name in the picker and the fixed feature view', async () => {
    fixture.componentRef.setInput('lang', 'ar');
    fixture.componentRef.setInput('role', 'vendor');
    fixture.componentRef.setInput('startView', 'settlements');
    fixture.detectChanges();
    await vi.waitFor(() => expect(viewer.ready()).toBe(true));
    const root = fixture.nativeElement as HTMLElement;
    const name = root.querySelector('cj-workspace-picker .name')?.textContent;
    expect(name).toBe('بوابة البائع');
    fixture.componentRef.setInput('showSwitcher', false);
    fixture.detectChanges();
    expect(root.querySelector('.role-label')?.textContent).toBe(name);
    expect(root.querySelector('cj-workspace-picker')).toBeNull();
  });

  it('shows the composer only for a remote text field, including an unnamed field', async () => {
    const action = vi.spyOn(guestDemo, 'action');
    const composer = () => fixture.nativeElement.querySelector('.field-composer');
    expect(composer()).toBeNull();

    action.mockResolvedValueOnce({ ...frame, textField: '' });
    await viewer.send({ type: 'activate', id: '1' });
    fixture.detectChanges();
    expect(composer()?.querySelector('label')?.textContent).toContain('Selected field');
    viewer.inputText.set('draft');

    action.mockResolvedValueOnce({ ...frame, textField: 'Product name' });
    await viewer.send({ type: 'click', x: .4, y: .5 });
    fixture.detectChanges();
    expect(composer()?.querySelector('label')?.textContent).toContain('Product name');
    expect(viewer.inputText()).toBe('');

    action.mockResolvedValueOnce(frame);
    await viewer.send({ type: 'home' });
    fixture.detectChanges();
    expect(composer()).toBeNull();
  });

  it('lets visitors browse saved screens in their language and retry a failed live tour', async () => {
    fixture.componentRef.setInput('lang', 'ar');
    fixture.componentRef.setInput('role', 'user');
    fixture.componentRef.setInput('startView', 'shop');
    vi.mocked(guestDemo.open).mockRejectedValueOnce(new Error('Renderer unavailable'));
    fixture.detectChanges();
    await vi.waitFor(() => expect(viewer.error()).toBe(true));
    fixture.detectChanges();

    const root: HTMLElement = fixture.nativeElement;
    const recordedImage = () => root.querySelector('img.saved-image')?.getAttribute('src');
    expect(recordedImage()).toBe('/tour-screens/user-shop-native-ar.webp');
    expect(root.querySelector('cj-screen-actions')).toBeNull();
    root.querySelector<HTMLButtonElement>('button[aria-label="الشاشة التالية"]')!.click();
    fixture.detectChanges();
    expect(recordedImage()).toBe('/tour-screens/user-product-slug-native-ar.webp');
    root.querySelector<HTMLButtonElement>('.reconnect')!.click();
    await vi.waitFor(() => expect(viewer.ready()).toBe(true));
    fixture.detectChanges();
    expect(root.querySelector('.recorded-controls')).toBeNull();
    expect(root.querySelector('cj-screen-actions')).not.toBeNull();
  });

  it('reopens an expired session without repeating its last command', async () => {
    const action = vi.spyOn(guestDemo, 'action').mockRejectedValue(new GuestResponseError(404));
    const opens = vi.mocked(guestDemo.open);
    opens.mockClear();
    await viewer.send({ type: 'click', x: 0.2, y: 0.3 });
    fixture.detectChanges();
    await vi.waitFor(() => expect(opens).toHaveBeenCalledTimes(1));
    await vi.waitFor(() => expect(viewer.ready()).toBe(true));
    expect(action).toHaveBeenCalledTimes(1);
  });

  it('lets the IME finish before inserting text, then forwards a deliberate Enter', async () => {
    frame = { ...frame, textField: 'بحث' };
    const action = vi.spyOn(guestDemo, 'action').mockResolvedValue(frame);
    await viewer.send({ type: 'activate', id: '1' });
    action.mockClear();
    viewer.inputText.set('وعاء');

    const composing = new KeyboardEvent('keydown', { key: 'Enter', isComposing: true, cancelable: true });
    await viewer.submitText(composing);
    expect(composing.defaultPrevented).toBe(false);
    expect(action).not.toHaveBeenCalled();
    expect(viewer.inputText()).toBe('وعاء');

    await viewer.submitText();
    expect(viewer.inputText()).toBe('');
    await viewer.submitText();
    expect(action.mock.calls.map(([, command]) => command)).toEqual([
      { type: 'text', text: 'وعاء' },
      { type: 'key', key: 'Enter' },
    ]);
  });

  it('finishes buffered characters and editing keys in order before leaving the field', async () => {
    frame = { ...frame, textField: 'Search' };
    const action = vi.spyOn(guestDemo, 'action').mockResolvedValue(frame);
    await viewer.send({ type: 'activate', id: '1' });
    action.mockClear();

    let releaseText!: (updated: Frame) => void;
    action.mockImplementationOnce(() => new Promise<Frame>((resolve) => { releaseText = resolve; }));
    for (const key of ['a', 'b', 'Backspace', 'Enter']) {
      viewer.key(new KeyboardEvent('keydown', { key, cancelable: true }));
    }
    const leaving = viewer.send({ type: 'back' });
    expect(action.mock.calls.map(([, command]) => command)).toEqual([{ type: 'text', text: 'ab' }]);

    releaseText(frame);
    await leaving;
    expect(action.mock.calls.map(([, command]) => command)).toEqual([
      { type: 'text', text: 'ab' },
      { type: 'key', key: 'Backspace' },
      { type: 'key', key: 'Enter' },
      { type: 'back' },
    ]);
  });
});
