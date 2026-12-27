const fs = require('node:fs'),
  path = require('node:path');
const { createHash } = require('node:crypto');
const { model, dec } = require('./fixtures/model.cjs');
const { targets, serveBundle } = require('./bundles.cjs');
const readonlyError = {
  en: 'This action is outside the sample walkthrough.',
  ar: 'هذا الإجراء غير متاح ضمن الجولة التجريبية.'
};
const currency = {
  id: 1,
  code: 'EGP',
  name: 'EGP',
  symbol: 'EGP',
  is_default: true,
  decimal_places: 2
};
const studioGroupPrice = { amount: '3000.00', minimumQuantity: 6 };
const sampleCardId = 'a0000000-0000-4000-8000-000000000011';
const samplePurchaseId = 'a0000000-0000-4000-8000-000000000012';
const sampleGiftOfferId = 'a0000000-0000-4000-8000-000000000013';
function pageOf(rows, p, n) {
  const per = Math.max(1, Math.min(Number(n) || 15, 200)),
    page = Math.max(1, Number(p) || 1),
    total = rows.length,
    items = rows.slice((page - 1) * per, page * per);
  const meta = {
    current_page: page,
    per_page: per,
    total,
    last_page: Math.max(1, Math.ceil(total / per)),
    from: items.length ? (page - 1) * per + 1 : null,
    to: items.length ? (page - 1) * per + items.length : null
  };
  return { items, data: items, pagination: meta, meta };
}
function blankShape(schema, label = '') {
  if (Array.isArray(schema)) return [];
  if (schema && typeof schema === 'object')
    return Object.fromEntries(Object.entries(schema).map(([k, v]) => [k, blankShape(v, k)]));
  if (schema === '@number') return /current_page|last_page/.test(label) ? 1 : 0;
  if (schema === '@boolean') return false;
  if (schema === '@string')
    return /amount|total|revenue|balance|cost|price|commission/.test(label)
      ? '0.00'
      : /_at$/.test(label)
        ? '2026-11-18T10:00:00Z'
        : '';
  return null;
}
function limits(query, rows) {
  const q = (
    query.get('search') ||
    query.get('keyword') ||
    query.get('q') ||
    query.get('filter[search]') ||
    ''
  )
    .trim()
    .toLowerCase();
  const searchFields = [
    'name',
    'label',
    'code',
    'sku',
    'slug',
    'order_number',
    'settlement_number',
    'payout_number',
    'invoice_number',
    'return_number',
    'product_name',
    'variant_sku',
    'vendor_name',
    'reason',
    'location_name'
  ];
  const filters = {
    status: 'status',
    'filter[status]': 'status',
    type: 'type',
    attributeId: 'attribute_id',
    attributeGroupId: 'attribute_group_id',
    isFilterable: 'is_filterable',
    isRequired: 'is_required',
    isActive: 'is_active',
    countryId: 'country_id',
    variantId: 'variant_id',
    locationId: 'location_id',
    userGroupId: 'user_group_id',
    currencyId: 'currency_id',
    parentId: 'parent_id'
  };
  const scalar = (value) => (typeof value === 'boolean' ? Number(value) : (value?.value ?? value));
  const result = rows.filter((row) => {
    if (
      q &&
      !searchFields.some((field) =>
        String(row[field] ?? '')
          .toLowerCase()
          .includes(q)
      )
    )
      return false;
    return Object.entries(filters).every(([param, field]) => {
      const expected = query.get(param);
      if (expected === null || expected === '' || !Object.hasOwn(row, field)) return true;
      const actual = scalar(row[field]);
      return (
        String(actual) === expected ||
        (typeof row[field] === 'boolean' && String(row[field]) === expected)
      );
    });
  });
  const sort = query.get('sortBy') || query.get('sort_by');
  if (sort && result.length && Object.hasOwn(result[0], sort)) {
    const direction =
      (query.get('sortDirection') || query.get('sort_direction')) === 'desc' ? -1 : 1;
    result.sort(
      (a, b) =>
        direction *
        String(scalar(a[sort]) ?? '').localeCompare(String(scalar(b[sort]) ?? ''), undefined, {
          numeric: true
        })
    );
  }
  return pageOf(
    result,
    query.get('page'),
    query.get('per_page') || query.get('perPage') || query.get('limit')
  );
}
function tenantCatalog(m) {
  const { t, stamp } = m;
  const dated = { tenant_id: 1, created_at: stamp, updated_at: stamp };
  const named = (en, ar) => ({
    name: t(en, ar),
    translations: { en: { name: en }, ar: { name: ar } }
  });
  const groups = [
    { ...dated, id: 1, ...named('Heating', 'التدفئة'), sort_order: 1, attributes_count: 1 },
    { ...dated, id: 2, ...named('Furniture', 'الأثاث'), sort_order: 2, attributes_count: 2 }
  ];
  function attribute(id, group, en, ar, type, filterable, required, options) {
    const typeLabels = { 1: t('Select', 'قائمة اختيار'), 3: t('Color', 'لون') };
    const values = options.map(([en, ar, color], i) => ({
      ...dated,
      id: id * 10 + i + 1,
      attribute_id: id,
      label: t(en, ar),
      value: t(en, ar),
      color_hex: color ?? null,
      sort_order: i + 1,
      translations: { en: { label: en, value: en }, ar: { label: ar, value: ar } }
    }));
    return {
      ...dated,
      id,
      ...named(en, ar),
      attribute_group_id: group.id,
      attribute_group: { id: group.id, name: group.name },
      type,
      type_label: typeLabels[type],
      is_filterable: filterable,
      is_required: required,
      sort_order: id,
      values
    };
  }
  const attributes = [
    attribute(1, groups[0], 'Control type', 'نوع التحكم', 1, true, true, [
      ['Standard', 'قياسي'],
      ['Remote', 'عن بُعد']
    ]),
    attribute(2, groups[1], 'Finish', 'التشطيب', 1, true, true, [
      ['Gray', 'رمادي'],
      ['Natural', 'طبيعي']
    ]),
    attribute(3, groups[1], 'Pieces', 'عدد القطع', 1, false, false, [
      ['Four pieces', 'أربع قطع'],
      ['Single piece', 'قطعة واحدة']
    ])
  ];
  const root = {
    ...m.categories[0],
    ...dated,
    ...named('Home Appliances', 'أجهزة كهربائية'),
    sort_order: 1,
    parent: null,
    image_url: null,
    icon_url: null,
    description: null
  };
  const child = {
    ...dated,
    id: 9,
    ...named('Room Heaters', 'الدفايات'),
    slug: 'room-heaters',
    sort_order: 1,
    parent_id: root.id,
    parent: { id: root.id, name: root.name },
    products_count: 0,
    is_active: 1,
    children: [],
    image_url: null,
    icon_url: null,
    description: null
  };
  const group = {
    ...dated,
    id: 5,
    ...named('Studio wholesale', 'عملاء الجملة'),
    description: t('Trade customers', 'عملاء التجارة'),
    is_default: false,
    member_count: 0
  };
  const product = m.products[0],
    variant = product.variants[0];
  const variantRef = {
    variant_id: variant.id,
    product_id: product.id,
    product_name: product.name,
    variant_sku: variant.sku
  };
  const price = {
    ...dated,
    id: 1,
    variant_id: variant.id,
    vendor_id: m.vendor.id,
    type: 2,
    type_label: t('Wholesale', 'جملة'),
    price: studioGroupPrice.amount,
    min_quantity: studioGroupPrice.minimumQuantity,
    start_at: null,
    end_at: null,
    is_active: true,
    variant: { id: variant.id, sku: variant.sku, product_id: product.id }
  };
  const priceItems = [
    {
      id: 1,
      price_list_id: 1,
      ...variantRef,
      variant_name: variant.name,
      price: price.price,
      min_quantity: price.min_quantity
    }
  ];
  const priceList = {
    ...dated,
    id: 1,
    user_group_id: group.id,
    user_group_name: group.name,
    name: t('Studio trade prices', 'أسعار الجملة للمتجر'),
    currency_id: 1,
    currency_code: 'EGP',
    audience_type: 2,
    priority: 0,
    priority_selection_enabled: true,
    effective_state: 'live',
    revision: 1,
    is_active: true,
    valid_from: null,
    valid_to: null,
    items: priceItems,
    items_count: priceItems.length
  };
  const country = {
    id: 1,
    ...named('Egypt', 'مصر'),
    iso2: 'EG',
    iso3: 'EGY',
    code: 'EG',
    is_active: 1
  };
  const tax = {
    ...dated,
    id: 1,
    code: 'DEMO-5',
    ...named('Sample standard rate', 'المعدل التجريبي'),
    rate: '5.00',
    country_id: country.id,
    country_name: country.name,
    is_active: 1
  };
  const location = {
    ...dated,
    id: 1,
    code: 'CDR-STUDIO',
    ...named('Studio stockroom', 'مخزن المتجر'),
    type: { value: 1, label: t('Warehouse', 'مستودع') },
    is_active: true,
    tenant_branch_id: null,
    branch_name: null
  };
  const log = {
    ...dated,
    location_id: location.id,
    location_name: location.name,
    reason: t('Stock count', 'جرد المخزون')
  };
  const stock = m.balances[0].on_hand;
  const adjustment = {
    ...log,
    id: 1,
    notes: null,
    status: { value: 2, label: t('Applied', 'مُطبّق') },
    items: [
      {
        id: 1,
        ...variantRef,
        quantity_before: stock - 2,
        quantity_change: 2,
        quantity_after: stock
      }
    ]
  };
  const movement = {
    ...log,
    id: 1,
    ...variantRef,
    type: { value: 8, label: t('Adjustment in', 'زيادة بتسوية') },
    quantity: 2,
    reference_type: 'inventory_adjustment',
    reference_id: adjustment.id
  };
  const lists = new Map([
    ['product/attribute-groups', groups],
    ['product/attributes', attributes],
    ['product/attribute-values', attributes.flatMap((a) => a.values)],
    ['category/categories', [root, child]],
    ['product-prices', [price]],
    ['price-lists', [priceList]],
    ['price-lists/1/items', priceItems],
    ['user-groups', [group]],
    ['user-groups/5/members', []],
    ['taxes', [tax]],
    ['area/countries', [country]],
    ['inventory/locations', [location]],
    ['inventory/adjustments', [adjustment]],
    ['inventory/movements', [movement]],
    ...['shipments', 'shipping-providers', 'banners', 'cms/pages', 'cms/navigation-menus'].map((name) => [name, []])
  ]);
  return { lists, categoryTree: [{ ...root, children: [child] }] };
}
function widget(name, data, period, m) {
  return { key: name, period, available: true, data, generated_at: m.stamp, cache_ttl_seconds: 0 };
}
function metrics(m, period) {
  const fraction = period === 'today' ? 1 : period === '7d' ? 2 : 3;
  const relevant = m.orders.slice(0, fraction),
    revenue = dec(relevant.reduce((s, x) => s + Number(x.grand_total), 0));
  return {
    metrics: {
      revenue,
      orders: relevant.length,
      open_orders: 2,
      low_stock: 0,
      products: 3,
      open_support_tickets: 0,
      paid_orders: relevant.length,
      aov: dec(Number(revenue) / relevant.length),
      new_customers: 1,
      customers: 1,
      failed_payments: 0,
      pending_returns: 1
    },
    revenue_series: relevant.map((o, i) => ({
      bucket: '2026-11-' + (16 + i),
      revenue: o.grand_total,
      orders: 1
    })),
    order_status: relevant.map((o) => ({ status: o.status, count: 1, amount: o.grand_total })),
    top_products: relevant.map((o) => ({
      product_id: o.items[0].product_id,
      name: o.items[0].product_name,
      sku: o.items[0].sku,
      quantity: 1,
      revenue: o.grand_total
    })),
    recent_orders: m.orders.map((o) => ({ ...o, customer: m.customer.name })),
    low_stock_items: []
  };
}
function shopperPrice(m, variant, quantity, signedIn) {
  const groupVariantId = m.products[0].variants[0].id;
  const base = signedIn && variant.id === groupVariantId && quantity >= studioGroupPrice.minimumQuantity
    ? studioGroupPrice.amount
    : variant.price;
  const offer = variant.flash_sale;
  const flashApplied = !!offer && Number(offer.sale_price) < Number(base)
    && quantity <= (offer.remaining_stock ?? Infinity);
  return { base, payable: flashApplied ? offer.sale_price : base, flashApplied };
}

