import { AppImageComponent } from '@cartjoin/dashboard-core/image';
import { screenImageSources } from '../guides/screen-image-dimensions';
import { Component, computed, input, signal } from '@angular/core';
import { ProductPreview } from '../product-demo/product-preview';
import type { LiveRole, ProductView } from '../product-demo/product-demo-client';

type Copy = readonly [english: string, arabic: string];
interface Workspace {
  role: LiveRole;
  view: ProductView;
  icon: string;
  name: Copy;
  shortName: Copy;
  task: Copy;
  cue: Copy;
  headline: Copy;
  guides: ReadonlyArray<{ screen: string; title: Copy; detail: Copy }>;
}
const workspaces: readonly Workspace[] = [
  {
    role: 'user',
    view: 'shop',
    icon: 'ri-store-2-line',
    name: ['Customer storefront', 'واجهة المتجر'],
    shortName: ['Storefront', 'المتجر'],
    task: ['Browse the catalog', 'تصفّح المنتجات'],
    cue: [
      'Open the electric heater to see its price and add it to the cart.',
      'افتح الدفاية الكهربائية لترى سعرها وتضيفها إلى السلة.',
    ],
    headline: ['How customers shop', 'كيف يتسوّق عملاؤك'],
    guides: [
      {
        screen: 'user-shop',
        title: ['Find a product', 'البحث عن منتج'],
        detail: [
          'Browse the catalog and narrow it by category.',
          'تصفّح الكتالوج واعرض المنتجات حسب الفئة.',
        ],
      },
      {
        screen: 'user-cart',
        title: ['Review the shopping cart', 'مراجعة سلة التسوق'],
        detail: [
          'Change a quantity and check the total before checkout.',
          'عدّل الكمية وراجع الإجمالي قبل إتمام الطلب.',
        ],
      },
      {
        screen: 'user-track',
        title: ['Track an order placed without an account', 'تتبّع طلبًا أُرسل من دون حساب'],
        detail: [
          'Look up an order with its reference and phone number.',
          'استعلم عن الطلب برقمه ورقم الهاتف المرتبط به.',
        ],
      },
    ],
  },
  {
    role: 'tenant',
    view: 'orders',
    icon: 'ri-dashboard-line',
    name: ['Merchant dashboard', 'لوحة التاجر'],
    shortName: ['Merchant', 'التاجر'],
    task: ['Review customer orders', 'راجِع طلبات العملاء'],
    cue: [
      'Open an order and check whether it has been paid and shipped.',
      'افتح أحد الطلبات وراجع حالتي الدفع والشحن.',
    ],
    headline: ['How your team runs the store', 'كيف يدير فريقك المتجر'],
    guides: [
      {
        screen: 'tenant-products',
        title: ['Manage the catalog', 'إدارة الكتالوج'],
        detail: [
          'Find a product by name or SKU and review its listing.',
          'ابحث عن المنتج باسمه أو رمزه وراجع بياناته.',
        ],
      },
      {
        screen: 'tenant-orders',
        title: ['Prepare an order', 'تجهيز الطلبات'],
        detail: [
          'See what the customer ordered and what still needs to ship.',
          'راجع ما طلبه العميل وما ينتظر الشحن.',
        ],
      },
      {
        screen: 'tenant-returns',
        title: ['Follow a return', 'متابعة المرتجعات'],
        detail: [
          'Review received parcels, stock decisions, and refund progress from the original order.',
          'راجع الطرود المستلمة وقرارات المخزون وحالة الاسترداد من الطلب الأصلي.',
        ],
      },
    ],
  },
  {
    role: 'vendor',
    view: 'settlements',
    icon: 'ri-receipt-line',
    name: ['Seller portal', 'بوابة البائع'],
    shortName: ['Seller', 'البائع'],
    task: ['Check seller earnings', 'راجِع مستحقات البائع'],
    cue: [
      'Open a settlement to compare gross sales, commission and net earnings.',
      'افتح إحدى التسويات وراجع المبيعات والعمولة وصافي المستحقات.',
    ],
    headline: ['How sellers work with you', 'كيف يعمل البائعون معك'],
    guides: [
      {
        screen: 'vendor-products',
        title: ['List products for sale', 'عرض المنتجات للبيع'],
        detail: [
          'See the products a seller offers through your marketplace.',
          'اطّلع على المنتجات التي يعرضها البائع في سوقك.',
        ],
      },
      {
        screen: 'vendor-orders',
        title: ['Fulfill the seller’s orders', 'تجهيز طلبات البائع'],
        detail: ['Review the items that belong to that seller.', 'راجع الأصناف المطلوبة من هذا البائع.'],
      },
      {
        screen: 'vendor-settlements',
        title: ['Read a settlement', 'قراءة كشف التسوية'],
        detail: [
          'See how commission affects the amount the seller receives.',
          'تعرّف على أثر العمولة في المبلغ المستحق للبائع.',
        ],
      },
    ],
  },
];

@Component({
  selector: 'cj-feature-story',
  imports: [AppImageComponent, ProductPreview],
  templateUrl: './feature-story.html',
  styleUrl: './feature-story.scss',
})
export class FeatureStory {
  readonly catalogImage = computed(() => '/tour-screens/user-vendor-slug-native-' + this.lang() + '.webp');
  readonly catalogImageSources = computed(() => screenImageSources(this.catalogImage(), 1440));
  readonly lang = input<'en' | 'ar'>('en');
  readonly workspaces = workspaces;
  readonly selected = signal(workspaces[0]);

  t(words: Copy): string {
    return words[this.lang() === 'ar' ? 1 : 0];
  }
  guide(screen?: string): string {
    const base = '/docs/' + this.lang() + '#guides/' + this.selected().role;
    return base + (screen ? '/screen/' + screen : '/features');
  }
}
