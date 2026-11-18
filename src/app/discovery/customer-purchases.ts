import { Component, CUSTOM_ELEMENTS_SCHEMA, effect, inject, input, signal } from "@angular/core";
import { PlatformApi, PurchaseSummary } from "../platform-api";

@Component({
  schemas: [CUSTOM_ELEMENTS_SCHEMA],
  selector: "cj-customer-purchases",
  templateUrl: "./customer-purchases.html",
  styleUrl: "./customer-purchases.scss",
})
export class CustomerPurchases {
  readonly lang = input<"en" | "ar">("en");
  readonly token = input.required<string>();
  private readonly api = inject(PlatformApi);
  readonly orders = signal<PurchaseSummary[]>([]);
  readonly loading = signal(false);
  readonly error = signal(false);
  readonly page = signal(1);
  readonly lastPage = signal(1);
  private generation = 0;
  constructor() {
    effect(() => {
      const token = this.token();
      this.generation++;
      this.orders.set([]);
      this.page.set(1);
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
      RETURNED: ["Returned", "مرتجع"],
    };
    const pair = statuses[status ?? ""];
    return pair
      ? this.t(pair[0], pair[1])
      : this.t("Check with the store", "راجع المتجر");
  }
  load(page = this.page(), token = this.token()) {
    const generation = this.generation;
    this.loading.set(true);
    this.error.set(false);
    this.api.purchases(token, page).subscribe({
      next: (r) => {
        if (generation !== this.generation) return;
        this.orders.set(r.data.data);
        this.page.set(r.data.pagination.current_page);
        this.lastPage.set(r.data.pagination.last_page);
        this.loading.set(false);
      },
      error: () => {
        if (generation !== this.generation) return;
        this.error.set(true);
        this.loading.set(false);
      },
    });
  }
}
