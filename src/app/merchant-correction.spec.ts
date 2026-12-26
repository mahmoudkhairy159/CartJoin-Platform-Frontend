import { provideHttpClient } from '@angular/common/http';
import { HttpTestingController, provideHttpClientTesting } from '@angular/common/http/testing';
import { ComponentFixture, TestBed } from '@angular/core/testing';
import { App } from './app';
import { LEGACY_CUSTOMER_AUTH_CAPABILITIES } from './platform-api';

describe('Merchant application corrections', () => {
  const endpoint = '/api/platform/v1/merchant-applications/';
  const reference = '47c478db-48c5-4a23-8a5c-1887a467a1ef';
  const challenge_id = 'b2428b1d-bad8-467e-9005-f942fc9fbd5f';
  const proof = { reference, phone: '+201234567890', challenge_id, code: '012345' };
  const offer = { id: 28, name: 'Shop plan', currency_code: 'EGP', total: '1100.00', billing_cycle: 2 };
  const documentRequest = {
    reference: 'd5f52955-ca98-4239-9522-47cee6bc355b',
    type: 'business-registration', uploaded_at: null, verified_at: null,
  };
  let http: HttpTestingController;
  let fixture: ComponentFixture<App>;
  let area: HTMLElement;

  const post = (action: string) => http.expectOne({ method: 'POST', url: endpoint + action });
  const input = (name: string) => area.querySelector<HTMLInputElement>(`[name="${name}"]`)!;
  const form = () => input('correctionCode').form!;
  const submit = () => form().querySelector<HTMLButtonElement>('button[type=submit]')!;
  const enter = (name: string, value: string) => {
    input(name).value = value;
    input(name).dispatchEvent(new Event('input'));
  };
  const requestCode = async (id = challenge_id) => {
    area.querySelector<HTMLButtonElement>('button[type=button]')!.click();
    post('correction-challenge').flush({ data: { challenge_id: id } });
    await fixture.whenStable();
  };
  const openChanges = async (code = '012345') => {
    enter('correctionCode', code);
    await fixture.whenStable();
    form().querySelector<HTMLButtonElement>('button[type=button]')!.click();
    return post('documents/requested');
  };

  beforeEach(async () => {
    history.replaceState({}, '', '/en/status');
    TestBed.configureTestingModule({ providers: [provideHttpClient(), provideHttpClientTesting()] });
    http = TestBed.inject(HttpTestingController);
    fixture = TestBed.createComponent(App);
    await fixture.whenStable();
    area = fixture.nativeElement.querySelector('.merchant-status');
    enter('reference', reference);
    enter('phone', '+٢٠١٢٣٤٥٦٧٨٩٠');
    area.querySelector<HTMLButtonElement>('button[type=submit]')!.click();
    post('status').flush({ data: { status: 7 } });
    await fixture.whenStable();
    await requestCode();
    enter('correctionBusiness', 'Example shop');
    enter('correctionOwner', 'Demo owner');
    enter('correctionEmail', 'owner@example.test');
  });

  afterEach(() => {
    vi.restoreAllMocks();
    http.verify();
  });

  it('discards private details, proof and consent when tracking a different application', async () => {
    (await openChanges()).flush({ data: { verified: true, offer, message: 'Private request' } });
    await fixture.whenStable();
    input('acceptOffer').click();
    enter('reference', '4648e530-647d-4c98-81fc-e6efa2c904cd');
    await fixture.whenStable();
    area.querySelector<HTMLButtonElement>('button[type=submit]')!.click();
    post('status').flush({ data: { status: 7 } });
    await fixture.whenStable();
    await requestCode('2dd77a6e-8295-497f-92d6-f58ae0752f86');
    for (const name of ['correctionCode', 'correctionBusiness', 'correctionOwner', 'correctionEmail']) {
      expect(input(name).value).toBe('');
    }
    expect(input('acceptOffer')).toBeNull();
    expect(area.textContent).not.toContain('Private request');
  });

  it('requires a successful review for the current code even when no offer was proposed', async () => {
    enter('correctionCode', '012345');
    await fixture.whenStable();
    expect(submit().disabled).toBe(true);
    form().dispatchEvent(new Event('submit'));
    http.expectNone(endpoint + 'resubmit');
    (await openChanges()).flush({ data: { verified: true, documents: [] } });
    await fixture.whenStable();
    expect(submit().disabled).toBe(false);
    enter('correctionCode', '123456');
    await fixture.whenStable();
    expect(submit().disabled).toBe(true);
    form().dispatchEvent(new Event('submit'));
    http.expectNone(endpoint + 'resubmit');
  });

  it('discards late offers in another language and requests the selected locale', async () => {
    const pending = await openChanges();
    fixture.componentInstance.switchLanguage();
    await fixture.whenStable();
    pending.flush({ data: { verified: true, offer } });
    await fixture.whenStable();
    expect(input('acceptOffer')).toBeNull();
    expect(submit().disabled).toBe(true);
    const translated = await openChanges();
    expect(translated.request.headers.get('Accept-Language')).toBe('ar');
    translated.flush({ data: { verified: true, offer: { ...offer, name: 'باقة المتجر' } } });
    await fixture.whenStable();
    expect(area.textContent).toContain('باقة المتجر');
    fixture.componentInstance.switchLanguage();
    await fixture.whenStable();
    expect(area.textContent).not.toContain('باقة المتجر');
    expect(submit().disabled).toBe(true);
  });

  it('keeps resubmission blocked after a failed upload until all requested files arrive', async () => {
    const verified = { ...documentRequest, reference: 'other', uploaded_at: '2026-01-01', verified_at: '2026-01-02' };
    (await openChanges()).flush({ data: { verified: true, documents: [verified, documentRequest] } });
    await fixture.whenStable();
    expect(area.textContent).toContain('Verified');
    const upload = form().querySelector<HTMLInputElement>('input[type=file]')!;
    Object.defineProperty(upload, 'files', { value: [new File(['proof'], 'proof.pdf')] });
    upload.dispatchEvent(new Event('change'));
    post('documents/' + documentRequest.reference).flush({}, { status: 422, statusText: 'Invalid' });
    await fixture.whenStable();
    expect(submit().disabled).toBe(true);
    form().dispatchEvent(new Event('submit'));
    http.expectNone(endpoint + 'resubmit');
    upload.dispatchEvent(new Event('change'));
    post('documents/' + documentRequest.reference).flush({ data: [verified, { ...documentRequest, uploaded_at: '2026-01-03' }] });
    await fixture.whenStable();
    expect(submit().disabled).toBe(false);
  });

  it('uses the same six ASCII digits for viewing changes, uploading and resubmitting', async () => {
    const list = await openChanges('۰١۲٣٤۵');
    expect(list.request.body).toEqual(proof);
    list.flush({ data: { verified: true, documents: [documentRequest] } });
    await fixture.whenStable();
    const upload = form().querySelector<HTMLInputElement>('input[type=file]')!;
    const file = new File(['proof'], 'proof.pdf', { type: 'application/pdf' });
    Object.defineProperty(upload, 'files', { value: [file] });
    upload.dispatchEvent(new Event('change'));
    const request = post('documents/' + documentRequest.reference);
    expect(Object.fromEntries(request.request.body)).toEqual({ ...proof, file });
    request.flush({ data: [{ ...documentRequest, uploaded_at: '2026-01-01 12:00:00' }] });
    await fixture.whenStable();
    submit().click();
    const resubmit = post('resubmit');
    expect(resubmit.request.body).toEqual({
      ...proof, business_name: 'Example shop', owner_name: 'Demo owner', email: 'owner@example.test',
    });
    resubmit.flush({ data: { status: 1 } });
    await fixture.whenStable();
    expect(input('correctionCode')).toBeNull();
    expect(area.querySelector('[role=status]')!.textContent).toContain('Submitted');
  });

  it('requires a fresh acceptance for the displayed offer and prevents duplicate submissions', async () => {
    (await openChanges()).flush({ data: { verified: true, offer } });
    await fixture.whenStable();
    expect(submit().disabled).toBe(true);
    form().dispatchEvent(new Event('submit'));
    http.expectNone(endpoint + 'resubmit');
    input('acceptOffer').click();
    await fixture.whenStable();
    submit().click();
    form().dispatchEvent(new Event('submit'));
    const request = post('resubmit');
    expect(request.request.body.accept_offer_id).toBe(28);
    request.flush({ data: { status: 1 } });
  });

  it('drops the previous review and consent on code changes without losing contact edits', async () => {
    (await openChanges()).flush({ data: { verified: true, offer, message: 'Private request' } });
    await fixture.whenStable();
    input('acceptOffer').click();
    enter('correctionCode', '012346');
    await fixture.whenStable();
    expect(input('acceptOffer')).toBeNull();
    expect(area.textContent).not.toContain('Private request');
    expect(input('correctionBusiness').value).toBe('Example shop');
    (await openChanges('012346')).flush({ data: { verified: true, offer } });
    await fixture.whenStable();
    expect(input('acceptOffer').checked).toBe(false);
  });

  it('shows the failed verification in the current language and requires a new code on rotation', async () => {
    (await openChanges()).flush({ data: { verified: false } });
    await fixture.whenStable();
    expect(area.querySelector('[role=alert]')!.textContent).toContain('code');
    fixture.componentInstance.switchLanguage();
    await fixture.whenStable();
    expect(area.querySelector('[role=alert]')!.textContent).toContain('رمز');
    await requestCode('2dd77a6e-8295-497f-92d6-f58ae0752f86');
    expect(input('correctionCode').value).toBe('');
    expect(input('correctionOwner').value).toBe('Demo owner');
  });

  it('cancels the pending request on navigation and discards the correction session', async () => {
    const pending = await openChanges();
    vi.spyOn(window, 'scrollTo').mockImplementation(() => {});
    fixture.componentInstance.navigate('account');
    http.expectOne('/api/platform/v1/customer/auth-capabilities').flush({ data: LEGACY_CUSTOMER_AUTH_CAPABILITIES });
    await fixture.whenStable();
    expect(pending.cancelled).toBe(true);
    fixture.componentInstance.navigate('status');
    await fixture.whenStable();
    expect(fixture.componentInstance.lookupBusy()).toBe(false);
    expect(fixture.componentInstance.statusResult()).toBeNull();
  });
});