function displayQuote(m, variant, quantity, signedIn, evaluatedAt) {
  const price = shopperPrice(m, variant, quantity, signedIn);
  return {
    variant_id: variant.id,
    quantity,
    payable_unit_amount: price.payable,
    payable_currency: currency.code,
    display_unit_amount: null,
    display_currency: null,
    evaluated_at: evaluatedAt,
    flash_applied: price.flashApplied,
    flash_ends_at: price.flashApplied ? variant.flash_sale.ends_at : null
  };
}

function cartFor(m, quantities, signedIn) {
  const items = m.products.flatMap((product) =>
    product.variants.filter((variant) => quantities.get(variant.id) > 0).map((variant) => {
      const quantity = quantities.get(variant.id);
      const offer = variant.flash_sale;
      const { base, payable, flashApplied } = shopperPrice(m, variant, quantity, signedIn);
      return {
        id: variant.id,
        variant,
        product,
        sku: variant.sku,
        image: variant.image_url,
        quantity,
        unit_price: base,
        unit_discount: dec(Number(base) - Number(payable)),
        line_total: dec(quantity * Number(payable)),
        is_available: true,
        issues: [],
        flash_sale: offer ? {
          campaign_id: offer.id,
          enrollment_id: variant.id,
          sale_price: offer.sale_price,
          remaining_quantity: offer.remaining_stock,
          per_buyer_limit: offer.per_buyer_limit,
          starts_at: offer.starts_at,
          ends_at: offer.ends_at,
          applied: flashApplied,
          reason: flashApplied ? null : 'quantity_exceeds_remaining'
        } : null
      };
    })
  );
  const sum = dec(items.reduce((n, i) => n + Number(i.line_total), 0));
  const subtotal = items.reduce((total, item) => total + item.quantity * Number(item.unit_price), 0);
  return {
    id: 1,
    items,
    items_count: items.reduce((n, i) => n + i.quantity, 0),
    subtotal: dec(subtotal),
    discount_total: dec(subtotal - Number(sum)),
    tax_total: '0.00',
    shipping_total: '0.00',
    grand_total: sum,
    currency_id: 1,
    currency: 'EGP',
    gift_card_applications: [],
    gift_card_total: '0.00',
    external_payment_due: sum,
    loyalty_redemption: null
  };
}
function sampleWallet(m) {
  return {
    public_id: 'a0000000-0000-4000-8000-000000000001',
    label: m.t('Store credit', 'رصيد المتجر'),
    currency: { id: 1, code: 'EGP' },
    posted_balance: '50.00',
    held_balance: '0.00',
    available_balance: '50.00',
    status: { value: 1, name: 'ACTIVE', label: m.t('Active', 'نشطة') }
  };
}

function sampleGiftCard(m) {
  const { giftCard } = require('./fixtures/activity.json');
  return {
    public_id: sampleCardId, masked_code: giftCard.masked_code, initial_balance: giftCard.initial_balance,
    current_balance: giftCard.current_balance, currency_id: 1, currency: 'EGP', status: 'active',
    transactions: [
      { type: 'redemption_debit', type_id: 3, amount: giftCard.redemption, balance_after: giftCard.current_balance, effective_at: m.stamp },
      { type: 'activation_credit', type_id: 1, amount: giftCard.initial_balance, balance_after: giftCard.initial_balance, effective_at: m.stamp }
    ]
  };
}

function sampleGiftPurchase(m) {
  return {
    public_id: samplePurchaseId, status: 'active', invoice_id: m.invoices[0].id,
    order_id: m.orders[0].id, amount: '100.00', currency_id: 1, currency_code: 'EGP',
    deliver_at: null, payment: null
  };
}

