import { TestBed } from '@angular/core/testing';
import type { Plan } from '../platform-api';
import { PlanPicker } from './plan-picker';

const monthly: Plan = {
  id: 7, package_key: 'store', version: 1, name: 'Store', description: null, translations: {},
  billing_cycle: 1, currency_code: 'EGP', price: '12.34', trial_days: 0, grace_days: 0,
  max_products: 20, max_vendors: 0, max_staff: 2, marketplace_enabled: false, is_test: false,
  feature_keys: ['tenant.catalog.import'],
};

beforeEach(() => history.replaceState({}, '', '/en/plans'));

it('keeps prices, limits and trial periods localized after switching the same picker', () => {
  const fixture = TestBed.createComponent(PlanPicker);
  const picker = fixture.componentInstance;
  expect(picker.price(monthly)).toBe('12.34');
  expect(picker.trialDuration(14)).toBe('14 days');
  expect(picker.limit(5000)).toBe('5,000');
  fixture.componentRef.setInput('lang', 'ar');
  const number = new Intl.NumberFormat('ar-EG');
  expect(picker.price(monthly)).toBe(number.format(12.34));
  expect(picker.limit(5000)).toBe(number.format(5000));
  expect(picker.trialDuration(14)).toContain('يوم');
  fixture.componentRef.setInput('lang', 'en');
  expect(picker.price(monthly)).toBe('12.34');
});

describe('empty package catalog', () => {
  it.each(['en', 'ar'] as const)('offers the %s application without a billing switch', (lang) => {
    const fixture = TestBed.createComponent(PlanPicker);
    fixture.componentRef.setInput('lang', lang);
    fixture.componentRef.setInput('plans', []);
    fixture.detectChanges();
    const el: HTMLElement = fixture.nativeElement;
    expect(el.querySelector('.billing-switch')).toBeNull();
    expect(el.querySelector('.request-pricing a')?.getAttribute('href')).toBe('/' + lang + '/join');
    expect(el.querySelector('.request-pricing h3')?.textContent).toContain(
      lang === 'en' ? 'Request pricing' : 'اطلب أسعار',
    );
  });

  it('reserves the application prompt for a successful empty response', () => {
    const fixture = TestBed.createComponent(PlanPicker);
    const el: HTMLElement = fixture.nativeElement;
    fixture.componentRef.setInput('loading', true);
    fixture.detectChanges();
    expect(el.querySelector('[role=status]')).not.toBeNull();
    expect(el.querySelector('.request-pricing')).toBeNull();
    fixture.componentRef.setInput('loading', false);
    fixture.componentRef.setInput('error', true);
    fixture.detectChanges();
    expect(el.querySelector('[role=alert] button')).not.toBeNull();
    expect(el.querySelector('.request-pricing')).toBeNull();
    fixture.componentRef.setInput('error', false);
    fixture.componentRef.setInput('plans', [monthly]);
    fixture.detectChanges();
    expect(el.querySelector('.offer')).not.toBeNull();
    expect(el.querySelector('.billing-switch')).not.toBeNull();
    expect(el.querySelector('.request-pricing')).toBeNull();
  });
});

