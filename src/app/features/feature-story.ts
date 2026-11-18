import { Component, input, signal } from '@angular/core';
import { LiveProduct } from '../product-demo/live-product';

const experiences = [
  {
    id: 'user',
    name: ['Customer storefront', 'واجهة المتجر'],
    title: ['Find a product and place an order.', 'من اختيار المنتج إلى تأكيد الطلب.'],
    body: [
      'Customers shop under your store’s name. They can choose a size or color, check delivery options and place an order in Arabic or English.',
      'يتسوّق عميلك في متجر يحمل اسمك. يختار المقاس أو اللون، ويراجع خيارات التوصيل، ثم يُتمّ طلبه بالعربية أو الإنجليزية.',
    ],
    points: [
      [
        'Save a favorite and find it again on the next visit.',
        'يحفظ العميل المنتج في المفضّلة ليعود إليه لاحقًا.',
      ],
      [
        'Open a past order to check its status or request a return.',
        'يفتح طلبًا سابقًا لمتابعة حالته أو طلب إرجاعه.',
      ],
    ],
    chapter: 'shop',
    cta: ['Try the sample storefront', 'جرّب التسوّق من المتجر'],
    alt: ['Customer view of the Noor Market storefront', 'واجهة سوق نور كما يراها العميل'],
  },
  {
    id: 'tenant',
    name: ['Merchant dashboard', 'لوحة التاجر'],
    title: ['See which paid orders still need shipping.', 'اعرف أيّ الطلبات المدفوعة ينتظر الشحن.'],
    body: [
      'Open an order to see what the customer bought, how much they paid and whether the shipment has left your store.',
      'افتح الطلب لترى ما اشتراه العميل، والمبلغ الذي دفعه، وهل خرجت الشحنة من متجرك.',
    ],
    points: [
      [
        'Check stock for each size or color before you publish.',
        'راجع مخزون كل مقاس أو لون قبل نشر المنتج.',
      ],
      [
        'Match a return or refund to the original order.',
        'ارجع إلى الطلب الأصلي عند مراجعة المرتجعات والمبالغ المستردّة.',
      ],
    ],
    chapter: 'orders',
    cta: ['Try the order list', 'جرّب متابعة الطلبات'],
    alt: [
      'The CartJoin merchant dashboard showing the store overview',
      'لوحة التاجر في كارت جوين تعرض ملخص المتجر',
    ],
  },
  {
    id: 'vendor',
    name: ['Vendor portal', 'بوابة البائع'],
    title: ['Know what each seller is owed.', 'اعرف مستحقات كل بائع.'],
    body: [
      'Choose which sellers can trade in your marketplace. Each approved seller can prepare their orders and check what they earned after commission.',
      'استضف بائعين مستقلين في سوقك. يستطيع البائع بعد اعتماده تجهيز طلباته ومراجعة صافي مستحقاته بعد احتساب العمولة.',
    ],
    points: [
      [
        'Sellers see their own orders in the store they select.',
        'يتابع البائع طلباته الخاصة داخل المتجر الذي يختاره.',
      ],
      [
        'Open a statement to trace a settlement back to a sale.',
        'يفتح كشف الحساب لمعرفة البيع الذي جاءت منه التسوية.',
      ],
    ],
    chapter: 'settlements',
    cta: ['Inspect a sample settlement', 'جرّب مراجعة تسوية'],
    alt: [
      'The vendor portal showing the selected store workspace',
      'بوابة البائع تعرض مساحة العمل للمتجر المختار',
    ],
  },
] as const;

@Component({
  selector: 'cj-feature-story',
  imports: [LiveProduct],
  templateUrl: './feature-story.html',
  styleUrl: './feature-story.scss',
})
export class FeatureStory {
  readonly lang = input<'en' | 'ar'>('en');
  readonly experiences = experiences;
  readonly selected = signal<(typeof experiences)[number]>(experiences[0]);

  t(words: readonly [string, string]): string {
    return words[this.lang() === 'ar' ? 1 : 0];
  }
}
