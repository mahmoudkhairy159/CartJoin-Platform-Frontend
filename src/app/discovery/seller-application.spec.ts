import { TestBed } from '@angular/core/testing';
import { of, Subject, throwError } from 'rxjs';
import { Discovery } from './discovery';
import { PlatformApi } from '../platform-api';

describe('Seller application', () => {
  function start(lang: 'en' | 'ar' = 'en') {
    const api = {
      discoverStores: vi.fn(() => of({ items: [], pagination: { next_cursor: null } })),
      applyAsSeller: vi.fn(() => of<void>(undefined)),
      verifySeller: vi.fn(() => of<void>(undefined)),
    };
    TestBed.configureTestingModule({ providers: [{ provide: PlatformApi, useValue: api }] });
    const fixture = TestBed.createComponent(Discovery);
    fixture.componentRef.setInput('lang', lang);
    fixture.detectChanges();
    const root = fixture.nativeElement as HTMLElement;
    const container = root.querySelector<HTMLDetailsElement>('.seller-application')!;
    container.open = true;
    const field = (name: string) => container.querySelector<HTMLInputElement>(`input[name="${name}"]`)!;
    const fill = (name: string, value: string) => {
      const input = field(name);
      input.value = value;
      input.dispatchEvent(new Event('input', { bubbles: true }));
    };
    const submit = () => {
      container.querySelector('form')!.dispatchEvent(new SubmitEvent('submit', { cancelable: true }));
      fixture.detectChanges();
    };
    const credentials = () => {
      fill('code', 'Z'.repeat(48));
      fill('password', 'Test-Private23!');
      fill('password_confirmation', 'Test-Private23!');
    };
    fill('email', 'seller@example.test');
    fill('phone', '+201234567890');
    fill('name_en', 'Notebooks');
    fill('name_ar', 'دفاتر');
    fill('owner_name', 'Shop Owner');
    return { fixture, api, container, field, fill, submit, credentials };
  }

  afterEach(() => vi.useRealTimers());

  it('validates phone and names and sends a single request while pending', () => {
    const { api, fill, submit, container } = start();
    fill('phone', '123');
    submit();
    expect(api.applyAsSeller).not.toHaveBeenCalled();
    expect(container.querySelector('[role=alert]')?.textContent).toContain('country');
    fill('phone', '+201234567890');
    fill('name_ar', 'د');
    submit();
    expect(api.applyAsSeller).not.toHaveBeenCalled();
    fill('name_ar', 'دفاتر');
    const pending = new Subject<void>();
    api.applyAsSeller.mockReturnValueOnce(pending);
    submit();
    submit();
    expect(api.applyAsSeller).toHaveBeenCalledTimes(1);
    pending.complete();
  });

  it('explains password requirements and confirmation before verifying and handles a rejected code', () => {
    const { api, fill, submit, container, credentials } = start();
    submit();
    credentials();
    fill('password', 'alllowercase123');
    fill('password_confirmation', 'alllowercase123');
    submit();
    expect(api.verifySeller).not.toHaveBeenCalled();
    expect(container.textContent).toContain('12');
    credentials();
    fill('password_confirmation', 'SomethingElse1!');
    submit();
    expect(container.querySelector('[role=alert]')?.textContent).toContain('match');
    credentials();
    api.verifySeller.mockReturnValueOnce(throwError(() => ({
      status: 422, error: { message: 'private server detail', errors: { code: ['invalid'] } },
    })));
    submit();
    expect(container.querySelector('[role=alert]')?.textContent).toContain('code');
    expect(container.textContent).not.toContain('private server detail');
    submit();
    expect(container.textContent).toContain('awaiting review');
    expect(container.querySelector('[name=password]')).toBeNull();
  });

  it('keeps only the application details across retries and enforces the resend interval in Arabic', () => {
    vi.useFakeTimers();
    const { fixture, api, field, container, submit, credentials } = start('ar');
    submit();
    credentials();
    const resend = container.querySelector<HTMLButtonElement>('[data-resend]')!;
    expect(resend.disabled).toBe(true);
    expect(container.textContent).toContain('دقيقة');
    vi.advanceTimersByTime(60_000);
    fixture.detectChanges();
    expect(resend.disabled).toBe(false);
    resend.click();
    fixture.detectChanges();
    expect(api.applyAsSeller).toHaveBeenCalledTimes(2);
    expect(api.applyAsSeller.mock.calls[1]).toEqual(api.applyAsSeller.mock.calls[0]);
    expect(field('password').value).toBe('');
    expect(field('code').value).toBe('');
    container.querySelector<HTMLButtonElement>('[data-edit]')!.click();
    fixture.detectChanges();
    expect(field('name_en').value).toBe('Notebooks');
    expect(field('phone').value).toBe('+201234567890');
    expect(field('name_ar').value).toBe('دفاتر');
  });
});
