import type { LiveRole, ProductView } from '../product-demo/product-demo-client';

export const chapters = [
  {
    id: 'catalog',
    role: 'tenant',
    en: 'Catalog',
    ar: 'الكتالوج',
    action: 'Find a product',
    actionAr: 'ابحث عن منتج',
    cue: 'Search for CDR-018 in the product list. Open the stoneware tea bowl to review its details.',
    cueAr: 'ابحث عن CDR-018 في قائمة المنتجات، ثم افتح وعاء الشاي الخزفي للاطّلاع على تفاصيله.',
  },
  {
    id: 'shop',
    role: 'user',
    en: 'Storefront',
    ar: 'واجهة المتجر',
    action: 'Shop the catalog',
    actionAr: 'تصفّح منتجات المتجر',
    cue: 'Open a product in the shop to see the price and available options as a customer.',
    cueAr: 'افتح أحد المنتجات في المتجر للاطّلاع على السعر والخيارات المتاحة للعميل.',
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
  if (token === 'orders') return 'orders';
  if (token === 'vendor' || token === 'settlements') return 'settlements';
  return 'catalog';
}