function shopperReads(m) {
  const { t, stamp, products, vendor } = m,
    p = products[0],
    photo = p.image_url;
  const pickup = t('Cedar Studio collection desk', 'نقطة الاستلام في متجر سِدر'),
    city = t('Cairo', 'القاهرة'),
    country = t('Egypt', 'مصر');
  const addresses = [{ id: 1, type: 'office', address_line_1: pickup, city, country }];
  const tier = {
      id: 1,
      name: t('Studio member', 'عضو المتجر'),
      threshold_points: 0,
      multiplier: '1.00'
    },
    next = {
      id: 2,
      name: t('Studio regular', 'عميل دائم'),
      threshold_points: 250,
      multiplier: '1.25'
    };
  const wallet = sampleWallet(m);
  const shipment41 = {
    id: 141, order_id: 41, order_number: 'CJ-DEMO-0041', carrier: 'Sample carrier',
    tracking_number: 'CJ-TRACK-0041', status: 'shipped', status_label: t('Shipped', 'شُحن'),
    is_voided: false, shipped_at: stamp, delivered_at: null,
    estimated_delivery_at: '2026-11-22T18:00:00Z',
    origin_label: m.store.name, destination_label: t('Cairo', 'القاهرة'),
    events: [{ status: 'shipped', description: t('Parcel handed to carrier', 'سُلّم الطرد إلى الناقل'), occurred_at: stamp, is_test: true }]
  };
  const faq = t('Where can I collect my order?', 'أين أستلم طلبي؟');
  const sale = {
    id: 1,
    name: t('Room heater offer', 'عرض دفاية الغرفة'),
    slug: 'room-heater-offer',
    phase: 'active',
    currency: 'EGP',
    server_time: new Date().toISOString(),
    starts_at: '2026-01-01T00:00:00Z',
    ends_at: new Date(Date.now() + 3 * 86400000).toISOString()
  };
  const featuredVariant = {
    ...p.variants[0],
    id: 999,
    sku: p.sku + '-REMOTE',
    name: t('Remote control edition', 'إصدار التحكم عن بُعد'),
    attribute_values: [{ label: t('Control', 'التحكم'), value: t('Remote', 'عن بُعد') }],
    is_default: false
  };
  p.variants[0].attribute_values = [{ label: t('Control', 'التحكم'), value: t('Standard', 'قياسي') }];
  p.variants.push(featuredVariant);
  const regularPrice = featuredVariant.price;
  featuredVariant.flash_sale = {
    ...sale,
    regular_price: regularPrice,
    sale_price: '2844.00',
    stock_limit: 10,
    remaining_stock: 6,
    availability: 'available',
    per_buyer_limit: null
  };
  sale.products = [{
    variant_id: featuredVariant.id,
    product_id: p.id,
    product_slug: p.slug,
    product_name: p.name,
    image_url: p.image_url,
    regular_price: regularPrice,
    sale_price: '2844.00',
    currency: sale.currency,
    stock_limit: 10,
    sold_count: 4,
    remaining_stock: 6,
    availability: 'available',
    available_to_sell: true,
    per_buyer_limit: null
  }];
  sale.products_pagination = pageOf(sale.products, 1, 24).pagination;
  const upcoming = {
    ...sale,
    id: 2,
    slug: 'weekend-edit',
    name: t('Weekend edit', 'مختارات عطلة نهاية الأسبوع'),
    phase: 'scheduled',
    starts_at: sale.ends_at,
    ends_at: new Date(Date.now() + 4 * 86400000).toISOString(),
    products: []
  };
  const direct = new Map([
    [
      'configs/web',
      {
        auth_user_phone_login_enabled: { value: 1 },
        auth_user_dual_login_enabled: { value: 1 },
        auth_user_sms_otp_enabled: { value: 0 },
        auth_user_otp_resend_cooldown_seconds: { value: 60 }
      }
    ],
    [
      'vendors/slug/' + vendor.slug,
      {
        ...vendor,
        description: t(
          'Home appliances and furniture for everyday living.',
          'أجهزة كهربائية وأثاث منزلي للاستخدام اليومي.'
        ),
        products_count: products.length,
        approved_since: '2025-09-01',
        addresses
      }
    ],
    ['vendor-addresses', addresses],
    ['flash-sales/active', pageOf([sale], 1, 10)],
    ['flash-sales/upcoming', pageOf([upcoming], 1, 10)],
    ['flash-sales/' + sale.slug, sale],
    ['flash-sales/' + sale.id, sale],
    ['flash-sales/' + upcoming.slug, upcoming],
    ['flash-sales/' + upcoming.id, upcoming],
    ['flash-sales/' + upcoming.id + '/reminder', { subscribed: false }],
    [`wallet/accounts/${wallet.public_id}`, {account: wallet}],
    ['wallet/cashback', {items: [], current_page: 1, last_page: 1}],
    ['shipments/orders/42', []],
    ['shipments/orders/41', [shipment41]],
    ['shipments/141/tracking', { shipment: shipment41, events: shipment41.events,
      estimated_delivery_at: shipment41.estimated_delivery_at }],
    ['shipments/orders/41/progress', {
      packing_complete: true, all_dispatched: true, all_delivered: false, is_test: true,
      required_quantity: 1, dispatched_quantity: 1, delivered_quantity: 0,
      dispatched_at: stamp, delivered_at: null, parcels: [{
        shipment_id: 141, quantity: 1, dispatched: true, delivered: false,
        dispatched_at: stamp, delivered_at: null
      }]
    }],
    ['shipments/orders/42/progress', {
      packing_complete: false, all_dispatched: false, all_delivered: false, is_test: true,
      required_quantity: 1, dispatched_quantity: 0, delivered_quantity: 0,
      dispatched_at: null, delivered_at: null, parcels: []
    }],
    ['storefront/stock-watches/118', { watching: false }],
    ['loyalty/expiring-points', []],
    [
      'loyalty/account',
      {
        points_balance: 50,
        reserved_points: 0,
        available_points: 50,
        lifetime_points_earned: 50,
        qualifying_points: 50,
        tier,
        next_tier: next,
        tiers: [tier, next],
        member_since: '2026-01-06',
        program: { name: t('Studio rewards', 'مكافآت المتجر') }
      }
    ],
    [
      'wishlist',
      {
        items: [
          {
            variant: p.variants[0],
            product: p,
            image: photo,
            price: p.price,
            is_available: true,
            added_at: stamp
          }
        ]
      }
    ]
  ]);
  const lists = new Map([
    ['wallet/accounts', [wallet]],
    [
      `wallet/accounts/${wallet.public_id}/ledger`,
      [
        {
          id: 1,
          public_id: 'a0000000-0000-4000-8000-000000000002',
          entry_type: {value: 3, name: 'GOODWILL_CREDIT', label: t('Goodwill credit', 'رصيد تعويضي')},
          direction: 'credit',
          balance_after: '50.00',
          effective_at: stamp,
          amount: '50.00',
          description: t('Welcome credit', 'رصيد الترحيب'),
          created_at: stamp
        }
      ]
    ],
    [
      'loyalty/transactions',
      [
        {
          id: 1,
          type: 'earn',
          points: 50,
          description: t('Order reward', 'مكافأة طلب'),
          reference: m.orders[2].order_number,
          created_at: stamp
        }
      ]
    ],
    ['gift-cards', [sampleGiftCard(m)]],
    ['gift-card-purchases', [sampleGiftPurchase(m)]],
    [
      'payments',
      m.orders.map((o) => ({
        id: o.id,
        order_id: o.id,
        order_number: o.order_number,
        invoice_id: o.invoice_id,
        invoice_number: o.invoice_number,
        reference: 'PM-' + o.id,
        provider: 'cod',
        provider_label: t('Pay on delivery', 'الدفع عند الاستلام'),
        status: 'paid',
        status_label: t('Paid', 'مدفوع'),
        amount: o.grand_total,
        currency: 'EGP',
        created_at: stamp
      }))
    ],
    [
      'support-tickets',
      [
        {
          id: 12,
          subject: t('Pickup time', 'موعد الاستلام'),
          description: t('When can I pick up my parcel?', 'متى يمكنني استلام طلبي؟'),
          priority: 2,
          priority_label: t('Normal', 'عادية'),
          status: 5,
          status_label: t('Waiting on customer', 'بانتظار العميل'),
          order_id: m.orders[0].id,
          version: 2,
          created_at: stamp,
          first_responded_at: stamp,
          messages: [
            {
              id: 1,
              body: t('When can I pick up my parcel?', 'متى يمكنني استلام طلبي؟'),
              author: { id: m.customer.id, type: 'user' },
              visibility: 1,
              created_at: stamp,
              attachments: []
            },
            {
              id: 2,
              body: t('Your parcel is ready. Which day would you like to collect it?', 'طلبك جاهز. في أي يوم ترغب في استلامه؟'),
              author: { id: 1, type: 'tenant_admin', name: m.store.name },
              visibility: 1,
              created_at: stamp,
              attachments: []
            }
          ],
          attachments: []
        }
      ]
    ],
    [
      'tenant-branches',
      [
        {
          id: 1,
          name: m.store.name,
          address: pickup,
          opening_hours: t('Sunday to Thursday, 10–18', 'الأحد إلى الخميس، من ١٠ إلى ١٨'),
          is_pickup_point: true
        }
      ]
    ],
    [
      'faq-categories',
      [{ id: 1, name: t('Pickup and delivery', 'الاستلام والتوصيل'), faqs_count: 1 }]
    ],
    ['faqs', [{ id: 1, faq_category_id: 1, question: faq, answer: pickup }]]
  ]);
  return { direct, lists, faqVotes: new Map() };
}
function shopperCms(resource, query, locale, model) {
  const t = (en, ar) => locale === 'ar' ? ar : en;
  const paths = { en: '/page/about-the-studio', ar: '/page/an-almatjar?lang=ar' };
  const content = t(
    '<p>Cedar Studio brings home appliances and furniture together for everyday living.</p><p>Meet the sellers, browse the catalog, and choose delivery or studio pickup at checkout.</p>',
    '<p>يجمع متجر سِدر بين الأجهزة الكهربائية والأثاث المنزلي للاستخدام اليومي.</p><p>تعرّف على البائعين وتصفّح المنتجات، ثم اختر التوصيل أو الاستلام من المتجر عند إتمام الطلب.</p>'
  );
  const block = {
    id: 1,
    key: 'journal_studio_notes',
    type: 3,
    format: 'markdown',
    title: t('Choosing a room heater', 'كيف تختار دفاية لغرفتك'),
    body: t('Match the **wattage** to the room.', 'اختر **القدرة** المناسبة لمساحة الغرفة.'),
    rendered_html: t('<p>Match the <strong>wattage</strong> to the room.</p>', '<p>اختر <strong>القدرة</strong> المناسبة لمساحة الغرفة.</p>'),
    image_url: model.products[0].image_url,
    image_alt: t('Electric room heater', 'دفاية كهربائية')
  };
  const page = {
    id: 1,
    slug: 'about-the-studio',
    title: t('About Cedar Studio', 'عن متجر سِدر'),
    content,
    rendered_html: content,
    content_locale: locale,
    canonical_path: paths[locale],
    localized_paths: paths,
    seo: {
      title: t('About Cedar Studio', 'عن متجر سِدر'),
      description: t('Meet our makers and discover studio pickup.', 'تعرّف على الصنّاع وخيارات الاستلام من المتجر.'),
      canonical_url: paths[locale],
      noindex: false
    },
    blocks: [block],
    revision: 1,
    updated_at: model.stamp
  };
  if (resource === 'cms/pages') return [page];
  if (resource === 'cms/pages/about-the-studio' || resource === 'cms/pages/an-almatjar') return page;
  if (resource === 'cms/content-blocks') {
    return !query.has('placement') || query.get('placement') === 'journal' ? [block] : [];
  }
  if (resource === 'cms/content-blocks/' + block.key) return block;

  const pageItem = {
    id: 2, parent_id: null, label: t('About the studio', 'عن المتجر'), sort_order: 1,
    target: '_self', is_active: 1, link_type: 1, entity_type: 1, entity_id: page.id,
    url: null, link_target: paths[locale].split('?')[0].split('/').at(-1), href: paths[locale]
  };
  const menuLocations = ['header', 'footer', 'mobile'];
  if (resource === 'cms/navigation-menus') {
    return {
      ...Object.fromEntries(menuLocations.map((location) =>
        [location, shopperCms('cms/navigation-menus/' + location, query, locale, model)])),
      policies: { terms: null, privacy: null }
    };
  }
  const location = resource.split('/').at(-1);
  if (resource.startsWith('cms/navigation-menus/') && menuLocations.includes(location)) {
    const group = {
      id: 1, parent_id: null, label: t('Our studio', 'متجرنا'), sort_order: 0,
      target: '_self', is_active: 1, link_type: 4, entity_type: null, entity_id: null,
      url: null, link_target: null, href: null
    };
    const header = location === 'header';
    const child = { ...pageItem, parent_id: header ? group.id : null };
    return {
      location,
      items: header ? [group, child] : [child],
      tree: header ? [{ ...group, children: [{ ...child, children: [] }] }] : [{ ...child, children: [] }]
    };
  }
  return null;
}

