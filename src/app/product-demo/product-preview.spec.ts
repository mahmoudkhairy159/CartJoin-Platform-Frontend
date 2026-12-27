import { DeferBlockBehavior, TestBed } from '@angular/core/testing';
import { ProductPreview } from './product-preview';

describe('Public demo preview', () => {
  function preview(switcher = true) {
    TestBed.configureTestingModule({ deferBlockBehavior: DeferBlockBehavior.Manual });
    const fixture = TestBed.createComponent(ProductPreview);
    const host: HTMLElement = fixture.nativeElement;
    const set = (view: string, role: string) => {
      fixture.componentRef.setInput('view', view);
      fixture.componentRef.setInput('role', role);
      fixture.detectChanges();
    };
    fixture.componentRef.setInput('lang', 'en');
    fixture.componentRef.setInput('showSwitcher', switcher);
    set('catalog', 'tenant');
    return { fixture, host, set };
  }

  it('does not instantiate the live block until explicitly opened, and releases it on return', async () => {
    const { host, fixture, set } = preview();
    expect(host.querySelector('cj-live-product')).toBeNull();
    expect(await fixture.getDeferBlocks()).toHaveLength(0);
    const toggle = host.querySelector<HTMLButtonElement>('.live-toggle')!;
    toggle.click();
    fixture.detectChanges();
    expect(await fixture.getDeferBlocks()).toHaveLength(1);
    set('shop', 'user');
    expect(fixture.componentInstance.live()).toBe(true);
    toggle.click();
    fixture.detectChanges();
    expect(await fixture.getDeferBlocks()).toHaveLength(0);
  });

  it('separates search and open dialogs when switching between catalog and storefront', () => {
    const { host, fixture, set } = preview();
    const search = host.querySelector('input')!;
    search.value = 'no match';
    search.dispatchEvent(new Event('input'));
    fixture.detectChanges();
    expect(host.querySelector('.product')).toBeNull();
    set('shop', 'user');
    expect(host.querySelectorAll('.product')).toHaveLength(3);
    const dialog = host.querySelector('dialog')!;
    dialog.open = true;
    set('catalog', 'tenant');
    expect(dialog.isConnected).toBe(false);
    expect(host.querySelector('dialog[open], .basket')).toBeNull();
  });

  it('returns each Features tab to a session-free preview', async () => {
    const { host, fixture, set } = preview(false);
    set('shop', 'user');
    host.querySelector<HTMLButtonElement>('.live-toggle')!.click();
    fixture.detectChanges();
    expect(await fixture.getDeferBlocks()).toHaveLength(1);
    set('orders', 'tenant');
    expect(await fixture.getDeferBlocks()).toHaveLength(0);
    expect(host.textContent).toContain('CJ-DEMO-0042');
    set('settlements', 'vendor');
    expect(host.textContent).toContain('STL-0041');
    expect(host.querySelector('cj-live-product, img')).toBeNull();
  });
});
