import { Component, computed, effect, input, output, signal } from '@angular/core';
import { WorkspaceSwitcher } from './workspace-switcher';

export const chapters = [
  {
    id: 'catalog',
    en: 'Catalog',
    ar: 'الكتالوج',
    role: 'Merchant',
    roleAr: 'التاجر',
    action: 'Publish a product',
    actionAr: 'انشر منتجًا',
    cue: 'Check the price and stock, then publish the tea bowl so shoppers can order it.',
    cueAr: 'راجع سعر وعاء الشاي والكمية المتاحة، ثم انشره ليتمكّن عملاؤك من طلبه.',
  },
  {
    id: 'shop',
    en: 'Storefront',
    ar: 'واجهة المتجر',
    role: 'Customer',
    roleAr: 'العميل',
    action: 'Place a sample order',
    actionAr: 'أنشئ طلبًا تجريبيًا',
    cue: 'Choose how many bowls to buy. Your order will appear in the store’s order list.',
    cueAr: 'اختر عدد الأوعية التي تريد شراءها. سيظهر طلبك في قائمة طلبات المتجر.',
  },
  {
    id: 'orders',
    en: 'Orders',
    ar: 'الطلبات',
    role: 'Merchant',
    roleAr: 'التاجر',
    action: 'Prepare an order for shipping',
    actionAr: 'جهّز طلبًا للشحن',
    cue: 'Check what the shopper paid, then mark the order as shipped.',
    cueAr: 'راجع المبلغ الذي دفعه العميل، ثم سجّل شحن الطلب.',
  },
  {
    id: 'settlements',
    en: 'Settlements',
    ar: 'التسويات',
    role: 'Vendor',
    roleAr: 'البائع',
    action: 'Check a seller’s earnings',
    actionAr: 'راجع مستحقات البائع',
    cue: 'See the price the shopper paid, the store’s commission and the amount left for the seller.',
    cueAr: 'قارن بين ما دفعه العميل، وعمولة المتجر، والمبلغ المتبقي للبائع.',
  },
] as const;
export type Chapter = (typeof chapters)[number]['id'];
export function chapterFromHash(hash: string): Chapter {
  const token = hash.split('/').pop();
  if (token === 'products' || token === 'tenant' || token === 'catalog') return 'catalog';
  if (token === 'user' || token === 'shop' || token === 'account') return 'shop';
  if (token === 'orders') return 'orders';
  if (token === 'vendor' || token === 'settlements') return 'settlements';
  return 'catalog';
}
type Demo = { published: boolean; stock: number; qty: number; order: number; shipped: boolean };
const initial: Demo = { published: false, stock: 18, qty: 1, order: 42, shipped: false };
const storeKey = 'cartjoin.public-tour.v1';
function restore(): Demo {
  try {
    const d = JSON.parse(sessionStorage.getItem(storeKey) || 'null');
    if (
      d &&
      typeof d.published === 'boolean' &&
      typeof d.shipped === 'boolean' &&
      [d.stock, d.qty, d.order].every((n) => Number.isSafeInteger(n) && n >= 0) &&
      d.stock <= 18 &&
      d.qty > 0
    )
      return d;
  } catch {}
  return { ...initial };
}
@Component({
  selector: 'cj-tour',
  imports: [WorkspaceSwitcher],
  templateUrl: './product-tour.html',
  styleUrl: './product-tour.scss',
})
export class ProductTour {
  readonly lang = input<'en' | 'ar'>('en');
  readonly start = input<Chapter>('catalog');
  readonly expanded = input(false);
  readonly changed = output<Chapter>();
  readonly chapters = chapters;
  readonly scene = signal<Chapter>('catalog');
  readonly current = computed(() => chapters.find((c) => c.id === this.scene())!);
  readonly data = signal<Demo>(restore());
  readonly units = signal(1);
  readonly orderTab = signal<'overview' | 'payment'>('overview');
  readonly breakdown = signal(false);
  readonly notice = signal('');
  constructor() {
    effect(() => {
      const scene = this.start();
      this.scene.set(scene);
      this.notice.set('');
    });
  }
  t(en: string, ar: string) {
    return this.lang() === 'ar' ? ar : en;
  }
  number(value: number) {
    return new Intl.NumberFormat(this.lang() === 'ar' ? 'ar-EG' : 'en-GB').format(value);
  }
  money(value: number) {
    return this.number(value) + ' ' + this.t('EGP', 'ج.م');
  }
  orderRef() {
    return 'CJ-' + String(this.data().order).padStart(4, '0');
  }
  go(id: Chapter) {
    this.scene.set(id);
    this.notice.set('');
    this.changed.emit(id);
  }
  save(d: Demo) {
    this.data.set(d);
    try {
      sessionStorage.setItem(storeKey, JSON.stringify(d));
    } catch {}
  }
  publish() {
    this.save({ ...this.data(), published: true });
    this.notice.set(this.t('Published to Cedar Studio.', 'نُشر المنتج في متجر سِدر.'));
  }
  placeOrder() {
    const d = this.data();
    const qty = this.units();
    if (!d.published || qty < 1 || qty > d.stock) return;
    this.save({ ...d, stock: d.stock - qty, qty, order: d.order + 1, shipped: false });
    this.units.set(1);
    this.orderTab.set('overview');
    this.go('orders');
    this.notice.set(this.t('Sample order received.', 'تم استلام الطلب التجريبي.'));
  }
  ship() {
    this.save({ ...this.data(), shipped: true });
    this.notice.set(this.t('The order is now marked as shipped.', 'تغيّرت حالة الطلب إلى «تم الشحن».'));
  }
  reset() {
    this.save({ ...initial });
    this.units.set(1);
    this.orderTab.set('overview');
    this.breakdown.set(false);
    this.go('catalog');
    this.notice.set(this.t('Tour restarted.', 'بدأت الجولة من جديد.'));
  }
}
