import { Injectable, inject } from "@angular/core";
import { HttpClient } from "@angular/common/http";

export interface PlanFeature {
  key: string;
  audience: 'tenant' | 'vendor' | 'customer';
  label: string;
  description: string;
}

export interface Plan {
  id: number;
  slug: string;
  version: number;
  name: string;
  description: string | null;
  translations: Record<string, { name: string; description?: string }>;
  billing_cycle: 1 | 2;
  currency_code: string;
  price: string;
  trial_days: number;
  grace_days: number;
  max_products: number | null;
  max_vendors: number | null;
  max_staff: number | null;
  marketplace_enabled: boolean;
  is_test: boolean;
  package_key?: 'store' | 'marketplace' | null;
  feature_keys?: string[];
  feature_details?: PlanFeature[];
}
export interface ApplicationPayload {
  business_name: string;
  owner_name: string;
  phone: string;
  email?: string;
  requested_mode: number;
  plan_id?: number;
  idempotency_key: string;
}
export interface Envelope<T> {
  data: T;
  success: boolean;
  statusCode: number;
  message?: string;
}
export interface CustomerSession {
  name: string;
  token: string;
  expires_in_minutes: number;
}
export interface PublicOffer {
  reference: string;
  name: Record<string, string>;
  store: Record<string, string>;
  seller: Record<string, string> | null;
  image: string | null;
  shop_url: string;
  product_path: string;
}
export interface PublicStore {
  reference: string;
  name: Record<string, string>;
  shop_url: string;
}
export type PaymentStatus =
  | 'PENDING'
  | 'AWAITING_CONFIRMATION'
  | 'PENDING_APPROVAL'
  | 'PAID'
  | 'FAILED'
  | 'REFUNDED'
  | 'PARTIAL_REFUND'
  | 'EXPIRED';
export interface PurchaseSummary {
  reference: string;
  storefront_origin?: string | null;
  invoice_id?: number | null;
  store: Record<string, string>;
  status: string | null;
  payment_status: PaymentStatus | null;
  shipping_status: string | null;
  total: string;
  currency: string;
  placed_at: string | null;
}
@Injectable({ providedIn: "root" })
export class PlatformApi {
  private readonly http = inject(HttpClient);
  registrationChallenge(phone: string, locale: string) {
    return this.http.post<Envelope<{ challenge_id: string; expires_in_seconds: number; resend_after_seconds: number }>>(
      '/api/platform/v1/customer/registration/challenges', { phone }, { headers: { 'Accept-Language': locale } },
    );
  }
  registerCustomer(payload: { challenge_id: string; code: string; name: string; password: string; password_confirmation: string }, locale: string) {
    return this.http.post<Envelope<CustomerSession>>('/api/platform/v1/customer/register', payload, { headers: { 'Accept-Language': locale } });
  }
  recoverCustomer(identity: string, locale: string) {
    return this.http.post<Envelope<unknown>>('/api/platform/v1/customer/forgot-password', { identity }, { headers: { 'Accept-Language': locale } });
  }
  resetCustomerPassword(payload: { identity: string; code: string; password: string; password_confirmation: string }, locale: string) {
    return this.http.post<Envelope<unknown>>('/api/platform/v1/customer/reset-password', payload, { headers: { 'Accept-Language': locale } });
  }
  discoverStores(after = 0) {
    return this.http.get<
      Envelope<{ stores: PublicStore[]; next_cursor: number | null }>
    >("/api/platform/v1/discovery/stores", { params: { after } });
  }
  discover(after = 0) {
    return this.http.get<
      Envelope<{ offers: PublicOffer[]; next_cursor: number | null }>
    >("/api/platform/v1/discovery", { params: { after } });
  }
  purchases(token: string, page = 1) {
    return this.http.get<
      Envelope<{
        data: PurchaseSummary[];
        pagination: { current_page: number; last_page: number; total: number };
      }>
    >("/api/platform/v1/customer/purchases", {
      headers: { Authorization: "Bearer " + token },
      params: { page },
    });
  }
  plans(locale = 'en') {
    return this.http.get<Envelope<Plan[]>>("/api/platform/v1/plans", {
      headers: { 'Accept-Language': locale },
    });
  }
  apply(payload: ApplicationPayload) {
    return this.http.post<Envelope<{ reference: string; status: number }>>(
      "/api/platform/v1/merchant-applications",
      payload,
    );
  }
  applicationStatus(reference: string, phone: string) {
    return this.http.post<Envelope<{ status: number }>>(
      "/api/platform/v1/merchant-applications/status",
      { reference, phone },
    );
  }
  login(identity: string, password: string) {
    return this.http.post<
      Envelope<{ name: string; token: string; expires_in_minutes: number }>
    >("/api/platform/v1/customer/login", { identity, password });
  }
  session(token: string) {
    return this.http.get<Envelope<{ name: string }>>(
      "/api/platform/v1/customer/session",
      { headers: { Authorization: "Bearer " + token } },
    );
  }
  logout(token: string) {
    return this.http.delete("/api/platform/v1/customer/session", {
      headers: { Authorization: "Bearer " + token },
    });
  }
}