function answerNotification(role, lang, request, resource, query, state, m, ok, absent, unsupported) {
  const method = request.method();
  const arabic = (request.headers?.()['accept-language'] ?? lang) === 'ar';
  const t = (en, ar) => arabic ? ar : en;
  const inboxPath = role === 'user' ? '/account/orders' : '/orders';
  const definitions = [
    [1, 'order_shipped', 'orders', t('Your order is on its way', 'طلبك في الطريق'), inboxPath],
    [2, 'system_announcement', 'system', t('Welcome to Cedar Studio', 'مرحبًا بك في متجر سِدر'), null]
  ];
  const test = state.testCopy?.[arabic ? 'ar' : 'en'];
  if (test) definitions.unshift([3, 'system_announcement', 'system', test.title, null]);
  const items = definitions.filter(([id]) => !state.dismissed.has(id))
    .map(([id, type, category, title, actionUrl]) => ({
      id, type, category, title,
      message: id === 1 ? m.orders[1].order_number : id === 3 ? test.message : '',
      channel: 'database',
      status: 'sent',
      is_read: state.read.has(id),
      read_at: state.read.get(id) ?? null,
      created_at: m.stamp,
      sent_at: m.stamp,
      action_url: actionUrl,
      data: {}
    }));
  const unreadCount = () => items.filter(({ id }) => !state.read.has(id)).length;
  const read = (id) => {
    if (!state.read.has(id)) state.read.set(id, new Date().toISOString());
  };
  const counter = () => ({ unread_count: unreadCount() });
  const topicKey = 'orders';
  const topic = { id: 1, key: topicKey, name: t('Order updates', 'تحديثات الطلبات'), channels: ['database'] };

  if (method === 'GET') {
    if (resource === 'notifications') {
      const readFilter = query.has('read') ? ['1', 'true'].includes(query.get('read')) : undefined;
      const category = query.get('category');
      const filtered = items.filter((item) => (readFilter === undefined || item.is_read === readFilter) &&
        (!category || item.category === category));
      const page = limits(query, filtered);
      return ok({ items: page.items, pagination: page.pagination, ...counter() });
    }
    if (resource === 'notifications/unread-count') return ok(counter());
    if (resource === 'notifications/topics') return ok({ items: [topic] });
    if (resource === 'notifications/subscriptions') {
      const channels = state.channels;
      return ok({ items: channels ? [{ topic_key: topicKey, channels }] : [] });
    }
    const itemId = /^notifications\/(\d+)$/.exec(resource);
    const item = itemId && items.find(({ id }) => id === Number(itemId[1]));
    return item ? ok(item) : absent();
  }

  if (method !== 'POST') return unsupported();
  if (resource === 'notifications/mark-all-as-read') {
    const count = unreadCount();
    items.forEach(({ id }) => read(id));
    return ok({ count, ...counter() });
  }
  if (resource === 'notifications/topics/subscribe' || resource === 'notifications/topics/unsubscribe') {
    const body = request.postDataJSON() ?? {};
    if (body.topic_key !== topicKey) return absent();
    const subscribing = resource.endsWith('/subscribe');
    state.channels = subscribing ? (body.channels ?? topic.channels) : null;
    return ok({ topic_key: topicKey, channels: state.channels ?? [] });
  }
  const action = /^notifications\/(\d+)\/(mark-as-read|dismiss)$/.exec(resource);
  const item = action && items.find(({ id }) => id === Number(action[1]));
  if (!item) return absent();
  if (action[2] === 'dismiss') {
    state.dismissed.add(item.id);
    return ok({ unread_count: items.filter(({ id }) => id !== item.id && !state.read.has(id)).length });
  }
  read(item.id);
  return ok({ ...item, is_read: true, read_at: state.read.get(item.id), ...counter() });
}

function answerCampaign(role, request, resource, query, demo, m, ok, absent, unsupported) {
  const immediate = resource === 'notifications/send-notification';
  const route = immediate ? '' : resource.slice('notification-campaigns'.length);
  const method = request.method();
  const body = method === 'GET' ? {} : request.postDataJSON() ?? {};
  if (route === '/segments' && role === 'tenant') {
    if (method === 'GET') return ok({ items: demo.segments });
    if (method === 'POST' && body.name && body.criteria) {
      const segment = { id: demo.segments.length + 1, name: body.name, criteria: body.criteria };
      demo.segments.push(segment);
      return ok(segment);
    }
    return unsupported();
  }
  if (route === '') {
    if (method === 'GET') return ok(limits(query, [...demo.campaigns].reverse()));
    if (method !== 'POST') return unsupported();
  }
  const match = /^\/(\d+)(?:\/(send|schedule|cancel))?$/.exec(route);
  const existing = match && demo.campaigns.find(({ id }) => id === Number(match[1]));
  if (match && !existing) return absent();
  if (existing && method === 'GET' && !match[2]) return ok({ ...existing, delivery_counts: {} });
  if (existing && method === 'POST' && match[2]) {
    const action = match[2];
    if (action === 'cancel') {
      if (!['draft', 'scheduled', 'processing'].includes(existing.status)) return unsupported();
      existing.status = 'cancelled';
    } else {
      if (!['draft', 'scheduled'].includes(existing.status)) return unsupported();
      existing.status = 'scheduled';
      existing.scheduled_at = action === 'schedule' ? body.scheduled_at : m.stamp;
    }
    return ok(existing);
  }

  const tenant = role === 'tenant';
  const translations = body.translations ?? (body.title && body.message
    ? { en: { title: body.title, message: body.message } }
    : {});
  if (tenant && (body.purpose !== 'offers' || body.user_type !== 1 || body.channels?.join(',') !== 'email'
    || !translations.en || !translations.ar)) return unsupported();
  if (!tenant && (body.purpose !== 'operational' || body.channels?.join(',') !== 'database'
    || !Object.keys(translations).length || !['all', 'selected'].includes(body.audience_mode))) return unsupported();
  const segment = demo.segments.find(({ id }) => id === body.segment_id);
  if (body.audience_mode === 'segment' && !segment) return absent();
  const draft = {
    purpose: body.purpose,
    user_type: body.user_type,
    channels: body.channels,
    channel_availability: Object.fromEntries(body.channels.map((channel) => [channel, true])),
    schedule_timezone: tenant ? 'Africa/Cairo' : 'UTC',
    type: body.type ?? 'custom',
    audience_mode: body.audience_mode,
    user_ids: body.user_ids ?? [],
    segment: segment?.criteria ?? null,
    translations,
    action_url: body.data?.url ?? null
  };
  if (route === '/preview' && method === 'POST') return ok({ ...draft, estimated_recipients: 1 });
  if (route === '/test' && method === 'POST') {
    demo.inbox.testCopy = draft.translations;
    demo.inbox.read.delete(3);
    demo.inbox.dismissed.delete(3);
    return ok({ queued: true, channel: 'database' });
  }
  if (existing && method === 'PUT' && existing.status === 'draft') {
    Object.assign(existing, draft);
    return ok(existing);
  }
  if (route === '' && method === 'POST') {
    const key = request.headers?.()['idempotency-key'];
    const duplicate = key && demo.requestKeys.get(key);
    if (duplicate) return ok(duplicate);
    const campaign = {
      ...draft, id: demo.campaigns.length + 1, status: immediate ? 'scheduled' : 'draft', recipients_count: 0,
      created_at: m.stamp, scheduled_at: immediate ? m.stamp : null
    };
    demo.campaigns.push(campaign);
    if (key) demo.requestKeys.set(key, campaign);
    return ok(campaign);
  }
  return unsupported();
}