describe('annual pricing', () => {
  it('leaves annual billing unavailable when only a monthly offer exists', () => {
    const fixture = TestBed.createComponent(PlanPicker);
    fixture.componentRef.setInput('plans', [monthly]);
    const picker = fixture.componentInstance;
    picker.setCycle(2);
    fixture.detectChanges();
    expect(picker.availableOffers()).toEqual([]);
    expect(fixture.nativeElement.querySelector('.offer.unavailable')?.textContent).toContain('Yearly billing is unavailable');
    expect(fixture.nativeElement.querySelector('.pick')).toBeNull();
  });

  it('links a published yearly choice to the localized application and leaves modified clicks to the browser', () => {
    const yearly: Plan = { ...monthly, id: 19, marketplace_enabled: true, billing_cycle: 2 };
    const fixture = TestBed.createComponent(PlanPicker);
    fixture.componentRef.setInput('lang', 'ar');
    fixture.componentRef.setInput('plans', [yearly]);
    const picker = fixture.componentInstance;
    expect(picker.cycle()).toBe(2);
    fixture.detectChanges();
    const link: HTMLAnchorElement = fixture.nativeElement.querySelector('.pick');
    expect(link.getAttribute('href')).toBe('/ar/join?mode=2&plan=19');
    expect(fixture.nativeElement.querySelector('.entitlements')?.textContent).toContain('حسابك');
    const chosen = vi.fn();
    picker.chosen.subscribe(chosen);
    const modified = new MouseEvent('click', {ctrlKey: true, cancelable: true});
    picker.choose(modified, yearly);
    expect(modified.defaultPrevented).toBe(false);
    expect(chosen).not.toHaveBeenCalled();
    link.click();
    expect(chosen).toHaveBeenCalledWith(yearly);
  });

  it('uses published yearly pricing only for the currency it belongs to', () => {
    const yearly: Plan = {...monthly, id: 8, billing_cycle: 2, currency_code: 'USD', price: '110.00'};
    const fixture = TestBed.createComponent(PlanPicker);
    fixture.componentRef.setInput('plans', [monthly, yearly]);
    const picker = fixture.componentInstance;
    picker.setCycle(2);
    picker.currency.set('USD');
    expect(picker.availableOffers()).toEqual([yearly]);
    expect(picker.annualSavings(picker.cards()[0])).toBeNull();
    picker.currency.set('EGP');
    expect(picker.availableOffers()).toEqual([]);
  });

  it('shows actual EGP savings only when the paired offers have matching grants and limits', () => {
    const storeMonthly: Plan = {...monthly, price: '499.00', trial_days: 14, grace_days: 7};
    const storeAnnual: Plan = {
      ...storeMonthly, id: 8, billing_cycle: 2, price: '4990.00',
    };
    const fixture = TestBed.createComponent(PlanPicker);
    fixture.componentRef.setInput('plans', [storeMonthly, storeAnnual]);
    const picker = fixture.componentInstance;
    picker.setCycle(2);
    fixture.detectChanges();
    expect(picker.annualSavings(picker.cards()[0])).toBe('998');
    expect(picker.monthlyEquivalent(storeAnnual)).toBe('415.83');
    expect(fixture.nativeElement.querySelector('.amount')?.textContent).toContain('4,990');

    fixture.componentRef.setInput('plans', [storeMonthly, {...storeAnnual, feature_keys: []}]);
    expect(picker.annualSavings(picker.cards()[0])).toBeNull();
  });

  it('preserves a zero-priced offer in its actual billing cadence', () => {
    const fixture = TestBed.createComponent(PlanPicker);
    fixture.componentRef.setInput('plans', [{...monthly, price: '0.00'}]);
    fixture.detectChanges();
    expect(fixture.nativeElement.querySelector('.amount strong')?.textContent).toBe('0');
    expect(fixture.nativeElement.querySelector('.pick')).not.toBeNull();
  });

  it('shows plain seller limits and localized Egyptian currency', () => {
    const fixture = TestBed.createComponent(PlanPicker);
    fixture.componentRef.setInput('lang', 'ar');
    fixture.componentRef.setInput('plans', [{...monthly, max_vendors: 0}]);
    fixture.detectChanges();
    const picker = fixture.componentInstance;
    expect(picker.sellerLimit(0)).toBe('منتجاتك فقط');
    expect(picker.currencyLabel('EGP')).toBe('ج.م');
    expect(fixture.nativeElement.querySelector('.entitlements')?.textContent).toContain('منتجاتك فقط');
    expect(fixture.nativeElement.querySelector('.amount bdi')?.textContent).toBe('ج.م');
  });
});

describe('minor-unit math per currency', () => {
  const fixture = (plans: Plan[]) => {
    const f = TestBed.createComponent(PlanPicker);
    f.componentInstance.setCycle(2);
    f.componentRef.setInput('plans', plans);
    return f.componentInstance;
  };

  it('formats EGP with two decimals', () => {
    const picker = fixture([monthly]);
    expect(picker.price(monthly)).toBe('12.34');
    expect(picker.price({...monthly, price: '0.00'})).toBe('0');
    expect(picker.monthlyEquivalent({...monthly, price: '4990.00'})).toBe('415.83');
  });

  it('keeps KWD arithmetic in three-decimal fils', () => {
    const kwd: Plan = {...monthly, currency_code: 'KWD', price: '12.5'};
    const annual: Plan = {...kwd, id: 9, billing_cycle: 2, price: '118.125'};
    const picker = fixture([kwd, annual]);
    picker.currency.set('KWD');
    expect(picker.price(kwd)).toBe('12.500');
    expect(picker.monthlyEquivalent(annual)).toBe('9.844');
    expect(picker.annualSavings(picker.cards()[0])).toBe('31.875');
  });

  it('renders JPY without decimal places', () => {
    const jpy: Plan = {...monthly, currency_code: 'JPY', price: '999'};
    const annual: Plan = {...jpy, id: 9, billing_cycle: 2, price: '9600'};
    const picker = fixture([jpy, annual]);
    picker.currency.set('JPY');
    expect(picker.price(jpy)).toBe('999');
    expect(picker.price({...jpy, price: '1234'})).toBe('1,234');
    expect(picker.monthlyEquivalent(annual)).toBe('800');
    expect(picker.annualSavings(picker.cards()[0])).toBe('2,388');
  });
});
