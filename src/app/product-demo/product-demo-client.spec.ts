import { guestDemo, type Frame } from './product-demo-client';

describe('Guest tour connection', () => {
  const viewport = { width: 800, height: 500 };
  const respond = (path: string, actions: Frame['actions'] = []) => Response.json({
    ...viewport, path, actions, id: 'sample', image: 'data:image/png;base64,AA==', canBack: false,
  });

  afterEach(() => {
    vi.unstubAllGlobals();
    vi.useRealTimers();
  });

  it.each([['en', 'Shop'], ['ar', 'المتجر']] as const)(
    'opens the localized storefront from a legacy renderer home in %s', async (lang, label) => {
      const fetch = vi.fn()
        .mockResolvedValueOnce(respond('/', [{ id: '8', kind: 'a', label }]))
        .mockResolvedValueOnce(respond('/'))
        .mockResolvedValueOnce(respond('/shop'));
      vi.stubGlobal('fetch', fetch);
      expect((await guestDemo.open('user', lang, viewport, 'shop')).path).toBe('/shop');
      expect(fetch.mock.calls.map(([, init]) => JSON.parse(init.body))).toEqual([
        { role: 'user', lang, ...viewport, view: 'shop' },
        { type: 'activate', id: '8' },
        { type: 'resize', ...viewport },
      ]);
    },
  );

  it('recovers from a temporarily unavailable proxy with one anonymous session retry', async () => {
    vi.useFakeTimers();
    const fetch = vi.fn()
      .mockResolvedValueOnce(new Response('', { status: 502 }))
      .mockResolvedValueOnce(respond('/shop'));
    vi.stubGlobal('fetch', fetch);
    const opening = guestDemo.open('user', 'en', viewport, 'shop');
    await vi.runAllTimersAsync();
    expect((await opening).path).toBe('/shop');
    expect(fetch).toHaveBeenCalledTimes(2);
    expect(fetch.mock.calls.every(([, init]) => init.credentials === 'omit')).toBe(true);
  });

  it('releases a workspace allocated after the visitor switched tours', async () => {
    const controller = new AbortController();
    let respondToOpen!: (response: Response) => void;
    const fetch = vi.fn().mockReturnValueOnce(new Promise<Response>(resolve => { respondToOpen = resolve; }))
      .mockResolvedValueOnce(new Response());
    vi.stubGlobal('fetch', fetch);
    const opening = guestDemo.open('user', 'ar', viewport, 'shop', controller.signal);
    controller.abort();
    respondToOpen(respond('/shop'));
    await expect(opening).rejects.toMatchObject({ name: 'AbortError' });
    expect(fetch).toHaveBeenLastCalledWith('/product-demo/sessions/sample', expect.objectContaining({ method: 'DELETE' }));
  });

  it('honors a busy renderer without automatically requesting another slot', async () => {
    const fetch = vi.fn().mockResolvedValue(new Response('', { status: 429 }));
    vi.stubGlobal('fetch', fetch);
    await expect(guestDemo.open('tenant', 'en', viewport)).rejects.toMatchObject({ status: 429 });
    expect(fetch).toHaveBeenCalledTimes(1);
  });
});
