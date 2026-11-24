const stamp = '2026-11-18T10:00:00Z';
const seeds = [
  [18, 'beauty-electric-heater-1800w-mvr-1800bl', 'Beauty Electric Heater 1800W MVR-1800 BL', 'دفاية كهربائية بيورتي 1800 وات موديل MVR-1800 BL', 'SHOWCASE-HEAT-MVR1800', 3160, 18],
  [24, 'luxsell-fan-heater-2000w-lx-6331', 'Luxsell Fan Heater 2000W LX-6331', 'دفاية كهربائية مروحة لوكسيل 2000 وات موديل LX-6331', 'SHOWCASE-FAN-LX6331', 955, 12],
  [31, 'italian-mdf-bedroom-4-pieces-gray', 'Italian MDF 4-Piece Bedroom Set — Gray', 'غرفة نوم MDF إيطالي 4 قطع رمادي', 'SHOWCASE-BEDROOM-4P', 40676, 26]
];
const dec = (n) => Number(n).toFixed(2);
function model(lang) {
  const t = (en, ar) => (lang === 'ar' ? ar : en);
  const store = {
    id: 1,
    name: t('Cedar Studio', 'متجر سِدر'),
    code: 'CEDAR',
    slug: 'cedar-studio',
    logo_url: null,
    image_url: null,
    status: 1,
    is_active: 1,
    type: 2,
    working_days: [],
    translations: [],
    owners: [],
    marketplace_enabled: true
  };
  const vendor = {
    id: 7,
    name: t('Noor Atelier', 'مشغل نور'),
    slug: 'noor-atelier',
    code: 'NOOR',
    logo_url: null,
    status: 1,
    tenant_id: 1
  };
  const customer = {
    id: 8,
    name: t('Mariam Adel', 'مريم عادل'),
    username: 'demo-shopper',
    email: 'shopper@example.invalid',
    phone: null,
    is_active: 1
  };
  const actor = {
    id: 1,
    tenant_id: 1,
    vendor_id: 7,
    role_id: 1,
    name: t('Salma Noor', 'سلمى نور'),
    username: 'demo',
    is_active: 1,
    is_owner: 1,
    blocked: 0,
    image_url: null,
    role: {
      id: 1,
      name: t('Demo workspace', 'مساحة تجريبية'),
      permission_type: 1,
      permissions: []
    },
    tenant: store,
    vendor
  };
  const categories = [
    {
      id: 3,
      name: t('Home Appliances', 'أجهزة كهربائية'),
      slug: 'home-appliances',
      pivot: { is_primary: 1 },
      primary: true,
      is_active: 1,
      children: [],
      parent_id: null,
      products_count: 3
    }
  ];
  const brand = {
    id: 2,
    name: t('Cedar Goods', 'منتجات سِدر'),
    slug: 'cedar-goods',
    products_count: 3,
    is_active: 1
  };
  const products = seeds.map(([id, slug, en, ar, sku, price, stock], index) => {
    const name = t(en, ar);
    const description = t(
      'Home appliances and furniture from Cedar Studio.',
      'أجهزة كهربائية وأثاث منزلي من متجر سِدر.'
    );
    const image = '/guest-media/' + ['electric-heater.webp', 'fan-heater.webp', 'bedroom-set.webp'][index];
    const variant = {
      id: 100 + id,
      sku,
      product_id: id,
      name,
      price: dec(price),
      base_price: dec(price),
      currency: 'EGP',
      is_default: true,
      is_active: true,
      stock_status: 'in_stock',
      quantity_available: stock,
      attribute_values: [],
      image_url: image
    };
    return {
      id,
      slug,
      sku,
      name,
      description,
      short_description: description,
      tenant_id: 1,
      vendor_id: 7,
      brand_id: 2,
      brand,
      vendor,
      tenant: store,
      categories,
      type: 1,
      type_label: t('Simple', 'بسيط'),
      status: 2,
      status_label: t('Published', 'منشور'),
      price: dec(price),
      price_range: { min: dec(price), max: dec(price) },
      currency: 'EGP',
      is_featured: index === 0,
      image_url: image,
      images: image ? [{ id: 1, url: image, image_url: image, is_primary: true }] : [],
      variants: [variant],
      stock_status: 'in_stock',
      published_at: stamp,
      created_at: stamp,
      updated_at: stamp,
      rating_summary: { avg_rating: 0, review_count: 0, distribution: {} },
      translations: {
        en: { name: en, slug, description: 'A Cedar Studio sample.' },
        ar: { name: ar, slug, description: 'منتج تجريبي من متجر سِدر.' }
      }
    };
  });
  const orders = products.map((p, i) => {
    const id = 42 - i;
    const status = ['pending', 'confirmed', 'delivered'][i],
      grand = p.price;
    const item = {
      id: 90 + i,
      order_id: id,
      variant_id: p.variants[0].id,
      product_id: p.id,
      product_name: p.name,
      variant_name: p.name,
      sku: p.sku,
      unit_price: grand,
      unit_discount: '0.00',
      tax_amount: '0.00',
      quantity: 1,
      line_total: grand,
      image_url: p.image_url
    };
    return {
      id,
      tenant_id: 1,
      user_id: 8,
      vendor_id: 7,
      order_number: 'CJ-DEMO-00' + id,
      status,
      status_label: [
        t('Pending', 'قيد الانتظار'),
        t('Confirmed', 'مؤكد'),
        t('Delivered', 'تم التسليم')
      ][i],
      payment_status: 'paid',
      buyer_name: customer.name,
      vendor_total: grand,
      shipping_status: ['pending', 'shipped', 'delivered'][i],
      subtotal: grand,
      grand_total: grand,
      payable_total: grand,
      external_payment_due: '0.00',
      discount_total: '0.00',
      coupon_discount: '0.00',
      tax_total: '0.00',
      shipping_total: '0.00',
      gift_card_total: '0.00',
      wallet_total: '0.00',
      currency_id: 1,
      currency: 'EGP',
      user: customer,
      customer_name: customer.name,
      vendor,
      items: [item],
      addresses: [],
      status_history: [],
      notes: [],
      invoice_id: id,
      invoice_number: 'INV-' + id,
      placed_at: stamp,
      created_at: stamp,
      updated_at: stamp
    };
  });
  const settlements = [
    {
      id: 41,
      tenant_id: 1,
      tenant_vendor_id: 7,
      vendor_id: 7,
      vendor_name: vendor.name,
      currency_id: 1,
      settlement_number: 'STL-0041',
      period_start: '2026-11-01',
      period_end: '2026-11-15',
      gross_amount: '250.00',
      commission_amount: '25.00',
      net_amount: '225.00',
      carry_forward_amount: '0.00',
      status: 5,
      status_label: t('Paid', 'مدفوع'),
      approved_at: stamp,
      closed_at: stamp,
      paid_at: stamp,
      lines: [
        {
          id: 81,
          settlement_id: 41,
          currency_id: 1,
          source_type: 'order',
          source_id: 40,
          amount: '250.00',
          line_type: 1,
          line_type_label: t('Sale', 'بيع'),
          description: t('Sample product sale', 'عملية بيع تجريبية'),
          effective_at: stamp
        },
        {
          id: 82,
          settlement_id: 41,
          currency_id: 1,
          source_type: 'commission',
          source_id: 40,
          amount: '-25.00',
          line_type: 2,
          line_type_label: t('Commission', 'عمولة'),
          description: t('Sample commission', 'عمولة تجريبية'),
          effective_at: stamp
        }
      ],
      payouts: [],
      created_at: stamp,
      updated_at: stamp
    }
  ];
  const returns = [
    {
      id: 12,
      tenant_id: 1,
      order_id: 40,
      user_id: 8,
      order_number: orders[2].order_number,
      user_name: customer.name,
      return_number: 'RET-0012',
      status: 1,
      status_label: t('Requested', 'مطلوب'),
      reason: t('Item unsuitable', 'المنتج غير مناسب'),
      refund_method: 1,
      items: [],
      notes: null,
      created_at: stamp,
      updated_at: stamp
    }
  ];
  const payouts = [
    {
      id: 61,
      currency_id: 1,
      settlement_id: 41,
      vendor_id: 7,
      vendor_name: vendor.name,
      settlement_number: 'STL-0041',
      payout_number: 'PAY-0061',
      amount: '225.00',
      status: 4,
      status_label: t('Paid', 'مدفوع'),
      paid_at: stamp,
      created_at: stamp
    }
  ];
  const invoices = orders.map((o) => ({
    id: o.id,
    tenant_id: 1,
    user_id: 8,
    invoice_number: o.invoice_number,
    invoiceable_id: o.id,
    subtotal: o.subtotal,
    grand_total: o.grand_total,
    tax_total: '0.00',
    discount_total: '0.00',
    shipping_total: '0.00',
    currency_id: 1,
    status: 2,
    status_label: t('Paid', 'مدفوع'),
    issued_at: stamp,
    paid_at: stamp,
    items: o.items,
    orders: [o],
    orders_count: 1,
    vendors_count: 1,
    currency: 'EGP',
    created_at: stamp,
    payment_method_label: t('Pay on delivery', 'الدفع عند الاستلام'),
    payments: [],
    credit_notes: [],
    billing_snapshot: {},
    issuer_snapshot: {}
  }));
  const balances = products.map((p, i) => ({
    id: p.id,
    product_id: p.id,
    product_name: p.name,
    variant_id: p.variants[0].id,
    variant_sku: p.sku,
    available: seeds[i][6],
    on_hand: seeds[i][6],
    reserved: 0,
    location_id: 1,
    location_name: t('Studio stockroom', 'مخزن المتجر'),
    low_stock_threshold: 3,
    is_low_stock: false,
    created_at: stamp
  }));
  return {
    store,
    vendor,
    customer,
    actor,
    categories,
    brand,
    products,
    orders,
    settlements,
    returns,
    payouts,
    invoices,
    balances,
    t,
    stamp
  };
}
module.exports = { model, dec };