const granted = (keys) => keys.map((key) => ({ key, available: true, reason: 'included' }));
const unlimited = (used) => ({ used, limit: null, remaining: null });
// The store keeps optional shopping measurement off, so the storefront never asks for it.
const measurementPolicy = {
  scope_key: createHash('sha256').update('shopping-scope:v1:1').digest('hex'),
  enabled: false,
  notice_version: 1,
  notice: {
    en: 'Allow optional shopping measurement for this store? The store records product views, shopping steps, and visible banner impressions and clicks to understand how shoppers use the store. This is separate from marketing permission. You can turn it off at any time.',
    ar: 'هل تسمح بقياس اختياري للتسوق في هذا المتجر؟ يسجل المتجر مشاهدات المنتجات وخطوات التسوق ومرات ظهور اللافتات والنقر عليها لفهم كيفية استخدام المتسوقين للمتجر. هذا الإذن منفصل عن التسويق، ويمكنك إيقافه في أي وقت.'
  },
  journey_seconds: 86400
};
// Plan, setup and consent reads for a healthy store on an active plan. Undefined means "not one of these".
function planRead(role, resource, m, query) {
  if (resource === 'storefront/measurement/policy' && role !== 'vendor') return measurementPolicy;
  if (role === 'tenant') {
    if (resource === 'subscription') return m.billing.overview;
    if (resource === 'subscription/plans') return limits(query, m.billing.plans);
    if (resource === 'subscription/invoices') return limits(query, m.billing.invoices);
    const bill = /^subscription\/invoices\/(\d+)$/.exec(resource);
    if (bill) return m.billing.invoices.find(({ id }) => id === Number(bill[1]));
    if (/^orders\/\d+\/address-corrections$/.test(resource))
      return { editable: false, address: null, receipts: [], revision: 1 };
    if (/^orders\/\d+\/quantity-reductions$/.test(resource))
      return { editable: false, revision: 1, lines: [], receipts: [] };
    if (resource === 'feature-access')
      return {
        actions: granted([
          'catalog.create', 'catalog.publish', 'catalog.import', 'catalog.export', 'reviews.respond',
          'questions.answer', 'coupons.create', 'flash-sales.create', 'flash-sales.draft',
          'flash-sales.publish', 'flash-sales.expand', 'webhooks.create', 'staff.activate', 'vendors.approve'
        ].map((key) => 'tenant.' + key)),
        quotas: { products: unlimited(m.products.length), staff: unlimited(1), vendors: unlimited(1) }
      };
    if (resource === 'onboarding')
      return {
        tenant_id: 1,
        steps: Object.fromEntries([
          'business_profile', 'owner_access', 'currency', 'shipping_origin', 'payment_method',
          'published_catalog', 'package'
        ].map((step) => [step, true])),
        ready: true,
        launch_required: false,
        launched_at: m.stamp,
        can_launch: false,
        provider_mode: 'test_or_manual_until_live_access'
      };
    if (resource === 'subscription/automatic-renewal')
      return { available: false, enabled: false, accepted_at: null };
    if (resource === 'subscription/capacity-packs')
      return { offers: [], current: [], pending: null, effective_at: null };
    if (resource === 'subscription/notifications')
      return {
        mode: 1, can_manage: true, email_enabled: true, can_verify: true, email_status: 'verified', delegates: []
      };
    if (resource === 'storefront/settings')
      return {
        guest_checkout_enabled: true,
        announcement_bar_enabled: false,
        announcement_bar_text: null,
        announcement_bar_url: null,
        announcement_bar_pages: [],
        announcement_bar_expires_at: null,
        maintenance_mode: false,
        maintenance_message: null,
        cookie_consent_enabled: true,
        footer_copyright_text: '© ' + m.store.name,
        social_links: null,
        favicon: null,
        logo: null,
        favicon_url: null,
        logo_url: null,
        home_config: null,
        updated_at: m.stamp
      };
  }
  if (role === 'vendor' && (resource === 'reports/products' || resource === 'reports/profit')) {
    const zero = '0.00', paid = m.payouts[0].amount;
    const gross = m.orders.reduce((sum, order) => sum + Number(order.grand_total), 0);
    return {
      report_type: resource.slice(8),
      available: true,
      generated_at: m.stamp,
      data: resource === 'reports/products'
        ? {
          top_products: m.orders.map((order) => ({
            product_id: order.items[0].product_id, name: order.items[0].product_name,
            quantity: order.items[0].quantity, revenue: order.grand_total, refunded: zero
          })).sort((a, b) => b.revenue - a.revenue)
        }
        : {
          currency_rows: [{
            currency_id: currency.id, currency_code: currency.code, gross_sales: dec(gross), refunds: zero,
            net_sales: dec(gross), discounts: zero, tax_collected: zero, shipping_collected: zero,
            order_count: m.orders.length, refund_count: 0, recorded_legacy_order_count: 0,
            unproven_captured_order_count: 0, unproven_refund_count: 0, commission_earned: dec(gross / 10),
            commission_adjustments: zero, net_commission: dec(gross / 10), manual_vendor_adjustments: zero,
            manual_vendor_adjustment_count: 0, unknown_automatic_adjustment_count: 0,
            pending_refund_effect_count: 0, fee_summary_complete: true, closed_statement_movement: paid,
            vendor_paid: paid, vendor_paid_bank_matched: paid, vendor_payout_returns: zero, vendor_net_paid: paid
          }]
        }
    };
  }
  if (role === 'user') {
    if (resource === 'feature-access')
      return {
        tenant_id: 1,
        features: granted(['wishlist.add', 'stock-watch.subscribe', 'reviews.create', 'reviews.vote', 'questions.ask']
          .map((key) => 'customer.' + key))
      };
    if (resource === 'me/social-links/google') return { available: false, linked: false };
    const settled = /^invoices\/(\d+)\/payment-action$/.exec(resource);
    if (settled && m.invoices.some(({ id }) => id === Number(settled[1])))
      return {
        state: 'paid', reason_code: null, provider: 'cod', redirect_url: null, proof_required: false,
        proof_expires_at: null, is_test: false, test_actions_available: false, payment_id: Number(settled[1])
      };
    if (resource === 'marketing-consents')
      return {
        tenant_id: 1,
        notice_version: '2026-11-19',
        preferences: ['offers', 'cart_recovery', 'purchase_feedback'].flatMap((purpose) =>
          ['email', 'sms', ...(purpose === 'purchase_feedback' ? ['in_app'] : [])]
            .map((channel) => ({ purpose, channel, granted: false, updated_at: null })))
      };
    const order = /^orders\/(\d+)\/return-eligibility$/.exec(resource);
    const bought = order && m.orders.find((row) => row.id === Number(order[1]));
    if (bought)
      return {
        eligible: true,
        delivered_at: m.stamp,
        window_days: 14,
        expires_at: new Date(Date.parse(m.stamp) + 14 * 86400000).toISOString(),
        reasons: [],
        lines: bought.items.map((item) => ({
          order_item_id: item.id, eligible: true, reason: null, returnable_quantity: item.quantity
        }))
      };
  }
}

