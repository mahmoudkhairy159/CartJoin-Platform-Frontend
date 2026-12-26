import { provideHttpClient } from '@angular/common/http';
import { HttpTestingController, provideHttpClientTesting } from '@angular/common/http/testing';
import { TestBed } from '@angular/core/testing';
import { MerchantOwnerSetup } from './merchant-owner-setup';

describe('Merchant owner sign-in', () => {
  const endpoint = '/api/platform/v1/merchant-applications/owner-setup/';

  async function complete(language: 'en' | 'ar', dashboard_url: string) {
    TestBed.configureTestingModule({ providers: [provideHttpClient(), provideHttpClientTesting()] });
    const http = TestBed.inject(HttpTestingController);
    const fixture = TestBed.createComponent(MerchantOwnerSetup);
    fixture.componentRef.setInput('applicationReference', '47c478db-48c5-4a23-8a5c-1887a467a1ef');
    fixture.componentRef.setInput('phone', '+201234567890');
    fixture.componentRef.setInput('language', language);
    const owner = fixture.componentInstance;
    owner.requestCode();
    http.expectOne(endpoint + 'challenge').flush({ data: {
      challenge_id: 'b2428b1d-bad8-467e-9005-f942fc9fbd5f',
      expires_at: new Date(Date.now() + 60000).toISOString(),
      delivery_state: 'sent',
    } });
    owner.code = '123456';
    owner.password = owner.confirmation = 'Example123!';
    owner.submit();
    http.expectOne(endpoint + 'complete').flush({ data: { tenant_code: 'new-shop', dashboard_url } });
    http.verify();
    await fixture.whenStable();
    return fixture;
  }

  it('links to the new workspace in the current language, even after switching languages', async () => {
    const fixture = await complete('ar', 'https://dashboard.example.test/');
    const link = () => fixture.nativeElement.querySelector('a') as HTMLAnchorElement;
    const login = 'https://dashboard.example.test/auth/login?workspace=new-shop&lang=';
    expect(link().textContent).toContain('افتح صفحة دخول التاجر');
    expect(link().href).toBe(login + 'ar');

    fixture.componentRef.setInput('language', 'en');
    await fixture.whenStable();
    expect(link().textContent).toContain('Open merchant sign-in');
    expect(link().href).toBe(login + 'en');
  });

  it('keeps the workspace code available without linking to an insecure dashboard', async () => {
    const fixture = await complete('en', 'http://dashboard.example.test/');
    expect(fixture.nativeElement.querySelector('a')).toBeNull();
    expect(fixture.nativeElement.textContent).toContain('new-shop');
  });
});
