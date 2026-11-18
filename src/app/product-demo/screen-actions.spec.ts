import { TestBed } from '@angular/core/testing';
import { ScreenActions, type ScreenAction } from './screen-actions';

describe('ScreenActions', () => {
  const product = {
    id: '8',
    kind: 'a',
    label: 'وعاء شاي خزفي من مشغل نور ‏٢٥٠ ج.م.‏',
  } satisfies ScreenAction;

  it('groups screen actions first and finds a localized price using either digit set', () => {
    const fixture = TestBed.createComponent(ScreenActions);
    fixture.componentRef.setInput('lang', 'ar');
    fixture.componentRef.setInput('actions', [
      { id: '1', group: 'navigation', label: 'المتجر' },
      product,
      { id: '9', label: 'الحساب' },
    ]);
    const finder = fixture.componentInstance;
    expect(finder.ordered().map((action) => action.id)).toEqual(['8', '9', '1']);
    for (const value of ['250', '٢٥٠', '۲۵۰']) {
      finder.query.set(value);
      expect(finder.active()?.id).toBe(product.id);
      const row = finder.filtered()[0].items[0];
      expect(row.name).toBe('وعاء شاي خزفي من مشغل نور');
      expect(row.price).toBe('٢٥٠ ج.م.');
    }
  });

  it('keeps the selected action when a stationary pointer receives another event', () => {
    const fixture = TestBed.createComponent(ScreenActions);
    fixture.componentRef.setInput('actions', [product, { id: '7', label: 'Search' }]);
    const finder = fixture.componentInstance;
    const pointer = { pointerType: 'mouse', clientX: 184, clientY: 213 } as PointerEvent;
    finder.hover(pointer, '7');
    finder.hover(pointer, product.id);
    expect(finder.active()?.id).toBe('7');
    finder.hover({ ...pointer, clientX: 189 } as PointerEvent, product.id);
    expect(finder.active()?.id).toBe(product.id);
  });
});
