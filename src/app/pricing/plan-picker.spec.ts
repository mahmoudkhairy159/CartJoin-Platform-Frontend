import { TestBed } from '@angular/core/testing';
import type { Plan } from '../platform-api';
import { PlanPicker } from './plan-picker';

const monthly: Plan = {
  id: 7, slug: 'store', version: 1, name: 'Store', description: null, translations: {},
  billing_cycle: 1, currency_code: 'EGP', price: '12.34', trial_days: 0, grace_days: 0,
  max_products: 20, max_vendors: 0, max_staff: 2, marketplace_enabled: false, is_test: false,
};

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
  it('quotes twelve monthly payments and selects the actual monthly offer', () => {
    const fixture = TestBed.createComponent(PlanPicker);
    fixture.componentRef.setInput('plans', [monthly]);
    const picker = fixture.componentInstance;
    picker.cycle.set(2);
    expect(picker.annualEstimate()).toBe(true);
    expect(picker.visible().map(plan => plan.id)).toEqual([monthly.id]);
    expect(picker.price(monthly, 12)).toBe('148.08');
    expect(picker.applicationLabel(monthly)).toContain('monthly');
  });

  it('uses published yearly pricing only for the currency it belongs to', () => {
    const yearly: Plan = {...monthly, id: 8, billing_cycle: 2, currency_code: 'USD', price: '110.00'};
    const fixture = TestBed.createComponent(PlanPicker);
    fixture.componentRef.setInput('plans', [monthly, yearly]);
    const picker = fixture.componentInstance;
    picker.cycle.set(2);
    picker.currency.set('USD');
    expect(picker.annualEstimate()).toBe(false);
    expect(picker.visible()).toEqual([yearly]);
    picker.currency.set('EGP');
    expect(picker.annualEstimate()).toBe(true);
    expect(picker.visible()).toEqual([monthly]);
  });
});
