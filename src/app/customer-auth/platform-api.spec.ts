import { TestBed } from '@angular/core/testing';
import { provideHttpClient } from '@angular/common/http';
import { HttpTestingController, provideHttpClientTesting } from '@angular/common/http/testing';
import { PlatformApi } from '../platform-api';

describe('Central customer API contract', () => {
  it('rejects malformed session pages before the template can render stale actions', () => {
    TestBed.configureTestingModule({ providers: [provideHttpClient(), provideHttpClientTesting()] });
    const api = TestBed.inject(PlatformApi);
    const http = TestBed.inject(HttpTestingController);
    const pagination = { current_page: 1, last_page: 1 };
    const row = { id: 3, surface: 'platform', current: true, created_at: '2025-01-05T14:00:00Z' };
    const next = vi.fn();
    const error = vi.fn();
    for (const data of [{}, { data: [] }, { data: [], pagination: { ...pagination, last_page: 0 } },
      { data: [null], pagination }, { data: [{ ...row, created_at: 'invalid' }], pagination }]) {
      api.customerSessions('saved', 1).subscribe({ next, error });
      http.expectOne('/api/platform/v1/customer/sessions?page=1').flush({ data });
    }
    expect(next).not.toHaveBeenCalled();
    expect(error).toHaveBeenCalledTimes(5);
    api.customerSessions('saved', 1).subscribe(next);
    http.expectOne('/api/platform/v1/customer/sessions?page=1').flush({ data: { data: [row], pagination } });
    expect(next).toHaveBeenCalledWith({ items: [row], pagination });
    http.verify();
  });
  it('fetches effective authentication capabilities without retaining a client cache', () => {
    TestBed.configureTestingModule({ providers: [provideHttpClient(), provideHttpClientTesting()] });
    const api = TestBed.inject(PlatformApi);
    const http = TestBed.inject(HttpTestingController);
    const path = '/api/platform/v1/customer/auth-capabilities';
    const data = {login_mode:'email_or_username',recovery_channels:['email'],phone_registration_available:false,recovery_resend_after_seconds:60};
    const result = vi.fn();

    api.customerAuthCapabilities().subscribe(result);
    http.expectOne(path).flush({data});
    expect(result).toHaveBeenCalledWith(data);
    api.customerAuthCapabilities().subscribe();
    http.expectOne(path).flush({data});
    http.verify();
  });
  it('reuses localized plans and bypasses the cache when availability needs rechecking', () => {
    TestBed.configureTestingModule({ providers: [provideHttpClient(), provideHttpClientTesting()] });
    const api = TestBed.inject(PlatformApi);
    const http = TestBed.inject(HttpTestingController);
    const path = '/api/platform/v1/plans?page=1&per_page=20&group_family=1';
    const response = { data: { data: [], pagination: {
      mode: 'offset', current_page: 1, last_page: 1, total: 0, per_page: 20, from: null, to: null,
    } } };

    api.plans('en').subscribe();
    api.plans('en').subscribe();
    http.expectOne(path).flush(response);
    api.plans('en').subscribe();
    http.expectNone(path);

    api.plans('ar').subscribe();
    const arabicPlans = http.expectOne(path);
    expect(arabicPlans.request.headers.get('Accept-Language')).toBe('ar');
    arabicPlans.flush(response);

    api.plans('en', true).subscribe();
    http.expectOne(path).flush(response);
    http.verify();
  });

  it('posts proof-bound signup and independent recovery to central endpoints with locale headers', () => {
    TestBed.configureTestingModule({providers:[provideHttpClient(),provideHttpClientTesting()]});
    const api=TestBed.inject(PlatformApi);const http=TestBed.inject(HttpTestingController);
    api.registrationChallenge('+201000000001','ar').subscribe();
    const challenge=http.expectOne('/api/platform/v1/customer/registration/challenges');
    expect(challenge.request.body).toEqual({phone:'+201000000001'});
    expect(challenge.request.headers.get('Accept-Language')).toBe('ar');challenge.flush({data:{challenge_id:'opaque'}});
    const signup={challenge_id:'opaque',code:'123456',name:'Customer',password:'Strong@123',password_confirmation:'Strong@123'};
    api.registerCustomer(signup,'en').subscribe();
    const registered=http.expectOne('/api/platform/v1/customer/register');expect(registered.request.body).toEqual(signup);registered.flush({data:{}});
    api.recoverCustomer('customer@example.test','en').subscribe();
    const recovery=http.expectOne('/api/platform/v1/customer/forgot-password');expect(recovery.request.body).toEqual({identity:'customer@example.test'});recovery.flush({data:null});
    const reset={identity:'customer@example.test',code:'123456',password:'Strong@123',password_confirmation:'Strong@123'};
    api.resetCustomerPassword(reset,'en').subscribe();
    const changed=http.expectOne('/api/platform/v1/customer/reset-password');expect(changed.request.body).toEqual(reset);changed.flush({data:null});
    http.verify();
  });
});
