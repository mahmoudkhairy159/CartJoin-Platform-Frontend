import { ChangeDetectionStrategy, Component, input, signal } from '@angular/core';
import { AppImageComponent } from '@cartjoin/dashboard-core/image';

/** A single illustrative sale. The interactive tour runs separately on /docs. */
@Component({
  selector: 'cj-store-preview',
  imports: [AppImageComponent],
  templateUrl: './store-preview.html',
  styleUrl: './store-preview.scss',
  changeDetection: ChangeDetectionStrategy.OnPush,
})
export class StorePreview {
  readonly lang = input.required<'en' | 'ar'>();
  readonly steps = [
    { id: 'shop', icon: 'ri-store-2-line', en: 'Storefront', ar: 'المتجر' },
    { id: 'order', icon: 'ri-receipt-line', en: 'Order', ar: 'الطلب' },
    { id: 'seller', icon: 'ri-wallet-3-line', en: 'Seller earnings', ar: 'أرباح البائع' },
  ] as const;
  readonly selected = signal<(typeof this.steps)[number]['id']>('shop');

  t(en: string, ar: string) {
    return this.lang() === 'ar' ? ar : en;
  }
}
