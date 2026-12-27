import { TestBed } from '@angular/core/testing';
import { CatalogPreview } from './catalog-preview';

describe('Catalog preview', () => {
  function render(shop = false) {
    const fixture = TestBed.createComponent(CatalogPreview);
    fixture.componentRef.setInput('lang', 'en');
    fixture.componentRef.setInput('shop', shop);
    fixture.detectChanges();
    const host: HTMLElement = fixture.nativeElement;
    const input = host.querySelector('input')!;
    const search = (value: string) => {
      input.value = value;
      input.dispatchEvent(new Event('input'));
      fixture.detectChanges();
    };
    const click = (selector: string) => {
      host.querySelector<HTMLButtonElement>(selector)!.click();
      fixture.detectChanges();
    };
    const dialog = host.querySelector('dialog')!;
    const titles: string[] = [];
    dialog.showModal = () => {
      titles.push(dialog.querySelector('h3')!.textContent.trim());
      dialog.open = true;
    };
    return { fixture, host, input, search, click, dialog, titles };
  }

  it('filters English and Arabic names and SKUs, clears an empty search and changes layout', () => {
    const { host, input, fixture, search, click } = render();
    expect(host.querySelectorAll('.product')).toHaveLength(3);
    expect(host.querySelector('.basket')).toBeNull();
    search('   showcase-heat-mvr1800  ');
    expect(host.querySelectorAll('.product')).toHaveLength(1);
    expect(host.querySelector('.product')?.textContent).toContain('3,160.00');
    search('لوكسيل');
    expect(host.querySelector('.name')?.textContent).toContain('Luxsell');
    fixture.componentRef.setInput('lang', 'ar');
    search('Bedroom');
    expect(host.querySelector('.name')?.textContent).toContain('غرفة نوم');
    search('absent');
    expect(host.querySelectorAll('.product')).toHaveLength(0);
    click('.empty button');
    expect(input.value).toBe('');
    expect(document.activeElement).toBe(input);
    click('.layouts button:last-child');
    expect(host.querySelectorAll('.list .product')).toHaveLength(3);
    expect(host.querySelector('.layouts button:last-child')?.getAttribute('aria-pressed')).toBe('true');
  });

  it('renders the product title before opening, without showing cart actions to merchants', () => {
    const { click, dialog, titles } = render();
    click('.product');
    expect(titles).toEqual(['Product details']);
    expect(dialog.textContent).toContain('SHOWCASE-HEAT-MVR1800');
    expect(dialog.querySelector('.detail button')).toBeNull();
  });

  it('tracks local cart totals, stock limits and removal', () => {
    const { click, dialog, titles } = render(true);
    click('.basket');
    expect(titles).toEqual(['Sample cart']);
    expect(dialog.textContent).toContain('Your cart is empty.');
    dialog.open = false;
    click('.product');
    click('.detail .button');
    expect(dialog.querySelector('.total')?.textContent).toContain('3,160.00');
    const plus = '.quantity button:last-child';
    for (let i = 1; i < 18; i++) click(plus);
    expect(dialog.querySelector(plus)?.getAttribute('aria-disabled')).toBe('true');
    click(plus);
    expect(dialog.querySelector('.total')?.textContent).toContain('56,880.00');
    for (let i = 0; i < 18; i++) click('.quantity button');
    expect(dialog.querySelector('.cart-line')).toBeNull();
    expect(dialog.textContent).toContain('Your cart is empty.');
  });
});
