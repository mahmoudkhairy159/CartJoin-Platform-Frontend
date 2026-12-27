import { TestBed } from '@angular/core/testing';
import { ActivityPreview } from './activity-preview';

describe('ActivityPreview', () => {
  async function preview(view: 'orders' | 'settlements' | 'gift-cards', lang: 'ar' | 'en') {
    const fixture = TestBed.createComponent(ActivityPreview);
    fixture.componentRef.setInput('view', view);
    fixture.componentRef.setInput('lang', lang);
    await fixture.whenStable();
    const host: HTMLElement = fixture.nativeElement;
    return { host, fixture };
  }

  it('discloses the item, payment and shipping state for each order locally', async () => {
    const { host } = await preview('orders', 'en');
    const orders = host.querySelectorAll('details');
    expect(orders).toHaveLength(3);
    for (const [index, status] of ['Awaiting shipment', 'Shipped', 'Delivered'].entries()) {
      const row = orders[index];
      const summary = row.querySelector('summary')!;
      expect(summary.textContent).toContain('CJ-DEMO-00' + (42 - index));
      summary.click();
      expect(row.open).toBe(true);
      expect(row.querySelector('dl')?.textContent).toContain('Paid');
      expect(row.querySelector('dl')?.textContent).toContain(status);
    }
    expect(orders[0].querySelector('summary')?.textContent).toContain('Beauty Electric Heater');
    expect(orders[0].querySelector('dl')?.textContent).toContain('SHOWCASE-HEAT-MVR1800');
    expect(orders[0].textContent).toContain('3,160.00');
    expect(host.querySelector('img, iframe, cj-live-product')).toBeNull();
  });

  it('shows the sample gift card debit and remaining balance in both languages', async () => {
    const { host, fixture } = await preview('gift-cards', 'en');
    const row = host.querySelector('details')!;
    expect(row.textContent).toContain('•••• 2640');
    row.querySelector('summary')!.click();
    expect(row.open).toBe(true);
    expect(row.querySelector('dl')?.textContent).toMatch(/100\.00.*-EGP\s*25\.00.*75\.00/s);
    fixture.componentRef.setInput('lang', 'ar');
    await fixture.whenStable();
    expect(row.textContent).toContain('الرصيد المتاح');
    expect(row.textContent).toContain('٧٥٫٠٠');
  });

  it('keeps a settlement open on language change and translates the order view', async () => {
    const { host, fixture } = await preview('settlements', 'en');
    const row = host.querySelector('details')!;
    expect(row.textContent).toContain('STL-0041');
    row.querySelector('summary')!.click();
    expect(row.open).toBe(true);
    expect(row.textContent).toContain('40,676.00');
    expect(row.textContent).toContain('4,067.60');
    expect(row.textContent).toContain('36,608.40');
    fixture.componentRef.setInput('lang', 'ar');
    await fixture.whenStable();
    expect(row.open).toBe(true);
    expect(row.textContent).toContain('صافي المستحقات');
    expect(row.textContent).toContain('٣٦٬٦٠٨٫٤٠');
    fixture.componentRef.setInput('view', 'orders');
    await fixture.whenStable();
    expect(host.textContent).toContain('دفاية كهربائية بيورتي');
    expect(host.textContent).toContain('بانتظار الشحن');
    expect(host.textContent).not.toContain('STL-0041');
  });
});