function apiAnswer(role, lang, request, url, schemas, quantities, m, catalog, shopper, inbox, campaigns) {
  const prefix = '/api/' + role + '/v1/';
  const unsupported = () => ({ status: 422, error: readonlyError[lang] });
  if (!url.pathname.startsWith(prefix)) return unsupported();
  const t = m.t,
    method = request.method(),
    query = url.searchParams;
  const resource = decodeURIComponent(url.pathname.slice(prefix.length))
    .replace(/^guest\//, '')
    .replace(/\/$/, '');
  const parts = resource.split('/');
  const end = parts.at(-1);
  const ok = (data) => ({ status: 200, data });
  const absent = () => ({
    status: 404,
    error: t('Sample record not found.', 'لم يُعثر على السجل التجريبي.')
  });
  const signedIn = Boolean(request.headers?.().authorization);
  if (['admin', 'tenant'].includes(role) && (
    resource === 'notification-campaigns' || resource.startsWith('notification-campaigns/')
    || (role === 'admin' && resource === 'notifications/send-notification')
  )) {
    return answerCampaign(role, request, resource, query, campaigns, m, ok, absent, unsupported);
  }
  if (resource === 'notifications' || resource.startsWith('notifications/')) {
    return answerNotification(role, lang, request, resource, query, inbox, m, ok, absent, unsupported);
  }
  // Release-aware capability gates (tenant-feature-access.store / vendor-feature-access.store):
  // the sample workspaces run on an unlimited demo plan, so every gated action is available.
  // The tenant answer, with plan quotas, comes from planRead below.
  if (method === 'GET' && resource === 'feature-access') {
    if (role === 'vendor') {
      return ok({
        tenant_id: 1,
        features: ['vendor.reviews.respond', 'vendor.questions.answer']
          .map((key) => ({ key, available: true, reason: '' })),
      });
    }
  }
  if (role === 'user') {
    const variantById = (id) => m.products.flatMap((product) => product.variants)
      .find((variant) => variant.id === id);
    if (method === 'POST' && resource === 'price-quotes/display') {
      const { variant_ids: ids, quantity = 1 } = request.postDataJSON() || {};
      if (!Array.isArray(ids) || ids.length === 0 || ids.length > 50
        || !Number.isSafeInteger(quantity) || quantity < 1) return unsupported();
      const evaluatedAt = new Date().toISOString();
      const quotes = [...new Set(ids)].map(variantById).filter(Boolean)
        .map((variant) => displayQuote(m, variant, quantity, signedIn, evaluatedAt));
      return ok({ quotes });
    }
    const quoteMatch = /^products\/(\d+)\/price-quote$/.exec(resource);
    if (method === 'GET' && quoteMatch && query.get('mode') === 'display') {
      const variant = variantById(Number(quoteMatch[1]));
      const quantity = Number(query.get('quantity') ?? 1);
      if (!variant) return absent();
      if (!Number.isSafeInteger(quantity) || quantity < 1) return unsupported();
      return ok(displayQuote(m, variant, quantity, signedIn, new Date().toISOString()));
    }
  }
  if (
    role === 'user' &&
    /^(cart\/items(?:\/\d+)?)$/.test(resource) &&
    ['POST', 'PUT', 'DELETE', 'PATCH'].includes(method)
  ) {
    const body = request.postDataJSON() || {},
      id = Number(method === 'POST' ? body.variant_id : end);
    if (!m.products.some((product) => product.variants.some((variant) => variant.id === id))) return absent();
    const count =
      method === 'DELETE'
        ? 0
        : method === 'POST'
          ? (quantities.get(id) || 0) + Number(body.quantity || 1)
          : Number(body.quantity);
    if (!Number.isSafeInteger(count) || count < 0 || count > 30) return unsupported();
    quantities.set(id, count);
    return ok(cartFor(m, quantities, signedIn));
  }
  if (
    role === 'tenant' &&
    method === 'POST' &&
    /^product\/products\/\d+\/(publish|unpublish)$/.test(resource)
  ) {
    const item = m.products.find((x) => x.id === Number(parts.at(-2)));
    if (!item) return absent();
    item.status = end === 'publish' ? 2 : 1;
    item.published_at = end === 'publish' ? m.stamp : null;
    return ok(item);
  }
  if (role === 'vendor' && method === 'PUT' && /^orders\/\d+\/status$/.test(resource)) {
    const order = m.orders.find((o) => o.id === Number(parts[1]));
    if (!order) return absent();
    const state = request.postDataJSON()?.status;
    if (!['confirmed', 'processing', 'shipped', 'delivered'].includes(state)) return unsupported();
    order.status = state;
    return ok(order);
  }
  if (role === 'user' && method === 'POST') {
    if (url.pathname.endsWith('/guest/session'))
      return ok({
        token: 'd'.repeat(64),
        expires_at: new Date(Date.now() + 86400000).toISOString()
      });
    if (resource === 'cart/shipping-estimate') {
      const cart = cartFor(m, quantities, signedIn);
      const revision = createHash('sha256').update(JSON.stringify(cart.items.map((item) => [
        item.variant.id, item.quantity, item.unit_price, item.unit_discount
      ]))).digest('hex');
      return ok([
        {
          id: 1,
          name: t('Studio delivery', 'توصيل المتجر'),
          cost: '0.00',
          eta_min_days: 2,
          eta_max_days: 4,
          quote: {
            revision,
            subtotal: cart.subtotal,
            discount_total: cart.discount_total,
            coupon_discount: '0.00',
            coupon_shipping_discount: '0.00',
            tax_total: cart.tax_total,
            shipping_total: cart.shipping_total,
            grand_total: cart.grand_total
          }
        }
      ]);
    }
    if (/^products\/\d+\/track-view$/.test(resource)) return ok({});
    if (resource === 'cart/wallet/preview')
      return ok({
        eligible: false,
        requested_amount: '0.00',
        maximum_wallet_amount: '0.00',
        wallet_amount: '0.00',
        external_remainder: cartFor(m, quantities, signedIn).grand_total,
        currency_id: 1,
        policy_checksum: 'fixture',
        reason_codes: []
      });
    if (resource === 'cart/loyalty-redemption/preview') {
      const requested = Math.max(
        0,
        Math.floor(Number(request.postDataJSON()?.points_requested) || 0)
      );
      const payable = Number(cartFor(m, quantities, signedIn).grand_total),
        points = Math.min(requested, 50, Math.floor(payable));
      return ok({
        requested_points: requested,
        applicable_points: points,
        applicable_value: dec(points),
        payable_remainder: dec(payable - points),
        policy_checksum: 'fixture'
      });
    }
  }
  if (method !== 'GET' && method !== 'HEAD') return unsupported();
  const plan = planRead(role, resource, m, query);
  if (plan) return ok(plan);
  if (role === 'tenant' && /^subscription\/invoices\/\d+\/receipt$/.test(resource)) {
    const bill = m.billing.invoices.find(({ id }) => id === Number(parts[2]));
    if (!bill) return absent();
    const row = [bill.number, bill.currency_code, bill.subtotal, bill.discount_total, bill.tax_total, bill.total,
      bill.paid_at, bill.payment_reference];
    return {
      status: 200,
      file: {
        contentType: 'text/csv; charset=UTF-8',
        body: 'number,currency,subtotal,discount,tax,total,paid_at,payment_reference\n' + row.join(',') + '\n'
      }
    };
  }
  const packing = role !== 'user' && /^shipping\/orders\/(\d+)\/packing(\/events)?$/.exec(resource);
  if (packing) {
    const order = m.orders.find(({ id }) => id === Number(packing[1]));
    if (!order) return absent();
    return ok(packing[2] ? { items: [], next_before_id: null } : m.packing(order));
  }
  if (role === 'tenant' && resource.startsWith('wallet/')) {
    const wallet = sampleWallet(m);
    const runId = 'a0000000-0000-4000-8000-000000000003';
    const run = { public_id: runId, tenant_id: 1, status: 3, scanned_accounts: 1, mismatched_accounts: 0,
      unowned_sources: 0, finding_count: 0, findings: [], created_at: m.stamp, completed_at: m.stamp };
    if (resource === 'wallet/accounts') return ok(limits(query, [wallet]));
    if (resource === `wallet/accounts/${wallet.public_id}`) return ok({account: wallet});
    if (resource === `wallet/accounts/${wallet.public_id}/ledger`) {
      const rows = shopperReads(m).lists.get(resource);
      return ok(limits(query, rows));
    }
    if (resource === 'wallet/reconciliation-runs') return ok(limits(query, [run]));
    if (resource === `wallet/reconciliation-runs/${runId}`) return ok({run});
    if (['wallet/reconciliation-cases', 'wallet/adjustments'].includes(resource)) return ok(limits(query, []));
    if (resource === 'wallet/cashback-policy' && Number(query.get('currency_id')) === wallet.currency.id) {
      return ok({ currency_id: wallet.currency.id, basis_points: 0 });
    }
    if (resource === 'wallet/liability') {
      const from = query.get('date_from') ?? m.stamp.slice(0, 7) + '-01';
      const to = query.get('date_to') ?? m.stamp.slice(0, 10);
      const day = m.stamp.slice(0, 10);
      const cutoff = to >= day ? m.stamp : to + 'T23:59:59Z';
      const closing = to < day ? '0.00' : wallet.posted_balance;
      const inPeriod = from <= day && to >= day;
      const matching = !query.has('currency_id') || Number(query.get('currency_id')) === wallet.currency.id;
      return ok({ tenant_id: 1, date_from: from, cutoff_at: cutoff, reconciliation_run_public_id: to >= day ? runId : null,
        rows: matching && to >= day ? [{ currency_id: wallet.currency.id, currency_code: wallet.currency.code,
          opening_balance: from > day ? wallet.posted_balance : '0.00', credits: inPeriod ? wallet.posted_balance : '0.00',
          debits: '0.00', closing_balance: closing, posted_liability: closing, held_amount: '0.00',
          available_liability: closing, active_accounts: 1, open_cases: 0, as_of: cutoff }] : [] });
    }
    return absent();
  }
  if (resource === 'auth/get-info') return ok(m.actor);
  if (resource === 'me/get') return ok(m.customer);
  if (resource === 'tenant-workspaces')
    return ok(pageOf([
      {
        tenant_vendor_id: 7,
        status: 2,
        commission_percentage: '10.00',
        approved_at: m.stamp,
        tenant: m.store
      }
    ], query.get('page'), query.get('per_page')));
  if (role === 'user' && resource === 'storefront/purchase-availability')
    return ok({ new_purchases_available: true });
  if (resource === 'me/suspension-state')
    return ok({ status: 'active', reason: null, remediation: null });
  if (resource === 'me') return ok(m.store);
  if (resource === 'vendors/me') return ok(m.vendor);
  if (resource === 'settings/tenant-context')
    return ok({ tenant: m.store, tenant_id: 1, marketplace_enabled: true });
  if (resource.startsWith('dashboard/')) {
    const period = query.get('period') || 'today',
      summary = metrics(m, period),
      k = parts.at(-1);
    if (role === 'tenant')
      return ok(widget(k, k === 'summary' ? summary : summary.metrics, period, m));
    const keyset = Object.keys(schemas[resource]?.data || {}),
      values = {
        sales: summary.metrics.revenue,
        ...summary.metrics,
        product_review: 0,
        vendors: 1,
        tenants: 1
      };
    if (resource === 'dashboard/summary' && keyset.length) {
      const groups = {
        overview: values,
        sales: { sales: values.sales },
        top_products: { items: summary.top_products },
        recent_orders: { items: summary.recent_orders },
        order_status: { items: summary.order_status },
        low_stock_items: { items: [] },
        sales_series: { items: summary.revenue_series }
      };
      return ok(
        Object.fromEntries(
          keyset.map((k) => [k, widget(k, groups[k] || { [k]: values[k] ?? 0 }, period, m)])
        )
      );
    }
    if (k === 'summary') return ok(widget(k, summary, period, m));
    return ok(widget(k, values, period, m));
  }
  if (role === 'user') {
    const history = /^invoices\/(\d+)\/orders\/(\d+)\/change-requests$/.exec(resource);
    if (history) {
      const invoice = m.invoices.find((row) => row.id === Number(history[1]));
      if (!invoice?.orders.some((order) => order.id === Number(history[2]))) return absent();
      return ok({ ...pageOf([], query.get('page'), 15), eligible_items: [] });
    }
    if (method === 'GET' && resource.startsWith('cms/')) {
      const requested = request.headers?.()['accept-language'];
      const locale = requested === 'ar' || requested === 'en' ? requested : lang;
      const cms = shopperCms(resource, query, locale, m);
      return cms === null ? absent() : ok(cms);
    }
    if (shopper.direct.has(resource)) return ok(shopper.direct.get(resource));
    if (method === 'GET' && resource === 'faqs') {
      const category = query.get('category_id');
      const search = query.get('search')?.trim().toLocaleLowerCase() || '';
      const items = shopper.lists.get('faqs').filter((row) =>
        (!category || row.faq_category_id === Number(category))
        && (!search || `${row.question} ${row.answer}`.toLocaleLowerCase().includes(search))
      );
      // The generic search in limits() has no question or answer fields.
      const pageQuery = new URLSearchParams(query);
      pageQuery.delete('search');
      return ok(limits(pageQuery, items));
    }
    const faqMatch = /^faqs\/(\d+)(\/helpfulness)?$/.exec(resource);
    if (faqMatch) {
      if (method !== (faqMatch[2] ? 'PUT' : 'GET')) return absent();
      const faq = shopper.lists.get('faqs').find((row) => row.id === Number(faqMatch[1]));
      if (!faq) return absent();
      if (faqMatch[2]) {
        const vote = request.postDataJSON()?.helpful;
        if (vote !== 0 && vote !== 1) return absent();
        shopper.faqVotes.set(faq.id, vote);
      }
      const vote = shopper.faqVotes.get(faq.id) ?? null;
      const feedback = {
        helpful_count: vote === 1 ? 1 : 0,
        not_helpful_count: vote === 0 ? 1 : 0,
        viewer_vote: vote
      };
      return ok(faqMatch[2] ? feedback : { ...faq, ...feedback });
    }
    if (shopper.lists.has(resource)) return ok(limits(query, shopper.lists.get(resource)));
    if (/^support-tickets\/\d+$/.test(resource)) {
      const ticket = shopper.lists.get('support-tickets').find((row) => row.id === Number(end));
      return ticket ? ok(ticket) : absent();
    }
    if (resource === 'me/addresses')
      return ok(
        pageOf(
          [
            {
              id: 1,
              label: t('Studio pickup', 'استلام من المتجر'),
              first_name: t('Mariam', 'مريم'),
              last_name: t('Adel', 'عادل'),
              address: t('Cedar Studio collection desk', 'نقطة الاستلام في متجر سِدر'),
              address_line_1: t('Cedar Studio collection desk', 'نقطة الاستلام في متجر سِدر'),
              country_id: 1,
              state_id: 1,
              city_id: 1,
              country: { id: 1, name: t('Egypt', 'مصر'), code: 'EG' },
              state: { id: 1, name: t('Cairo', 'القاهرة') },
              city: { id: 1, name: t('Cairo', 'القاهرة') },
              is_default_shipping: true,
              is_default_billing: true
            }
          ],
          1,
          15
        )
      );
    if (resource === 'category/categories/tree') return ok(m.categories);
    if (/^products\/\d+\/questions$/.test(resource)) return ok(pageOf([], 1, 15));
    if (resource === 'storefront/home')
      return ok({
        homepage_hero: [],
        homepage_promo: [],
        featured_products: m.products,
        featured_category: { ...m.categories[0], products: m.products },
        content_blocks: []
      });
    if (resource === 'storefront/settings')
      return ok({
        store_name: m.store.name,
        name: m.store.name,
        maintenance_mode: false,
        maintenance_enabled: false,
        theme: {},
        branding: {},
        settings: {},
        default_currency: currency,
        currency,
        buyer_capabilities: { flash_sales: true, catalog_quick_filters: false },
        guest_checkout_enabled: true
      });
    if (resource === 'storefront/facets')
      return ok({
        brands: [m.brand],
        categories: m.categories,
        vendors: [m.vendor],
        attributes: [],
        price_range: { min: '180.00', max: '340.00' }
      });
    if (resource === 'storefront/products' || resource === 'search/products')
      return ok(limits(query, m.products));
    if (resource.startsWith('storefront/products/')) {
      const product = m.products.find((p) => p.slug === end || String(p.id) === end);
      return product ? ok({ ...product, product }) : absent();
    }
    if (resource === 'cart') return ok(cartFor(m, quantities, signedIn));
    if (resource === `gift-cards/${sampleCardId}`) return ok(sampleGiftCard(m));
    if (resource === `gift-card-purchases/${samplePurchaseId}`) return ok(sampleGiftPurchase(m));
    if (resource === 'gift-card-offers')
      return ok([{
        public_id: sampleGiftOfferId, name: t('Studio gift card', 'بطاقة هدية المتجر'),
        amount: '100.00', currency_id: 1, currency_code: 'EGP'
      }]);
    if (resource === 'payment/methods')
      return ok([
        {
          id: 1,
          code: 'cash_on_delivery',
          name: t('Pay on delivery', 'الدفع عند الاستلام'),
          provider: 'cod',
          label: t('Pay on delivery', 'الدفع عند الاستلام'),
          is_active: true
        },
        {
          provider: 'paymob',
          label: t('Online card payment', 'دفع إلكتروني بالبطاقة'),
          is_test_adapter: true
        }
      ]);
    if (/related|frequently-bought|recommendations|reviews\/summary/.test(resource))
      return ok(
        resource.endsWith('/summary') ? { avg_rating: 0, review_count: 0, distribution: {} } : []
      );
  }
  if (role === 'vendor' && method === 'GET') {
    // These list contracts are Paginated<T> in the vendor API services. An
    // empty page accurately represents a sample workspace with no records.
    if (['vendor-roles', 'refunds', 'reviews', 'taxes', 'colors', 'tags'].includes(resource))
      return ok(limits(query, []));
    if (resource === 'configs') return ok({}); // CoreConfigMap
  }
  if (role === 'tenant' && method === 'GET') {
    // Route-only list pages use the shared Paginated<T> contract.
    if (['tenant-roles', 'audit-logs', 'refunds', 'reviews', 'search/query-log',
      'seo/redirects', 'support-tickets', 'tenant-admins', 'webhooks'].includes(resource))
      return ok(limits(query, []));
    if (resource === 'loyalty/program') return ok({
      public_id: '00000000-0000-4000-8000-000000000001', code: 'CEDAR_REWARDS',
      status: 'draft', status_id: 1, currency_id: 1, current_version: null
    });
    if (resource === 'settings') return ok({ tenant_id: 1, settings: {
      default_locale: { value: lang, type: 'string', display_name: 'Default storefront language', writable: true, source: 'tenant' },
      allow_guest_checkout: { value: true, type: 'boolean', display_name: 'Allow Guest Checkout', writable: true, source: 'storefront' },
      return_window_days: { value: 14, type: 'number', display_name: 'Return Window (days)', writable: true, source: 'tenant' },
      vendor_product_auto_publish: { value: false, type: 'boolean', display_name: 'Vendor Product Auto-Publish', writable: false, source: 'platform' },
      timezone: { value: 'Africa/Cairo', type: 'string', display_name: 'Timezone (derived from shipping origin country)', writable: false, source: 'derived' }
    } });
    if (resource === 'webhooks/events') return ok({ events: [], delivery: {
      max_automatic_attempts: 3, replay_retention_days: 30
    } });
    if (resource === 'search/analytics') {
      const date = m.stamp.slice(0, 10);
      return ok({ from: query.get('from') || date, to: query.get('to') || date,
        searches: 0, zero_results: 0, zero_result_rate: null, measured_searches: 0,
        clicked_searches: 0, no_click_searches: 0, top_terms: [] });
    }
  }
  if (role === 'user' && resource === 'invoices' && (query.has('order_reference') || query.has('order_id'))) {
    const reference = query.get('order_reference');
    const id = query.get('order_id');
    return ok(limits(query, m.invoices.filter(invoice => invoice.orders.some(order =>
      (reference && order.order_number === reference) || (id && String(order.id) === id)))));
  }
  if (catalog) {
    if (resource === 'category/categories/tree') return ok(limits(query, catalog.categoryTree));
    if (/^inventory\/balances\/\d+$/.test(resource)) {
      const balance = m.balances.find((row) => row.variant_id === Number(end));
      return balance ? ok(balance) : absent();
    }
    if (catalog.lists.has(resource)) {
      const page = limits(query, catalog.lists.get(resource));
      if (resource === 'price-lists/1/items' && query.get('include_revision') === '1') {
        return ok({ revision: catalog.lists.get('price-lists')[0].revision, page });
      }
      return ok(page);
    }
    const parent = parts.slice(0, -1).join('/');
    if (catalog.lists.has(parent)) {
      const rows = catalog.lists.get(parent);
      if (end === 'list-dropdown') return ok(limits(query, rows));
      if (/^\d+$/.test(end)) {
        const record = rows.find((row) => row.id === Number(end));
        if (!record) return absent();
        if (parent === 'price-lists' && query.get('include_items') === '0') {
          const { items, ...summary } = record;
          return ok(summary);
        }
        return ok(record);
      }
    }
  }
  const families = [
    [['product/products'], m.products],
    [['orders'], m.orders],
    [['returns'], m.returns],
    [['settlements'], m.settlements],
    [['payouts'], m.payouts],
    [['invoices'], m.invoices],
    [['brands'], [m.brand]],
    [['category/categories', 'categories'], m.categories],
    [['currencies'], [currency]],
    [['tenants'], [m.store]],
    [['vendors'], [m.vendor]],
    [
      ['tenant-vendors'],
      [
        {
          id: 7,
          tenant_id: 1,
          vendor_id: 7,
          status: 2,
          name: m.vendor.name,
          vendor: m.vendor,
          tenant: m.store,
          commission_percentage: '10.00',
          approved_at: m.stamp
        }
      ]
    ],
    [['users'], [m.customer]],
    [['inventory/balances'], m.balances],
    [
      ['inventory/locations'],
      [
        {
          id: 1,
          code: 'CDR-STUDIO',
          name: t('Studio stockroom', 'مخزن المتجر'),
          type: 1,
          is_active: 1
        }
      ]
    ],
    [
      ['payments'],
      m.orders.map((o) => ({
        id: o.id,
        order_id: o.id,
        amount: o.grand_total,
        status: 2,
        reference: 'PM-' + o.id,
        created_at: m.stamp
      }))
    ]
  ];
  for (const [names, rows] of families) {
    const name = names.find((n) => resource === n || resource.startsWith(n + '/'));
    if (!name) continue;
    const sub = resource.slice(name.length).replace(/^\//, '');
    if (!sub || sub === 'list-dropdown') return ok(limits(query, rows));
    if (/^\d+$/.test(sub)) {
      const item = rows.find((row) => row.id === Number(sub));
      return item ? ok(item) : absent();
    }
  }
  if (resource === 'return-policy') return ok({ return_window_days: 14 });
  const key = resource
    .split('/')
    .map((x) => (/^\d+$/.test(x) ? ':id' : x))
    .join('/');
  if (schemas[key]) {
    const shape = schemas[key].data;
    if (
      shape &&
      (Array.isArray(shape.data) || Array.isArray(shape.items)) &&
      (shape.pagination || shape.meta)
    )
      return ok(pageOf([], 1, 15));
    return ok(blankShape(shape));
  }
  if (query.has('page') || query.has('per_page') || query.has('perPage') || end === 'list-dropdown')
    return ok(limits(query, []));
  return unsupported();
}
async function prepareGuest(context, role, lang = 'en') {
  if (!Object.hasOwn(targets, role) || !['en', 'ar'].includes(lang))
    throw new Error('Unknown guest workspace or language');
  const origin = targets[role],
    file = path.join(__dirname, 'fixtures', role + '.json'),
    schemas = JSON.parse(fs.readFileSync(file, 'utf8'));
  const m = model(lang),
    catalog = role === 'tenant' ? tenantCatalog(m) : null,
    shopper = role === 'user' ? shopperReads(m) : null;
  const inbox = { read: new Map([[2, m.stamp]]), dismissed: new Set(), channels: ['database'] };
  const campaigns = {
    campaigns: [], requestKeys: new Map(), inbox,
    segments: [{ id: 1, name: m.t('Recent shoppers', 'المتسوقون مؤخرًا'), criteria: { purchased_last_days: 30 } }]
  };
  const quantities = new Map([[118, 1]]),
    media = new Set(m.products.map((product) => product.image_url));
  await context.addInitScript(
    ({ origin, role, lang }) => {
      if (location.origin !== origin) return;
      if (role !== 'user') {
        // Older dashboard themes reset routed Material actions to inline-block. Use the
        // admin dashboard's shared action layout on every document in the guest tour.
        document.addEventListener('DOMContentLoaded', () => {
          const style = document.createElement('style');
          style.textContent = `
            .action-button.mat-mdc-unelevated-button {
              display: inline-flex !important;
              align-items: center;
              justify-content: center;
            }
          `;
          document.head.append(style);
        }, { once: true });
      }
      // Deliberately untrusted fixture text. Only the local interceptor recognizes this session.
      const token = 'eyJhbGciOiJERU1PIn0.eyJzdWIiOiJjYXJ0am9pbi1wcmV2aWV3In0.fixture';
      const expiresAt = Date.now() + 86400000;
      const key = role === 'user' ? 'noor.storefront.session' : role + '.auth.credential';
      if (role === 'user' && location.pathname.startsWith('/auth/')) localStorage.removeItem(key);
      else
        localStorage.setItem(
          key,
          JSON.stringify({
            token,
            sessionId: 'fixture-session',
            expiresAt,
            refreshableUntil: expiresAt
          })
        );
      localStorage.setItem('ui.language', JSON.stringify(lang));
      localStorage.setItem(
        'noor.storefront.prefs',
        JSON.stringify({ language: lang, theme: 'ivory', cookieConsent: 'essential' })
      );
    },
    { origin, role, lang }
  );
  await context.route('**/*', async (route) => {
    const request = route.request(),
      url = new URL(request.url());
    // Development dashboard builds can embed an absolute API origin. Handle only this role's
    // API requests in memory, without contacting that origin or serving any of its other paths.
    const remoteApi = url.origin !== origin &&
      ['http:', 'https:'].includes(url.protocol) &&
      ['fetch', 'xhr'].includes(request.resourceType()) &&
      url.pathname.startsWith('/api/' + role + '/v1/');
    if (url.origin !== origin && !remoteApi) return route.abort('blockedbyclient');
    if (media.has(url.pathname))
      return route.fulfill({
        path: path.join(__dirname, 'fixtures', path.basename(url.pathname)),
        contentType: 'image/webp'
      });
    if (/^\/api(?:\/|$)/i.test(url.pathname)) {
      const result = apiAnswer(role, lang, request, url, schemas, quantities, m, catalog, shopper, inbox, campaigns);
      const headers = { 'cache-control': 'no-store', 'access-control-allow-origin': origin, 'access-control-allow-credentials': 'true' };
      // A download, such as a receipt, is served as the file itself and not in the JSON envelope.
      if (result.file) return route.fulfill({ status: result.status, headers, ...result.file });
      return route.fulfill({
        status: result.status,
        contentType: 'application/json',
        headers,
        body: JSON.stringify({
          data: result.data ?? null,
          success: result.status === 200,
          statusCode: result.status,
          message: result.error ?? ''
        })
      });
    }
    return serveBundle(route, role, url);
  });
  if (typeof context.routeWebSocket === 'function')
    await context.routeWebSocket('**/*', (socket) => socket.close());
}
module.exports = { prepareGuest, targets };
