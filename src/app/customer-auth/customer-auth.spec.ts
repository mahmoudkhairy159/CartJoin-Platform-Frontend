import { DeferBlockState, TestBed } from '@angular/core/testing';
import { HttpErrorResponse, HttpHeaders } from '@angular/common/http';
import { of, Subject, throwError } from 'rxjs';
import { CustomerAuth } from './customer-auth';
import { LEGACY_CUSTOMER_AUTH_CAPABILITIES, PlatformApi } from '../platform-api';

describe('Central customer signup and recovery', () => {
  function setup(overrides = {}) {
    const api = {
      registrationChallenge: vi.fn().mockReturnValue(of({data:{challenge_id:'opaque-proof',expires_in_seconds:300,resend_after_seconds:60}})),
      registerCustomer: vi.fn().mockReturnValue(of({data:{name:'New Customer',token:'returned-session',expires_in_minutes:60}})),
      recoverCustomer: vi.fn().mockReturnValue(of({data:null})),
      resetCustomerPassword: vi.fn().mockReturnValue(of({data:null})),
      ...overrides,
    };
    TestBed.configureTestingModule({providers:[{provide:PlatformApi,useValue:api}]});
    const fixture = TestBed.createComponent(CustomerAuth);
    fixture.componentRef.setInput('capabilities', LEGACY_CUSTOMER_AUTH_CAPABILITIES);
    return {fixture, component:fixture.componentInstance, api};
  }
  afterEach(() => vi.useRealTimers());
  it('uses an opaque challenge and emits a session only after verified completion', () => {
    const {component,api,fixture} = setup();
    const registered = vi.fn(); component.registered.subscribe(registered);
    component.choose('signup'); component.identity = '+201000000001'; component.sendCode();
    expect(api.registrationChallenge).toHaveBeenCalledWith('+201000000001','en');
    expect(registered).not.toHaveBeenCalled();
    component.name = 'New Customer'; component.code = '123456'; component.password = component.confirmation = 'Strong@123';
    component.complete();
    expect(api.registerCustomer).toHaveBeenCalledWith({challenge_id:'opaque-proof',code:'123456',name:'New Customer',password:'Strong@123',password_confirmation:'Strong@123'},'en');
    expect(registered).toHaveBeenCalledWith({name:'New Customer',token:'returned-session',expires_in_minutes:60});
    expect(component.password).toBe(''); fixture.destroy();
  });
  it('disables resends until cooldown and invalidates an expired proof in the UI', () => {
    vi.useFakeTimers(); const {component,api,fixture} = setup();
    component.choose('signup'); component.identity='+201000000001'; component.sendCode(); component.sendCode();
    expect(api.registrationChallenge).toHaveBeenCalledTimes(1);
    vi.advanceTimersByTime(300000); expect(component.expired()).toBe(true);
    component.complete(); expect(api.registerCustomer).not.toHaveBeenCalled();
    component.sendCode(); expect(api.registrationChallenge).toHaveBeenCalledTimes(2); expect(component.expired()).toBe(false);
    fixture.destroy();
  });
  it('keeps recovery neutral, never emits a login token, and asks the user to sign in after reset', () => {
    const {component,api,fixture} = setup(); const registered=vi.fn();component.registered.subscribe(registered);
    fixture.componentRef.setInput('lang','ar'); component.choose('recovery'); component.identity='customer@example.test';component.sendCode();
    expect(component.notice()).toContain('لا تؤكد');
    component.code='123456';component.password=component.confirmation='Strong@123';component.complete();
    expect(api.resetCustomerPassword).toHaveBeenCalledWith({identity:'customer@example.test',code:'123456',password:'Strong@123',password_confirmation:'Strong@123'},'ar');
    expect(registered).not.toHaveBeenCalled();expect(component.notice()).toContain('سجّل الدخول');fixture.destroy();
  });
  it('respects Retry-After and does not render raw server details or contact existence', () => {
    const {component,fixture}=setup({registrationChallenge:vi.fn().mockReturnValue(throwError(()=>new HttpErrorResponse({status:429,headers:new HttpHeaders({'Retry-After':'120'}),error:{message:'private backend detail'}})))});
    component.choose('signup');component.identity='+201000000001';component.sendCode();
    expect(component.seconds()).toBe(120);expect(component.error()).not.toContain('private backend detail');fixture.destroy();
  });
  it('retains password-manager fields, Arabic labels and verification-code autocomplete', async () => {
    const {component,fixture}=setup();fixture.componentRef.setInput('lang','ar');component.choose('signup');component.identity='+201000000001';component.sendCode();fixture.detectChanges();
    const [form] = await fixture.getDeferBlocks();
    await form.render(DeferBlockState.Complete);
    expect(fixture.nativeElement.querySelector('[autocomplete="one-time-code"]')).not.toBeNull();
    expect(fixture.nativeElement.querySelectorAll('[autocomplete="new-password"]').length).toBe(2);
    expect(fixture.nativeElement.querySelector('label[for="customer-help-code"]').textContent).toContain('رمز');fixture.destroy();
  });
  it('cancels an in-flight result when the component leaves the page', () => {
    const pending=new Subject<unknown>();const {component,fixture}=setup({registrationChallenge:vi.fn().mockReturnValue(pending)});
    component.choose('signup');component.identity='+201000000001';component.sendCode();fixture.destroy();
    pending.next({data:{challenge_id:'late',expires_in_seconds:300,resend_after_seconds:60}});
    expect(component.verifying()).toBe(false);
  });
  it('translates existing proof notices and errors without changing the challenge, contact or cooldown', () => {
    const {component,fixture,api}=setup();
    component.choose('signup');component.identity='+201000000001';component.sendCode();
    component.name='Customer';component.code='123456';component.password='Strong@123';component.confirmation='Different@123';component.complete();
    expect(component.notice()).toContain('before it expires');expect(component.error()).toContain('do not match');
    const cooldown=component.seconds();fixture.componentRef.setInput('lang','ar');fixture.detectChanges();
    expect(component.notice()).toContain('قبل انتهاء صلاحيته');expect(component.error()).toContain('غير متطابقتين');
    expect(component.identity).toBe('+201000000001');expect(component.code).toBe('123456');expect(component.name).toBe('Customer');
    expect(component.verifying()).toBe(true);expect(component.seconds()).toBe(cooldown);expect(api.registrationChallenge).toHaveBeenCalledTimes(1);
    component.confirmation=component.password;component.complete();
    expect(api.registerCustomer).toHaveBeenCalledWith(expect.objectContaining({challenge_id:'opaque-proof'}),'ar');fixture.destroy();
  });
  it('uses the current language when a request made before language switching completes', () => {
    const pending=new Subject<unknown>();const {component,fixture,api}=setup({registrationChallenge:vi.fn().mockReturnValue(pending)});
    component.choose('signup');component.identity='+201000000001';component.sendCode();
    fixture.componentRef.setInput('lang','ar');fixture.detectChanges();
    pending.next({data:{challenge_id:'pending-proof',expires_in_seconds:300,resend_after_seconds:60}});
    expect(component.notice()).toContain('قبل انتهاء صلاحيته');expect(component.notice()).not.toContain('before it expires');
    expect(component.verifying()).toBe(true);expect(component.seconds()).toBe(60);expect(api.registrationChallenge).toHaveBeenCalledTimes(1);fixture.destroy();
  });
  it('uses the projected recovery cadence and keeps pre-issued codes usable after issuance is disabled', () => {
    const {component,fixture,api}=setup();
    fixture.componentRef.setInput('capabilities', {
      ...LEGACY_CUSTOMER_AUTH_CAPABILITIES,
      recovery_channels: ['email'],
      phone_registration_available: false,
      recovery_resend_after_seconds: 93,
    });
    component.choose('signup');
    expect(component.mode()).toBeNull();
    component.choose('recovery'); component.identity='+201000000001'; component.sendCode();
    expect(api.recoverCustomer).not.toHaveBeenCalled();
    expect(component.error()).toContain('available recovery method');
    component.identity='customer@example.test'; component.sendCode();
    expect(api.recoverCustomer).toHaveBeenCalledOnce();
    expect(component.seconds()).toBe(93);

    fixture.componentRef.setInput('capabilities', { ...LEGACY_CUSTOMER_AUTH_CAPABILITIES, recovery_channels: [] });
    expect(component.canRequestCode()).toBe(false);
    component.code='123456';component.password=component.confirmation='Strong@123';component.complete();
    expect(api.resetCustomerPassword).toHaveBeenCalledOnce();
    fixture.destroy();
  });
});
