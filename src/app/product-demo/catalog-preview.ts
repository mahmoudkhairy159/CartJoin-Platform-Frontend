import { afterNextRender, Component, computed, inject, Injector, input, signal } from '@angular/core';
import { AppImageComponent } from '@cartjoin/dashboard-core/image';
import catalog from '../../../scripts/product-demo/fixtures/catalog.json';
import type { Locale } from './product-demo-client';

type Product = (typeof catalog)[number];

@Component({
  imports: [AppImageComponent],
  selector: 'cj-catalog-preview',
  styleUrl: './catalog-preview.scss',
  templateUrl: './catalog-preview.html',
})
export class CatalogPreview {
  readonly lang = input.required<Locale>();
  readonly shop = input(false);
  protected readonly query = signal('');
  protected readonly list = signal(false);
  private readonly injector = inject(Injector);
  protected readonly selected = signal<Product | null | undefined>(undefined);
  protected readonly products = computed(() => {
    const term = this.query().trim().toLowerCase();
    return catalog.filter((product) =>
      [product.en, product.ar, product.sku].some((text) => text.toLowerCase().includes(term)),
    );
  });
  protected readonly number = computed(() => new Intl.NumberFormat(this.lang() === 'ar' ? 'ar-EG' : 'en'));
  protected readonly money = computed(() =>
    new Intl.NumberFormat(this.lang() === 'ar' ? 'ar-EG' : 'en', { style: 'currency', currency: 'EGP' }),
  );

  // The preview never writes to the visitor's store or to a live guest session.
  protected readonly quantities = signal<Record<number, number>>({});
  protected readonly lines = computed(() =>
    catalog.map(product => ({ product, quantity: this.quantities()[product.id] ?? 0 }))
      .filter(line => line.quantity > 0),
  );
  protected readonly count = computed(() => this.lines().reduce((sum, line) => sum + line.quantity, 0));
  protected readonly subtotal = computed(() =>
    this.lines().reduce((sum, { product, quantity }) => sum + product.price * quantity, 0),
  );

  protected open(panel: HTMLDialogElement, item: Product | null) {
    this.selected.set(item);
    // Render the title and contents before the browser announces the dialog.
    afterNextRender(() => panel.showModal(), { injector: this.injector });
  }

  protected add(item: Product, next: HTMLButtonElement) {
    this.change(item, 1);
    this.selected.set(null);
    afterNextRender(() => next.focus(), { injector: this.injector });
  }

  protected change(product: Product, delta: 1 | -1, onRemove?: HTMLButtonElement) {
    const current = this.quantities();
    const quantity = (current[product.id] ?? 0) + delta;
    if (quantity < 0 || quantity > product.stock) return;
    this.quantities.set({ ...current, [product.id]: quantity });
    if (!quantity) onRemove?.focus();
  }

  protected t(en: string, ar: string) {
    return this.lang() === 'ar' ? ar : en;
  }
}
