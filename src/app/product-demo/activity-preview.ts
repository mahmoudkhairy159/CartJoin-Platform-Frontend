import { Component, computed, input } from '@angular/core';
import activity from '../../../scripts/product-demo/fixtures/activity.json';
import catalog from '../../../scripts/product-demo/fixtures/catalog.json';
import type { Locale } from './product-demo-client';

const shipping: Record<string, Record<Locale, string>> = {
  pending: { en: 'Awaiting shipment', ar: 'بانتظار الشحن' },
  shipped: { en: 'Shipped', ar: 'تم الشحن' },
  delivered: { en: 'Delivered', ar: 'تم التسليم' },
};

@Component({
  selector: 'cj-activity-preview',
  styleUrl: './activity-preview.scss',
  templateUrl: './activity-preview.html',
})
export class ActivityPreview {
  readonly lang = input.required<Locale>();
  readonly view = input.required<'orders' | 'settlements' | 'gift-cards'>();
  protected readonly orders = activity.orders.map((order) => ({
    number: order.order_number,
    product: catalog.find((item) => item.id === order.productId)!,
    shipping: shipping[order.shipping_status],
  }));
  protected readonly money = computed(() =>
    new Intl.NumberFormat(this.lang() === 'ar' ? 'ar-EG' : 'en', { style: 'currency', currency: 'EGP' }),
  );
  protected readonly statement = computed(() => {
    const { giftCard, settlement } = activity;
    if (this.view() === 'gift-cards') {
      return {
        number: giftCard.masked_code,
        caption: this.t('Active gift card', 'بطاقة هدية نشطة'),
        lines: [
          { label: this.t('Initial balance', 'الرصيد الأولي'), amount: +giftCard.initial_balance },
          { label: this.t('Redemption', 'المبلغ المستخدم'), amount: +giftCard.redemption },
          { label: this.t('Available balance', 'الرصيد المتاح'), amount: +giftCard.current_balance },
        ],
      };
    }
    const dates = new Intl.DateTimeFormat(this.lang() === 'ar' ? 'ar-EG' : 'en', {
      dateStyle: 'medium',
      timeZone: 'UTC',
    });
    return {
      number: settlement.settlement_number,
      caption: dates.formatRange(new Date(settlement.period_start), new Date(settlement.period_end)),
      lines: [
        { label: this.t('Gross sales', 'إجمالي المبيعات'), amount: +settlement.gross_amount },
        { label: this.t('Commission', 'العمولة'), amount: -settlement.commission_amount },
        { label: this.t('Net earnings', 'صافي المستحقات'), amount: +settlement.net_amount },
      ],
    };
  });

  protected t(en: string, ar: string) {
    return this.lang() === 'ar' ? ar : en;
  }
}
