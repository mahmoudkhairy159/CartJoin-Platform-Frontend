import type { LiveRole, ProductView } from '../product-demo/product-demo-client';

export const chapters = [
  {
    id: 'catalog',
    role: 'tenant',
    en: 'Catalog',
    ar: 'الكتالوج',
    action: 'Find a product',
    actionAr: 'ابحث عن منتج',
    cue: 'Search the sample catalog for MVR1800. Open the Beauty heater to check its price, SKU and stock.',
    cueAr: 'ابحث عن MVR1800 في الكتالوج التجريبي، ثم افتح دفاية بيورتي لمراجعة السعر ورمز المنتج والمخزون.',
  },
  {
    id: 'shop',
    role: 'user',
    en: 'Storefront',
    ar: 'واجهة المتجر',
    action: 'Shop the catalog',
    actionAr: 'تصفّح منتجات المتجر',
    cue: 'Add a product to the sample cart. Change the quantity to see how the subtotal changes.',
    cueAr: 'أضف منتجًا إلى السلة التجريبية، ثم غيّر الكمية لترى كيف يتغيّر المجموع.',
  },
  {
    id: 'gift-cards',
    role: 'user',
    en: 'Gift cards',
    ar: 'بطاقات الهدايا',
    action: 'Review a card and its activity',
    actionAr: 'راجع البطاقة وحركاتها',
    cue: 'Check the sample card’s balance after a purchase. Open the live demo to see the recipient and delivery fields.',
    cueAr: 'راجع رصيد البطاقة التجريبية بعد الشراء. افتح العرض المباشر للاطّلاع على حقول المستلم والإرسال.',
  },
  {
    id: 'orders',
    role: 'tenant',
    en: 'Orders',
    ar: 'الطلبات',
    action: 'Review an order',
    actionAr: 'راجع تفاصيل الطلب',
    cue: 'Open a sample order. Compare its payment status with its shipping status, then check the items ordered.',
    cueAr: 'افتح طلبًا تجريبيًا وقارن حالة الدفع بحالة الشحن، ثم راجع المنتجات التي طلبها العميل.',
  },
  {
    id: 'settlements',
    role: 'vendor',
    en: 'Settlements',
    ar: 'التسويات',
    action: 'Read a settlement',
    actionAr: 'راجع تفاصيل التسوية',
    cue: 'Choose View beside a settlement. Compare gross sales, commission and the seller’s net amount.',
    cueAr: 'اختر «عرض» بجانب إحدى التسويات، ثم قارن إجمالي المبيعات بالعمولة وصافي مستحقات البائع.',
  },
] as const satisfies ReadonlyArray<{
  id: ProductView;
  role: LiveRole;
  en: string;
  ar: string;
  action: string;
  actionAr: string;
  cue: string;
  cueAr: string;
}>;

export function chapterFromHash(hash: string) {
  const token = hash.split('/').pop();
  if (token === 'user' || token === 'shop' || token === 'account') return 'shop';
  if (token === 'gift-cards') return 'gift-cards';
  if (token === 'orders') return 'orders';
  if (token === 'vendor' || token === 'settlements') return 'settlements';
  return 'catalog';
}
