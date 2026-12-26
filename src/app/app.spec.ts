import { TestBed } from '@angular/core/testing';
import { of, Subject, throwError } from 'rxjs';
import { App } from './app';
import { PlatformApi,ApplicationPayload,Plan,LEGACY_CUSTOMER_AUTH_CAPABILITIES } from './platform-api';
import type { Paginated } from '@cartjoin/dashboard-core/pagination';

const planPage = (items: Plan[]): Paginated<Plan> => ({ items, pagination: {
  current_page: 1, last_page: 1, per_page: 20, total: items.length,
  from: items.length ? 1 : null, to: items.length || null,
} });
describe('CartJoin public application',()=>{
 const api={capacityPacks:vi.fn(()=>of({data:[]})),
  applicationStatus: vi.fn((_reference: string, _phone: string) => of({data: {status: 2}})),
  login: vi.fn((_identity: string, _password: string) => of({data: {name: 'Demo Customer', token: 'test-session', expires_in_minutes: 20}})),
  customerAuthCapabilities: vi.fn(() => of(LEGACY_CUSTOMER_AUTH_CAPABILITIES)),
  session: vi.fn((_token: string) => of({data: {name: 'Demo Customer'}})),
  logout: vi.fn((_token: string) => of({})),
  plans:vi.fn(()=>of(planPage([]))),apply:vi.fn((_payload:ApplicationPayload)=>of({data:{reference:'application-reference',status:1}}))};
 beforeEach(()=>{sessionStorage.clear();vi.clearAllMocks();history.replaceState({},'','/en');api.plans.mockClear();api.apply.mockReset();TestBed.configureTestingModule({providers:[{provide:PlatformApi,useValue:api}]});vi.spyOn(window,'scrollTo').mockImplementation(()=>{});});
 afterEach(()=>{
  delete document.documentElement.dataset['platformPublicOrigin'];
  vi.restoreAllMocks();
 });
 it('renders phone-only sign-in in the account language from the server capability', () => {
  api.customerAuthCapabilities.mockReturnValueOnce(of({ ...LEGACY_CUSTOMER_AUTH_CAPABILITIES, login_mode: 'phone' }));
  history.replaceState({}, '', '/ar/account');
  const app = TestBed.createComponent(App).componentInstance;
  expect(app.customerLoginLabel()).toBe('رقم الهاتف مع رمز الدولة');
  expect(api.customerAuthCapabilities).toHaveBeenCalledOnce();
 });
 it('refreshes visible account policy and keeps the last decision when refresh fails', () => {
  vi.spyOn(document, 'visibilityState', 'get').mockReturnValue('visible');
  api.customerAuthCapabilities
    .mockReturnValueOnce(of({ ...LEGACY_CUSTOMER_AUTH_CAPABILITIES, login_mode: 'phone' }))
    .mockReturnValueOnce(throwError(() => ({ status: 503 })))
    .mockReturnValueOnce(of(LEGACY_CUSTOMER_AUTH_CAPABILITIES));
  history.replaceState({}, '', '/en/account');
  const app = TestBed.createComponent(App).componentInstance;
  app.refreshVisibleCustomerPolicy();
  expect(app.customerLoginLabel()).toBe('Mobile phone with country code');
  app.refreshVisibleCustomerPolicy();
  expect(app.customerLoginLabel()).toBe('Phone, username or email');
  app.navigate('features');
  app.refreshVisibleCustomerPolicy();
  expect(api.customerAuthCapabilities).toHaveBeenCalledTimes(3);
 });
 it('retains the Arabic route, direction and selected page across direct navigation',()=>{
  history.replaceState({},'','/ar/plans');const app=TestBed.createComponent(App).componentInstance;expect(app.view()).toBe('plans');expect(app.language()).toBe('ar');expect(document.documentElement.dir).toBe('rtl');expect(api.plans).toHaveBeenCalledOnce();app.switchLanguage();expect(location.pathname).toBe('/en/plans');expect(document.documentElement.dir).toBe('ltr');
 });
 it('opens each store mode with the matching application query', () => {
  const app = TestBed.createComponent(App).componentInstance;
  app.openMode(2);
  expect(app.view()).toBe('join');
  expect(app.mode).toBe(2);
  expect(location.pathname + location.search).toBe('/en/join?mode=2');
  app.openMode(1);
  expect(app.mode).toBe(1);
  expect(location.pathname + location.search).toBe('/en/join?mode=1');
 });
 it('restores the chosen published plan and store type when the application opens in another tab or language', () => {
  const yearly: Plan = {
    id: 28, version: 1, name: 'Market', description: null,
    translations: { ar: { name: 'السوق' } }, billing_cycle: 2, currency_code: 'EGP',
    price: '3900.00', trial_days: 0, grace_days: 0, max_products: 200,
    max_vendors: 5, max_staff: 3, marketplace_enabled: true, is_test: false,
  };
  api.plans.mockReturnValueOnce(of(planPage([yearly])));
  history.replaceState({}, '', '/ar/join?mode=2&plan=28');
  const app = TestBed.createComponent(App).componentInstance;
  expect(app.mode).toBe(2);
  expect(app.selectedOffer()).toEqual(yearly);
  expect(app.planTerms(yearly)).toContain('سنويًا');
  expect(app.planTerms(yearly)).toContain('السوق');
  app.switchLanguage();
  expect(location.pathname + location.search).toBe('/en/join?mode=2&plan=28');
  expect(app.planTerms(yearly)).toContain('yearly');
  app.updateChoice(1, null);
  expect(new URLSearchParams(location.search).has('plan')).toBe(false);
 });
 it('requires a deliberate change when the selected offer is retired', () => {
  history.replaceState({}, '', '/en/join?mode=2&plan=99');
  const app = TestBed.createComponent(App).componentInstance;
  expect(app.selectedPlan).toBe(99);
  expect(app.mode).toBe(2);
  expect(app.offerUnavailable()).toBe(true);
  expect(new URLSearchParams(location.search).get('plan')).toBe('99');
  app.submit();
  expect(api.apply).not.toHaveBeenCalled();
  app.updateChoice(2, null);
  expect(app.applicationOfferBlocked()).toBe(false);
 });
 it('reloads an off-page selected plan in the new language and ignores the old request', () => {
  const english = new Subject<Paginated<Plan>>();
  const arabic = new Subject<Paginated<Plan>>();
  const plan: Plan = {
    id: 28, version: 1, name: 'متجر', description: null, translations: {},
    billing_cycle: 1, currency_code: 'EGP', price: '499.00', trial_days: 0, grace_days: 0,
    max_products: 100, max_vendors: 0, max_staff: 3, marketplace_enabled: false, is_test: false,
  };
  api.plans
    .mockReturnValueOnce(of(planPage([])))
    .mockReturnValueOnce(english)
    .mockReturnValueOnce(of(planPage([])))
    .mockReturnValueOnce(arabic);
  history.replaceState({}, '', '/en/join?mode=1&plan=28');
  const app = TestBed.createComponent(App).componentInstance;
  app.switchLanguage();
  expect(api.plans).toHaveBeenLastCalledWith('ar', false, { id: 28, perPage: 1 });
  arabic.next(planPage([plan]));
  english.next(planPage([{ ...plan, name: 'Store' }]));
  expect(app.selectedOffer()?.name).toBe('متجر');
 });
 it('retries the original request when its response is unknown and the offer has since retired', () => {
  const plan: Plan = {
    id: 19, version: 1, name: 'Store', description: null, translations: {},
    billing_cycle: 1, currency_code: 'EGP', price: '499.00', trial_days: 14, grace_days: 7,
    max_products: 500, max_vendors: 0, max_staff: 3, marketplace_enabled: false, is_test: false,
  };
  api.plans.mockReturnValueOnce(of(planPage([plan])));
  api.apply.mockReturnValueOnce(throwError(() => ({ status: 0 })));
  api.apply.mockReturnValueOnce(throwError(() => ({ status: 429 })));
  api.apply.mockReturnValueOnce(of({ data: { reference: 'existing', status: 1 } }));
  history.replaceState({}, '', '/en/join?mode=1&plan=19');
  const app = TestBed.createComponent(App).componentInstance;
  app.businessName = 'Original shop';
  app.submit();
  app.loadPlans();
  expect(app.offerUnavailable()).toBe(true);
  expect(app.canRetryApplication()).toBe(true);
  app.submit();
  expect(api.apply.mock.calls[0][0]).toEqual(api.apply.mock.calls[1][0]);
  expect(app.canRetryApplication()).toBe(true);
  app.submit();
  expect(api.apply.mock.calls[0][0]).toEqual(api.apply.mock.calls[2][0]);
  expect(app.receipt()).toBe('existing');
 });
 it('reuses evidence for the same retry and uses a fresh key after corrected details',()=>{
  api.apply.mockReturnValue(throwError(()=>new Error('offline')));const app=TestBed.createComponent(App).componentInstance;app.businessName='Independent store';app.ownerName='Demo owner';app.phone='+201012345678';app.submit();app.submit();const first=api.apply.mock.calls[0][0];expect(api.apply.mock.calls[1][0].idempotency_key).toBe(first.idempotency_key);expect(first).not.toHaveProperty('tenant_id');app.businessName='Corrected store';app.submit();expect(api.apply.mock.calls[2][0].idempotency_key).not.toBe(first.idempotency_key);
 });
 it('treats localized phone digits as the same phone when recovering an interrupted application', () => {
  api.apply.mockReturnValue(throwError(() => ({ status: 0 })));
  const app = TestBed.createComponent(App).componentInstance;
  app.businessName = 'Example store';
  app.ownerName = 'Demo owner';
  app.phone = '+٢٠۱۲٣۴٥۶٧۸٩٠';
  app.submit();
  const first = api.apply.mock.calls[0][0];
  expect(first.phone).toBe('+201234567890');
  app.phone = '+201234567890';
  app.submit();
  expect(api.apply.mock.calls[1][0].idempotency_key).toBe(first.idempotency_key);
 });
 it('shows the review receipt without implying that the merchant is activated',()=>{
  api.apply.mockReturnValue(of({data:{reference:'application-reference',status:1}}));const app=TestBed.createComponent(App).componentInstance;app.submit();expect(app.receipt()).toBe('application-reference');expect(app.submitted()).toBe(true);app.submit();expect(api.apply).toHaveBeenCalledOnce();
 });
 it('retains wizard input and waits until the review step to submit', () => {
  const app = TestBed.createComponent(App).componentInstance;
  app.businessName = 'Demo store';
  app.advance();
  expect(app.step()).toBe(2);
  app.advance();
  expect(app.step()).toBe(3);
  expect(api.apply).not.toHaveBeenCalled();
  app.step.update(app.previousStep);
  app.switchLanguage();
  expect(app.businessName).toBe('Demo store');
  expect(app.step()).toBe(2);
 });
 it('checks both receipt details and clears an earlier result after a failed lookup', () => {
  const app = TestBed.createComponent(App).componentInstance;
  app.reference = ' receipt ';
  app.verificationPhone = ' +201234567890 ';
  app.lookup();
  expect(api.applicationStatus).toHaveBeenCalledWith('receipt', '+201234567890');
  expect(app.statusLabel(app.statusResult()!)).toBe('Under review');
  api.applicationStatus.mockReturnValueOnce(throwError(() => ({status: 404})));
  app.lookup();
  expect(app.statusResult()).toBeNull();
  expect(app.lookupError()).toContain('Check your reference');
 });
 it('accepts Arabic phone digits and translates an existing lookup error when switching language', () => {
  const app = TestBed.createComponent(App).componentInstance;
  app.reference = '9939373e-e5c3-4261-b92c-ca86a695f47f';
  app.verificationPhone = '+٢٠١٢٣٤٥٦٧٨٩٠';
  api.applicationStatus.mockReturnValueOnce(throwError(() => ({status: 429})));
  app.lookup();
  expect(api.applicationStatus).toHaveBeenCalledWith(app.reference, '+201234567890');
  expect(app.lookupError()).toContain('wait');
  app.switchLanguage();
  expect(app.lookupError()).toContain('انتظر');
 });
 it('restores a tab session and removes its token when the customer signs out', () => {
  const app = TestBed.createComponent(App).componentInstance;
  app.account.identity = 'demo';
  app.account.password = 'sample';
  app.account.signIn();
  expect(app.account.name()).toBe('Demo Customer');
  expect(app.account.password).toBe('');
  const restored = TestBed.createComponent(App).componentInstance;
  expect(api.session).not.toHaveBeenCalled();
  restored.navigate('account');
  expect(api.session).toHaveBeenCalledWith('test-session');
  restored.account.signOut();
  expect(api.logout).toHaveBeenCalledWith('test-session', false);
  expect(restored.account.name()).toBe('');
  expect(sessionStorage.getItem('cartjoin.platform.customer')).toBeNull();
 });
 it('reuses the in-flight localized plan request when moving between catalog pages', () => {
  api.plans.mockReturnValueOnce(new Subject<Paginated<Plan>>());
  const app = TestBed.createComponent(App).componentInstance;
  app.navigate('plans');
  app.navigate('join');
  expect(api.plans).toHaveBeenCalledOnce();
  app.switchLanguage();
  expect(api.plans).toHaveBeenCalledTimes(2);
 });
 it('accepts verified registration as the same central customer session and clears private form values', () => {
  const app = TestBed.createComponent(App).componentInstance;
  app.account.identity = 'registration-phone'; app.account.password = 'private-form-value';
  app.account.error.set('login');
  app.account.accept({name: 'New customer', token: 'verified-session', expires_in_minutes: 20});
  expect(app.account.name()).toBe('New customer');
  expect(app.account.token()).toBe('verified-session');
  expect(sessionStorage.getItem('cartjoin.platform.customer')).toBe('verified-session');
  expect(app.account.identity).toBe(''); expect(app.account.password).toBe(''); expect(app.authError()).toBe('');
  expect(api.login).not.toHaveBeenCalled();
 });
 it('keeps private forms out of indexing and publishes localized public alternates', () => {
  document.documentElement.dataset['platformPublicOrigin'] = 'https://platform.example.test';
  const app = TestBed.createComponent(App).componentInstance;
  app.navigate('account');
  expect(document.head.querySelector<HTMLMetaElement>('meta[name="robots"]')?.content).toContain('noindex');
  app.navigate('features');
  app.switchLanguage();
  expect(document.head.querySelector<HTMLMetaElement>('meta[name="robots"]')?.content).toBe('index,follow');
  expect(document.head.querySelector<HTMLLinkElement>('link[rel="canonical"]')?.href).toBe('https://platform.example.test/ar/features');
  expect(document.head.querySelector<HTMLLinkElement>('link[hreflang="en"]')?.href).toMatch(/\/en\/features$/);
  expect(JSON.parse(document.head.querySelector('#cartjoin-page-schema')!.textContent!).inLanguage).toBe('ar');
  app.navigate('workspace');
  expect(location.pathname).toBe('/docs/ar');
  expect(document.head.querySelector<HTMLLinkElement>('link[rel="canonical"]')?.href).toBe('https://platform.example.test/docs/ar');
  expect(document.head.querySelector<HTMLLinkElement>('link[hreflang="en"]')?.href).toBe('https://platform.example.test/docs/en');
  expect(document.head.querySelector<HTMLMetaElement>('meta[name="robots"]')?.content).toBe('index,follow');
  app.navigate('status');
  expect(document.head.querySelector('#cartjoin-page-schema')).toBeNull();
 });
});
