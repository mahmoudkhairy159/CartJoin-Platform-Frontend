import { TestBed } from '@angular/core/testing';
import { of,throwError } from 'rxjs';
import { App } from './app';
import { PlatformApi,ApplicationPayload } from './platform-api';
describe('CartJoin public application',()=>{
 const api={plans:vi.fn(()=>of({data:[]})),apply:vi.fn((_payload:ApplicationPayload)=>of({data:{reference:'application-reference',status:1}}))};
 beforeEach(()=>{history.replaceState({},'','/en');api.plans.mockClear();api.apply.mockReset();TestBed.configureTestingModule({providers:[{provide:PlatformApi,useValue:api}]});vi.spyOn(window,'scrollTo').mockImplementation(()=>{});});
 afterEach(()=>vi.restoreAllMocks());
 it('retains the Arabic route, direction and selected page across direct navigation',()=>{
  history.replaceState({},'','/ar/plans');const app=TestBed.createComponent(App).componentInstance;expect(app.view()).toBe('plans');expect(app.language()).toBe('ar');expect(document.documentElement.dir).toBe('rtl');expect(api.plans).toHaveBeenCalledOnce();app.switchLanguage();expect(location.pathname).toBe('/en/plans');expect(document.documentElement.dir).toBe('ltr');
 });
 it('reuses evidence for the same retry and uses a fresh key after corrected details',()=>{
  api.apply.mockReturnValue(throwError(()=>new Error('offline')));const app=TestBed.createComponent(App).componentInstance;app.businessName='Independent store';app.ownerName='Demo owner';app.phone='+201012345678';app.submit();app.submit();const first=api.apply.mock.calls[0][0];expect(api.apply.mock.calls[1][0].idempotency_key).toBe(first.idempotency_key);expect(first).not.toHaveProperty('tenant_id');app.businessName='Corrected store';app.submit();expect(api.apply.mock.calls[2][0].idempotency_key).not.toBe(first.idempotency_key);
 });
 it('shows the review receipt without implying that the merchant is activated',()=>{
  api.apply.mockReturnValue(of({data:{reference:'application-reference',status:1}}));const app=TestBed.createComponent(App).componentInstance;app.submit();expect(app.receipt()).toBe('application-reference');expect(app.submitted()).toBe(true);app.submit();expect(api.apply).toHaveBeenCalledOnce();
 });
});
