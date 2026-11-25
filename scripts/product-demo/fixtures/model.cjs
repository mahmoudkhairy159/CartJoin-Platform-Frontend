const { createHash } = require('node:crypto');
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
      gross_amount: '40676.00',
      commission_amount: '4067.60',
      net_amount: '36608.40',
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
          amount: '40676.00',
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
          amount: '-4067.60',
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
      amount: '36608.40',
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
    // Backend InvoiceStatus: 2 is issued, 3 is paid.
    status: 3,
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
  // The store's own platform plan: the public Marketplace package, paid monthly and in good standing.
  const tiers = {
    store: {
      en: { name: 'Store', description: 'Sell your own products in a bilingual storefront. Manage stock, orders and payments with your team.' },
      ar: { name: 'المتجر', description: 'بِع منتجاتك في متجر بالعربية والإنجليزية، وتابع المخزون والطلبات والمدفوعات مع فريقك.' },
      limits: { max_products: 500, max_staff: 3, max_vendors: 0 }
    },
    marketplace: {
      en: { name: 'Marketplace', description: 'Bring independent sellers into one marketplace. Approve vendors, manage orders and track each seller’s earnings.' },
      ar: { name: 'السوق متعدد البائعين', description: 'اجمع بائعين مستقلين في سوق واحد، ووافق على انضمامهم، وتابع الطلبات ومستحقات كل بائع.' },
      limits: { max_products: 5000, max_staff: 10, max_vendors: 25 }
    }
  };
  const featureDetails = [
    ['tenant.catalog.import', 'Catalog import', 'استيراد الكتالوج'],
    ['tenant.catalog.export', 'Catalog spreadsheet export', 'تصدير الكتالوج'],
    ['tenant.coupons.create', 'Create coupons', 'إنشاء كوبونات الخصم'],
    ['tenant.flash-sales.create', 'Create flash sales', 'إنشاء عروض لفترة محدودة']
  ].map(([key, en, ar]) => ({ key, audience: 'tenant', label: t(en, ar), description: t(en, ar) }));
  const plans = [
    ['store', 1, '499.00'], ['store', 2, '4990.00'], ['marketplace', 1, '1499.00'], ['marketplace', 2, '14990.00']
  ].map(([tier, cycle, price], index) => ({
    id: index + 1,
    package_key: tier,
    slug: tier + (cycle === 1 ? '-monthly' : '-annual'),
    version: 1,
    name: t(tiers[tier].en.name, tiers[tier].ar.name),
    description: t(tiers[tier].en.description, tiers[tier].ar.description),
    translations: { en: tiers[tier].en, ar: tiers[tier].ar },
    billing_cycle: cycle,
    currency_code: 'EGP',
    price,
    checkout_price: price,
    trial_days: 14,
    grace_days: 7,
    ...tiers[tier].limits,
    max_branches: null,
    max_orders: null,
    marketplace_enabled: tier === 'marketplace',
    feature_keys: featureDetails.map(({ key }) => key),
    feature_details: featureDetails,
    is_test: false,
    is_published: true,
    is_active: true,
    is_acquirable: true,
    published_at: '2026-01-06T10:00:00Z',
    retired_at: null
  }));
  const plan = plans[2];
  const period = { period_starts_at: stamp, period_ends_at: '2026-12-18T10:00:00Z' };
  const billing = {
    plans,
    overview: {
      test_payments_available: false,
      subscription: {
        id: 1,
        tenant_id: 1,
        plan,
        pending_plan_id: null,
        pending_plan: null,
        status: 2,
        status_label: t('Active', 'نشط'),
        trial_ends_at: null,
        ...period,
        grace_ends_at: null,
        prepaid_invoice_id: null,
        cancel_at_period_end: false,
        exception_code: null,
        exception_invoice_id: null
      },
      usage: { products: products.length, vendors: 1, staff: 1, branches: 1, orders: orders.length },
      quotas: { orders: { used: orders.length, limit: null, remaining: null } },
      legacy_access: false,
      new_sales_allowed: true,
      service_access: {
        state: 'active', access_ends_at: period.period_ends_at, grace_ends_at: null, new_sales_allowed: true
      },
      mode: 2,
      downgrade_blockers: {}
    },
    invoices: [{
      id: 1,
      tenant_id: 1,
      number: 'CJ-SUB-CEDAR2026NOV',
      plan_id: plan.id,
      currency_code: 'EGP',
      subtotal: plan.price,
      discount_total: '0.00',
      tax_total: '0.00',
      total: plan.price,
      status: 2,
      status_label: t('Paid', 'مدفوع'),
      is_test: false,
      live_payment_available: false,
      payable: false,
      payment_state: 'paid',
      ...period,
      paid_at: stamp,
      due_at: stamp,
      payment_reference: 'DEMO-SUB-0001',
      failure_code: null
    }]
  };
  // One fulfilment record per order, following the order's own state: only a confirmed order is
  // open for packing, and a parcel exists once the order has been handed to the carrier.
  function packing(order) {
    const handed = order.shipping_status !== 'pending', delivered = order.shipping_status === 'delivered';
    const open = ['confirmed', 'processing'].includes(order.status);
    const parcelId = 300 + order.id;
    const moment = (done) => (done ? stamp : null);
    const snapshot = {
      order_id: order.id,
      tenant_id: 1,
      vendor_id: vendor.id,
      order_status: order.status,
      items: order.items.map((item) => ({
        id: item.id, vendor_id: vendor.id, sku: item.sku, product_name: item.product_name,
        quantity: item.quantity, refunded_quantity: 0, required_quantity: item.quantity
      })),
      parcels: handed ? [{
        id: parcelId, vendor_id: vendor.id, status: delivered ? 6 : 4, tracking_number: 'CDR-TRK-00' + order.id,
        shipped_at: stamp, delivered_at: moment(delivered), voided_at: null,
        has_handoff_evidence: true, has_test_evidence: false, last_evidence_id: 500 + order.id
      }] : [],
      allocations: handed
        ? order.items.map((item) => ({ shipment_id: parcelId, order_item_id: item.id, quantity: item.quantity }))
        : []
    };
    const units = snapshot.items.reduce((sum, item) => sum + item.required_quantity, 0);
    const event = (step, action, en, ar) => ({
      id: order.id * 10 + step, action, actor_type: 3, result_revision: step + 1, message: t(en, ar),
      snapshot: { allocations: snapshot.allocations }, occurred_at: stamp
    });
    return {
      ...snapshot,
      order_number: order.order_number,
      status: handed ? 2 : 1,
      revision: handed ? 3 : 1,
      sealed_revision: handed ? 3 : null,
      sealed_at: moment(handed),
      content_fingerprint: createHash('sha256').update(JSON.stringify(snapshot)).digest('hex'),
      physical_progress: {
        packing_complete: handed, all_dispatched: handed, all_delivered: delivered, is_test: false,
        required_quantity: units, dispatched_quantity: handed ? units : 0, delivered_quantity: delivered ? units : 0,
        dispatched_at: moment(handed), delivered_at: moment(delivered),
        blockers: handed ? [] : ['packing_not_sealed'],
        parcels: snapshot.parcels.map((parcel) => ({
          shipment_id: parcel.id, quantity: units, dispatched: true, delivered,
          dispatched_at: stamp, delivered_at: moment(delivered)
        })),
        automatic_updates_enabled: true,
        projection: delivered
          ? { state: 3, attempts: 1, blockers: [], available_at: null, pending_changes: false }
          : null
      },
      retry_receipts: [],
      readiness_errors: handed ? [] : [t(
        'Allocate every purchased unit remaining after settled quantity refunds exactly once, and use or void every parcel before confirming complete packing.',
        'وزّع كل وحدة متبقية بعد استرداد مبالغ الكميات السابقة مرة واحدة فقط. قبل تأكيد اكتمال التجهيز، استخدم كل طرد أو ألغِه.'
      )],
      readiness_error_codes: handed ? [] : ['incomplete'],
      complete: handed,
      order_ready: open,
      order_blocked_code: open ? null : 'order_state',
      order_blocked_reason: open ? null : t(
        'This order cannot be packed in its current state. Resolve any inventory settlement review first. Packing does not advance pending, cancelled, refunded or completed orders.',
        'لا يمكن تجهيز الطلب في حالته الحالية. راجع أي تسوية مخزون معلّقة أولًا. تجهيز الطلب لا يغيّر حالة الطلبات قيد الانتظار أو الملغاة أو المستردة أو المكتملة.'
      ),
      // The walkthrough is read-only, so no packing action is offered.
      can_retry_fulfillment: false,
      can_confirm_physical: false,
      can_save: false,
      can_seal: false,
      can_reopen: false,
      can_void: false,
      can_create_parcel: false,
      events: handed ? [
        event(1, 1, 'Packed the order in one parcel.', 'تمت تعبئة الطلب في طرد واحد.'),
        event(2, 2, 'Checked the contents and sealed the parcel.', 'تم فحص المحتويات وإغلاق الطرد.')
      ] : [],
      history_before_id: null
    };
  }
  return {
    billing,
    packing,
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
