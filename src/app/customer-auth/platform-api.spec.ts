import { TestBed } from '@angular/core/testing';
import { provideHttpClient } from '@angular/common/http';
import { HttpTestingController, provideHttpClientTesting } from '@angular/common/http/testing';
import { PlatformApi } from '../platform-api';

describe('Central customer API contract', () => {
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
