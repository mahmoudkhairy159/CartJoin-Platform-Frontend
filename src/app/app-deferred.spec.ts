import { provideHttpClient } from '@angular/common/http';
import { HttpTestingController, provideHttpClientTesting } from '@angular/common/http/testing';
import { DeferBlockBehavior, DeferBlockState, TestBed } from '@angular/core/testing';
import { of, Subject, throwError } from 'rxjs';
import { App } from './app';
import pageMeta from './page-meta.json';
import { LEGACY_CUSTOMER_AUTH_CAPABILITIES, PlatformApi } from './platform-api';

describe('Public page loading', () => {
  const stores = vi.fn();
  const plans = vi.fn();
  const applicationStatus = vi.fn();
  const purchases = vi.fn();
  const session = vi.fn();
  const emptyPage = { items: [], pagination: { current_page: 1, last_page: 1, total: 0, per_page: 20 } };

  beforeEach(() => {
    sessionStorage.clear();
    vi.stubGlobal('ResizeObserver', class { observe() {} disconnect() {} });
    vi.spyOn(window, 'scrollTo').mockImplementation(() => {});
    plans.mockReset().mockReturnValue(of(emptyPage));
    purchases.mockReset().mockReturnValue(of(emptyPage));
    session.mockReset().mockReturnValue(of({ data: { name: 'Example' } }));
    stores.mockReset().mockReturnValue(of({ items: [], pagination: { next_cursor: null } }));
    TestBed.configureTestingModule({
      deferBlockBehavior: DeferBlockBehavior.Manual,
      providers: [
        provideHttpClient(),
        provideHttpClientTesting(),
        {
          provide: PlatformApi,
          useValue: {
            plans, applicationStatus, purchases, session, discoverStores: stores,
            customerSessions: () => of({
              items: [{ id: 17, current: true, surface: 'platform', created_at: '2025-03-01T00:00:00Z' }],
              pagination: { current_page: 1, last_page: 1 },
            }),
            capacityPacks: () => of({ data: [] }),
            customerAuthCapabilities: () => of(LEGACY_CUSTOMER_AUTH_CAPABILITIES),
            logout: () => of({}),
          },
        },
      ],
    });
  });

  afterEach(() => {
    TestBed.inject(HttpTestingController).verify();
    sessionStorage.clear();
    vi.restoreAllMocks();
    vi.unstubAllGlobals();
    history.replaceState({}, '', '/en');
  });

  function open(path: string) {
    history.replaceState({}, '', path);
    const fixture = TestBed.createComponent(App);
    fixture.detectChanges();
    return { fixture, app: fixture.componentInstance, root: fixture.nativeElement as HTMLElement };
  }

  it('dismisses an open menu with Escape and returns focus to its toggle', async () => {
    const { fixture, root } = open('/ar');
    const toggle = root.querySelector<HTMLButtonElement>('.menu-toggle')!;
    toggle.click();
    fixture.detectChanges();
    await fixture.whenStable();
    const first = root.querySelector<HTMLAnchorElement>('#primary-nav a')!;
    expect(document.activeElement).toBe(first);
    first.dispatchEvent(new KeyboardEvent('keydown', { key: 'Escape', bubbles: true }));
    fixture.detectChanges();
    expect(toggle.getAttribute('aria-expanded')).toBe('false');
    expect(document.activeElement).toBe(toggle);
  });

  it.each([true, false])('respects reduced motion (%s) on page changes', async (reduce) => {
    vi.stubGlobal('matchMedia', (query: string) => ({
      matches: reduce && query === '(prefers-reduced-motion: reduce)',
    }));
    const { app, fixture, root } = open('/en');
    app.navigate('plans');
    fixture.detectChanges();
    await fixture.whenStable();
    expect(window.scrollTo).toHaveBeenCalledWith({ top: 0, behavior: reduce ? 'instant' : 'smooth' });
    expect(document.activeElement).toBe(root.querySelector('#main'));
  });

  it('keeps the hero interactive and the inline plans separate from the standalone pricing page', async () => {
    const { fixture, app, root } = open('/en');
    expect(root.querySelector('.cover cj-store-preview')).not.toBeNull();
    expect(root.querySelector('cj-live-product')).toBeNull();
    expect(root.querySelector('cj-plan-picker')).toBeNull();
    expect(plans).not.toHaveBeenCalled();
    expect(root.querySelector('.store-photo img')).toBeNull();
    const [photo, inline] = await fixture.getDeferBlocks();
    await photo.render(DeferBlockState.Complete);
    expect(root.querySelector('.store-photo img')?.getAttribute('src')).toContain('user-shop-native-en');
    expect(plans).not.toHaveBeenCalled();
    await inline.render(DeferBlockState.Complete);
    await fixture.whenStable();
    expect(plans).toHaveBeenCalledOnce();
    expect(root.querySelector('.request-pricing h3')).not.toBeNull();
    app.navigate('plans');
    fixture.detectChanges();
    const [standalone] = await fixture.getDeferBlocks();
    await standalone.render(DeferBlockState.Complete);
    expect(root.querySelector('.request-pricing h2')).not.toBeNull();
    expect(stores).not.toHaveBeenCalled();
  });

  it('waits for store details before fetching offers for an unselected application', async () => {
    const { fixture, app, root } = open('/en/join');
    const [application] = await fixture.getDeferBlocks();
    await application.render(DeferBlockState.Complete);
    expect(root.querySelector('#join-business')).not.toBeNull();
    app.switchLanguage();
    expect(plans).not.toHaveBeenCalled();
    app.advance();
    fixture.detectChanges();
    expect(root.querySelector('#join-plan')).not.toBeNull();
    expect(plans).toHaveBeenCalledExactlyOnceWith('ar', false, { page: 1, search: '', marketplace: false });
  });

  it('shows the same sample sale across languages without starting a renderer', () => {
    const { fixture, app, root } = open('/en');
    const preview = root.querySelector('cj-store-preview')!;
    const choices = preview.querySelectorAll('button');
    const current = () => preview.querySelector('[aria-hidden="false"]')?.textContent;
    expect(choices).toHaveLength(3);
    expect(choices[0].getAttribute('aria-pressed')).toBe('true');
    expect(current()).toContain('12 in stock');
    choices[1].click();
    fixture.detectChanges();
    expect(current()).toContain('11 in stock');
    expect(current()).toContain('1,200');
    choices[2].click();
    fixture.detectChanges();
    expect(current()).toContain('1,080');
    expect(preview.querySelectorAll('[aria-pressed="true"]')).toHaveLength(1);
    app.switchLanguage();
    fixture.detectChanges();
    expect(choices[2].getAttribute('aria-pressed')).toBe('true');
    expect(current()).toContain('مستحقات البائع');
    expect(root.querySelector('.cover-actions .line-link')?.getAttribute('href')).toBe('/docs/ar#catalog');
    expect(root.querySelector('.cover-actions .button')?.getAttribute('href')).toBe('/ar/join');
    expect(root.querySelector('cj-live-product')).toBeNull();
  });

  it('preserves a direct tour link and locale changes while loading', async () => {
    const { fixture, app, root } = open('/docs/ar#orders');
    expect(root.querySelector('main h1')?.textContent).toBe(pageMeta.workspace.ar.title);
    expect(root.querySelector('main p')?.textContent).toBe(pageMeta.workspace.ar.description);
    expect(root.querySelector('main [role="status"]')?.textContent).toContain('جارٍ التحميل');
    app.switchLanguage();
    fixture.detectChanges();
    expect(location.pathname + location.hash).toBe('/docs/en#orders');
    const [workspace] = await fixture.getDeferBlocks();
    await workspace.render(DeferBlockState.Complete);
    expect(root.querySelector('a[aria-current="step"]')?.getAttribute('href')).toBe('/docs/en#orders');
    expect(root.querySelectorAll('main#main')).toHaveLength(1);
  });

  it('retains localized page details and offers a reload if a view fails to download', async () => {
    const { fixture, app, root } = open('/ar/features');
    const reload = vi.spyOn(app, 'reloadPage').mockImplementation(() => {});
    const [features] = await fixture.getDeferBlocks();
    await features.render(DeferBlockState.Error);
    expect(root.querySelector('main h1')?.textContent).toBe(pageMeta.features.ar.title);
    expect(root.querySelector('main [role="alert"]')?.textContent).toContain('تعذّر');
    const retry = root.querySelector<HTMLButtonElement>('main button')!;
    expect(retry.textContent).toContain('إعادة تحميل الصفحة');
    retry.click();
    expect(reload).toHaveBeenCalledOnce();
  });

  it('waits for the directory before requesting stores and keeps its API retry local', async () => {
    stores.mockReturnValueOnce(throwError(() => new Error('Offline')));
    const { fixture, root } = open('/en/discover');
    expect(stores).not.toHaveBeenCalled();
    const [directory] = await fixture.getDeferBlocks();
    await directory.render(DeferBlockState.Complete);
    expect(root.querySelector('.directory-notice [role="alert"]')?.textContent).toContain('couldn’t load');
    root.querySelector<HTMLButtonElement>('.directory-notice button')!.click();
    fixture.detectChanges();
    expect(stores).toHaveBeenCalledTimes(2);
    expect(root.querySelector('.directory-notice.retry')).toBeNull();
  });

  it('keeps account sign-in usable before registration and recovery are ready', async () => {
    const { fixture, root } = open('/ar/account');
    expect(root.querySelector('#account-password')).not.toBeNull();
    expect(root.querySelector('cj-customer-auth')).toBeNull();
    const [help] = await fixture.getDeferBlocks();
    await help.render(DeferBlockState.Complete);
    expect(root.querySelector('cj-customer-auth h2')?.textContent).toContain('حساب تسوّق واحد');
    expect(root.querySelector('cj-customer-purchases')).toBeNull();
  });

  it('requests private account panels only after signing in and removes them on logout', async () => {
    const { fixture, app, root } = open('/en/account');
    const http = TestBed.inject(HttpTestingController);
    app.account.accept({ name: 'Example', token: 'verified', expires_in_minutes: 20 });
    fixture.detectChanges();
    expect(purchases).not.toHaveBeenCalled();
    const endpoint = '/api/platform/v1/customer/social-links/google';
    http.expectNone(endpoint);
    const [account] = await fixture.getDeferBlocks();
    await account.render(DeferBlockState.Complete);
    expect(purchases).toHaveBeenCalledWith('verified', 1);
    expect(stores).not.toHaveBeenCalled();
    const link = http.expectOne(endpoint);
    expect(link.request.headers.get('Authorization')).toBe('Bearer verified');
    link.flush({ data: { available: false, linked: false } });
    expect(root.querySelector('cj-customer-purchases')).not.toBeNull();
    app.account.signOut();
    fixture.detectChanges();
    expect(root.querySelector('cj-customer-purchases, cj-customer-google-link')).toBeNull();
  });

  it('waits for a verified tab session and retries a failed check before loading private panels', async () => {
    const pending = new Subject<{ data: { name: string } }>();
    session.mockReturnValueOnce(pending);
    sessionStorage.setItem('cartjoin.platform.customer', 'saved');
    const { fixture, root } = open('/en/account');
    expect(root.querySelector('.account-session-skeleton')).not.toBeNull();
    expect(await fixture.getDeferBlocks()).toHaveLength(0);
    pending.error({ status: 500 });
    fixture.detectChanges();
    expect(sessionStorage.getItem('cartjoin.platform.customer')).toBe('saved');
    expect(root.querySelector('#account-password')).toBeNull();
    expect(await fixture.getDeferBlocks()).toHaveLength(0);
    root.querySelector<HTMLButtonElement>('[data-testid="session-retry"]')!.click();
    fixture.detectChanges();
    expect(session).toHaveBeenCalledTimes(2);
    expect(session).toHaveBeenLastCalledWith('saved');
    expect(root.querySelector('.application-card h2')?.textContent).toContain('Example');
    expect(await fixture.getDeferBlocks()).toHaveLength(1);
  });

  it.each([401, 403])('clears a rejected tab session on %i before showing sign-in', (status) => {
    session.mockReturnValueOnce(throwError(() => ({ status })));
    sessionStorage.setItem('cartjoin.platform.customer', 'expired');
    const { root } = open('/ar/account');
    expect(sessionStorage.getItem('cartjoin.platform.customer')).toBeNull();
    expect(root.querySelector('#account-password')).not.toBeNull();
    expect(root.querySelector('cj-customer-purchases, cj-customer-google-link')).toBeNull();
  });

  it('formats a session timestamp in the current locale without reloading the session', () => {
    const { app } = open('/en/account');
    const timestamp = '2026-01-12T10:30:00Z';
    expect(app.sessionDate(timestamp)).toContain('2026');
    app.switchLanguage();
    expect(app.sessionDate(timestamp)).toBe(new Intl.DateTimeFormat('ar-EG', {
      dateStyle: 'medium', timeStyle: 'medium',
    }).format(Date.parse(timestamp)));
    expect(app.sessionDate('unknown')).toBe('');
  });

  it('drops unsubmitted customer credentials when leaving the account page', () => {
    const { app } = open('/en/account');
    app.account.identity = 'example';
    app.account.password = 'sample';
    app.navigate('features');
    expect(app.account.identity).toBe('');
    expect(app.account.password).toBe('');
  });

  it('rechecks a previously verified session on re-entry without showing the cached account', async () => {
    const { app, fixture, root } = open('/en/account');
    app.account.accept({ name: 'Example', token: 'saved', expires_in_minutes: 20 });
    app.account.showSessions();
    fixture.detectChanges();
    expect(root.querySelector('.application-card li')).not.toBeNull();
    app.navigate('features');
    fixture.detectChanges();
    const pending = new Subject();
    session.mockReturnValueOnce(pending);
    app.navigate('account');
    fixture.detectChanges();
    expect(session).toHaveBeenCalledWith('saved');
    expect(app.account.name()).toBe('');
    expect(app.account.sessions()).toBeNull();
    expect(await fixture.getDeferBlocks()).toHaveLength(0);
    pending.error({ status: 401 });
    fixture.detectChanges();
    expect(sessionStorage.getItem('cartjoin.platform.customer')).toBeNull();
    expect(root.querySelector('#account-password')).not.toBeNull();
    expect(root.querySelector('.application-card li')).toBeNull();
  });

  it.each(['purchases', 'google'])('clears the active account after a %s 401', async (panel) => {
    const waiting = new Subject();
    purchases.mockReturnValueOnce(waiting);
    const { app, fixture, root } = open('/en/account');
    app.account.accept({ name: 'Example', token: 'saved', expires_in_minutes: 20 });
    app.account.showSessions();
    fixture.detectChanges();
    const [account] = await fixture.getDeferBlocks();
    await account.render(DeferBlockState.Complete);
    const link = TestBed.inject(HttpTestingController).expectOne('/api/platform/v1/customer/social-links/google');
    if (panel === 'google') {
      link.flush({}, { status: 401, statusText: 'Unauthorized' });
    } else {
      link.flush({ data: { available: true, linked: false } });
      waiting.error({ status: 401 });
    }
    fixture.detectChanges();
    expect(app.account.token()).toBe('');
    expect(app.account.sessions()).toBeNull();
    expect(sessionStorage.getItem('cartjoin.platform.customer')).toBeNull();
    expect(root.querySelector('cj-customer-purchases, cj-customer-google-link')).toBeNull();
  });

  it.each([[5, 'app-merchant-owner-setup'], [7, 'app-merchant-correction']] as const)(
    'loads only the form requested by application status %i',
    async (status, selector) => {
      applicationStatus.mockReturnValueOnce(of({ data: { status } }));
      const { fixture, app, root } = open('/en/status');
      const [lookup] = await fixture.getDeferBlocks();
      await lookup.render(DeferBlockState.Complete);
      expect(root.querySelector('#status-reference')).not.toBeNull();
      app.reference = 'reference';
      app.verificationPhone = '+201012345678';
      app.lookup();
      fixture.detectChanges();
      expect(root.querySelector(selector)).toBeNull();
      const blocks = await fixture.getDeferBlocks();
      expect(blocks).toHaveLength(2);
      await blocks[1].render(DeferBlockState.Complete);
      expect(root.querySelector(selector)).not.toBeNull();
      app.clearLookup();
      fixture.detectChanges();
      expect(root.querySelector(selector)).toBeNull();
    },
  );
});
