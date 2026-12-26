import { Component, CUSTOM_ELEMENTS_SCHEMA, DestroyRef, effect, inject, input, output, signal } from "@angular/core";
import { SkeletonComponent } from '@cartjoin/dashboard-core/skeleton';
import { takeUntilDestroyed } from "@angular/core/rxjs-interop";
import { Subscription } from "rxjs";
import type { Pagination } from '@cartjoin/dashboard-core/pagination';
import { PlatformApi, PurchaseSummary } from "../platform-api";
import { PlatformPagination } from '../pagination';
import { discoveryDestination } from "./discovery-destination";
import { formatMoney } from '../money-format';

@Component({
  schemas: [CUSTOM_ELEMENTS_SCHEMA],
  imports: [PlatformPagination, SkeletonComponent],
  selector: "cj-customer-purchases",
  templateUrl: "./customer-purchases.html",
  styleUrl: "./customer-purchases.scss",
})
export class CustomerPurchases {
  readonly formatMoney = formatMoney;
  readonly lang = input<"en" | "ar">("en");
  readonly token = input.required<string>();
  readonly sessionExpired = output<string>();
  private readonly api = inject(PlatformApi);
  readonly orders = signal<PurchaseSummary[]>([]);
  readonly loading = signal(false);
  readonly error = signal(false);
  readonly page = signal(1);
  readonly pagination = signal<Pagination | null>(null);
  private readonly destroyRef = inject(DestroyRef);
  private request?: Subscription;
  constructor() {
    effect(() => {
      const token = this.token();
      this.request?.unsubscribe();
      this.orders.set([]);
      this.page.set(1);
      this.pagination.set(null);
      this.loading.set(false);
      this.error.set(false);
      if (token) this.load(1, token);
    });
  }
  t(en: string, ar: string) {
    return this.lang() === "ar" ? ar : en;
  }
  name(names: Record<string, string>) {
    return (
      names[this.lang()] ??
      names["en"] ??
      names["ar"] ??
      this.t("Your store", "متجرك")
    );
  }
  status(status: string | null): string {
    const statuses: Record<string, [string, string]> = {
      PENDING: ["Pending", "قيد الانتظار"],
      CONFIRMED: ["Confirmed", "مؤكد"],
      PROCESSING: ["Preparing", "جارٍ التجهيز"],
      SHIPPED: ["Shipped", "تم الشحن"],
      DELIVERED: ["Delivered", "تم التوصيل"],
      CANCELLED: ["Cancelled", "ملغى"],
      REFUND_REQUESTED: ["Refund requested", "طُلب استرداد"],
      REFUNDED: ["Refunded", "مسترد"],
      PAID: ["Paid", "مدفوع"],
      FAILED: ["Failed", "فشل"],
      PARTIAL_REFUND: ["Partly refunded", "مسترد جزئيًا"],
      AWAITING_CONFIRMATION: ["Awaiting confirmation", "بانتظار التأكيد"],
      PENDING_APPROVAL: ["Awaiting approval", "بانتظار الموافقة"],
      EXPIRED: ["Expired", "منتهي"],
      RETURNED: ["Returned", "مرتجع"],
    };
    const pair = statuses[status ?? ""];
    return pair
      ? this.t(pair[0], pair[1])
      : this.t("Check with the store", "راجع المتجر");
  }
  orderUrl(order: PurchaseSummary): string | null {
    if (!order.storefront_origin || !order.reference) return null;
    const invoice = order.invoice_id;
    if (invoice === null || (invoice !== undefined && (!Number.isSafeInteger(invoice) || invoice <= 0))) return null;
    // Older summary responses lacked invoice metadata and supported an invoice search by reference.
    const path = invoice === undefined ? "/account/orders" : `/account/invoices/${invoice}`;
    const url = discoveryDestination(order.storefront_origin, path, this.lang(), false, "");
    if (url && invoice === undefined) url.searchParams.set("order", order.reference);
    return url?.href ?? null;
  }

  load(page = this.page(), token = this.token()) {
    if (!token || token !== this.token()) return;
    this.request?.unsubscribe();
    this.loading.set(true);
    this.error.set(false);
    this.request = this.api.purchases(token, page).pipe(takeUntilDestroyed(this.destroyRef)).subscribe({
      next: (r) => {
        if (token !== this.token()) return;
        this.orders.set(r.items);
        this.page.set(r.pagination.current_page);
        this.pagination.set(r.pagination);
        this.loading.set(false);
      },
      error: (error) => {
        if (token !== this.token()) return;
        this.loading.set(false);
        if (error?.status === 401) this.sessionExpired.emit(token);
        else this.error.set(true);
      },
    });
  }
}
