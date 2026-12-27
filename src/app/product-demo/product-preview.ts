import { Component, computed, input, linkedSignal, output } from '@angular/core';
import { ActivityPreview } from './activity-preview';
import { CatalogPreview } from './catalog-preview';
import { LiveProduct } from './live-product';
import { productViews, type LiveRole, type Locale, type ProductView } from './product-demo-client';

@Component({
  imports: [ActivityPreview, CatalogPreview, LiveProduct],
  selector: 'cj-product-preview',
  styleUrl: './product-preview.scss',
  templateUrl: './product-preview.html',
})
export class ProductPreview {
  readonly lang = input.required<Locale>();
  readonly role = input.required<LiveRole>();
  readonly view = input.required<ProductView>();
  readonly showSwitcher = input(true);
  readonly roleChange = output<LiveRole>();
  // Features tabs always start with the local sample. The tour's live picker
  // can change chapters without unexpectedly closing an open demo.
  readonly live = linkedSignal({
    source: () => this.showSwitcher() ? null : this.view(),
    computation: () => false,
  });
  protected readonly title = computed(() => {
    if (this.view() === 'catalog') return this.t('Product catalog', 'كتالوج المنتجات');
    if (this.view() === 'shop') return this.t('Sample store', 'متجر تجريبي');
    return productViews[this.view()][this.lang()];
  });

  protected t(en: string, ar: string) {
    return this.lang() === 'ar' ? ar : en;
  }
}
