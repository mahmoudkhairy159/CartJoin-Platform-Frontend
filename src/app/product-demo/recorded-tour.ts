import captures from '../guides/tour-images.json';
import { type LiveRole, type Locale, type ProductView } from './product-demo-client';

const screens = {
  storefront: ['user:/', 'user-home', 'Storefront', 'واجهة المتجر'],
  shop: ['user:/shop', 'user-shop', 'Shop the catalog', 'تصفّح المنتجات'],
  product: ['user:/product/:slug', 'user-product-slug', 'Product details', 'تفاصيل المنتج'],
  cart: ['user:/cart', 'user-cart', 'Shopping cart', 'سلة التسوق'],
  giftCards: ['user:/account/gift-cards', 'user-account-gift-cards', 'Gift cards', 'بطاقات الهدايا'],
  dashboard: ['tenant:/dashboard', 'tenant-dashboard', 'Store overview', 'نظرة عامة على المتجر'],
  catalog: ['tenant:/products', 'tenant-products', 'Product catalog', 'كتالوج المنتجات'],
  listing: ['tenant:/products/:id', 'tenant-products-id', 'Product listing', 'بيانات المنتج'],
  orders: ['tenant:/orders', 'tenant-orders', 'Customer orders', 'طلبات العملاء'],
  order: ['tenant:/fulfillment/orders/:id', 'tenant-fulfillment-orders-id', 'Order details', 'تفاصيل الطلب'],
  shipments: ['tenant:/shipments', 'tenant-shipments', 'Shipments', 'الشحنات'],
  vendor: ['vendor:/dashboard', 'vendor-dashboard', 'Seller overview', 'نظرة عامة للبائع'],
  settlements: ['vendor:/settlements', 'vendor-settlements', 'Seller settlements', 'تسويات البائع'],
  profit: ['vendor:/reports/profit', 'vendor-reports-profit', 'Profit report', 'تقرير الأرباح'],
} as const satisfies Record<string, readonly [keyof typeof captures, string, string, string]>;

const sequences = {
  shop: ['shop', 'product', 'cart'],
  'gift-cards': ['giftCards', 'cart'],
  catalog: ['catalog', 'listing', 'orders'],
  orders: ['orders', 'order', 'shipments'],
  settlements: ['settlements', 'profit'],
  user: ['storefront', 'shop', 'product', 'cart'],
  tenant: ['dashboard', 'catalog', 'orders'],
  vendor: ['vendor', 'settlements', 'profit'],
} as const satisfies Record<ProductView | LiveRole, readonly (keyof typeof screens)[]>;

export function recordedTour(key: keyof typeof sequences, lang: Locale) {
  return sequences[key].map(id => {
    const [capture, feature, en, ar] = screens[id];
    return { feature, image: captures[capture][lang], title: lang === 'ar' ? ar : en };
  });
}
