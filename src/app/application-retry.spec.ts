import { provideHttpClient } from '@angular/common/http';
import { HttpTestingController, provideHttpClientTesting } from '@angular/common/http/testing';
import { TestBed } from '@angular/core/testing';

import { App } from './app';
import { readPendingApplicationKey, rememberPendingApplicationKey } from './application-retry';

describe('merchant application retries', () => {
  afterEach(() => {
    vi.restoreAllMocks();
    sessionStorage.clear();
  });

  it('restores the retry key until the application is completed', () => {
    const key = crypto.randomUUID();
    rememberPendingApplicationKey(key);
    expect(readPendingApplicationKey()).toBe(key);
    rememberPendingApplicationKey(null);
    expect(readPendingApplicationKey()).toBeNull();
  });

  it('ignores malformed keys from a previous visit', () => {
    rememberPendingApplicationKey('invalid');
    expect(readPendingApplicationKey()).toBeNull();
  });

  it('allows in-memory retries when tab storage is unavailable', () => {
    vi.spyOn(Storage.prototype, 'getItem').mockImplementation(() => { throw new Error('blocked'); });
    vi.spyOn(Storage.prototype, 'setItem').mockImplementation(() => { throw new Error('blocked'); });
    expect(readPendingApplicationKey()).toBeNull();
    expect(() => rememberPendingApplicationKey(crypto.randomUUID())).not.toThrow();
  });
});

describe('Merchant application receipt and status recovery', () => {
  const endpoint = '/api/platform/v1/merchant-applications';
  const reference = '9939373e-e5c3-4261-b92c-ca86a695f47f';
  let app: App;
  let http: HttpTestingController;

  beforeEach(() => {
    history.replaceState({}, '', '/en/status');
    sessionStorage.clear();
    TestBed.configureTestingModule({ providers: [provideHttpClient(), provideHttpClientTesting()] });
    http = TestBed.inject(HttpTestingController);
    app = TestBed.createComponent(App).componentInstance;
    app.businessName = 'Example shop';
    app.ownerName = 'Example owner';
    app.phone = '+201012345678';
    app.reference = reference;
    app.verificationPhone = app.phone;
  });

  afterEach(() => {
    vi.useRealTimers();
    sessionStorage.clear();
    http.verify();
  });

  it.each([
    { data: {} },
    { data: { reference: 'invalid', status: 1 } },
    { data: { reference } },
    { data: { reference, status: 1 }, success: false },
  ])('keeps the original key until a usable receipt arrives for %j', (body) => {
    app.submit();
    const request = http.expectOne(endpoint);
    const key = request.request.body.idempotency_key;
    request.flush(body);
    expect(app.submitted()).toBe(false);
    expect(app.busy()).toBe(false);
    expect(readPendingApplicationKey()).toBe(key);
    expect(app.canRetryApplication()).toBe(true);
    expect(app.error()).toBeTruthy();

    app.submit();
    const retry = http.expectOne(endpoint);
    expect(retry.request.body.idempotency_key).toBe(key);
    retry.flush({ data: { reference, status: 2 }, success: true });
    expect(app.receipt()).toBe(reference);
    expect(app.submitted()).toBe(true);
    expect(readPendingApplicationKey()).toBeNull();
  });

  it('releases stalled submissions and lookups without replaying either request', () => {
    vi.useFakeTimers();
    app.submit();
    const submission = http.expectOne(endpoint);
    app.lookup();
    const lookup = http.expectOne(endpoint + '/status');
    vi.advanceTimersByTime(10_000);
    expect(submission.cancelled).toBe(true);
    expect(lookup.cancelled).toBe(true);
    expect(app.busy()).toBe(false);
    expect(app.lookupBusy()).toBe(false);
    expect(app.lookupError()).toBeTruthy();
    expect(app.canRetryApplication()).toBe(true);
    expect(readPendingApplicationKey()).toBe(submission.request.body.idempotency_key);
  });

  it('rejects a missing or invalid status and re-enables lookup', () => {
    for (const status of [0, '5', 3.5, null]) {
      app.lookup();
      http.expectOne(endpoint + '/status').flush({ data: { status } });
      expect(app.statusResult()).toBeNull();
      expect(app.lookupBusy()).toBe(false);
      expect(app.lookupError()).toBeTruthy();
      expect(app.ownerSetupIdentity()).toBeNull();
    }
    app.lookup();
    http.expectOne(endpoint + '/status').flush({ data: { status: 5 } });
    expect(app.ownerSetupIdentity()).toEqual({ reference, phone: app.phone });
    expect(app.lookupError()).toBe('');
  });

  it.each([422, 503])('translates an existing submission error after HTTP %i', (status) => {
    app.submit();
    http.expectOne(endpoint).flush({ errors: { idempotency_key: ['conflict'] } }, { status, statusText: 'Failure' });
    const english = app.error();
    app.switchLanguage();
    expect(app.error()).not.toEqual(english);
    expect(app.error()).toMatch(/[\u0600-\u06ff]/);
  });
});
