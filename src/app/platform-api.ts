import { Injectable, inject } from "@angular/core";
import { HttpClient } from "@angular/common/http";
import { ReferenceCache } from "@cartjoin/dashboard-core/reference-cache";
import type { ImageSource } from '@cartjoin/dashboard-core/image';
import { CursorPaginated, Paginated, normalizePaginationEnvelope, offsetPageParams } from '@cartjoin/dashboard-core/pagination';
import { map, timeout } from 'rxjs';

export interface PlanFeature {
  key: string;
  label: string;
  description: string;
}

export interface CustomerSessionEntry {
  id: number;
  surface: 'storefront' | 'platform';
  current: boolean;
  created_at: string | null;
}

export interface CustomerSessionPage {
  items: CustomerSessionEntry[];
  pagination: { current_page: number; last_page: number };
}

function sessionPage(response: Envelope<{ data: CustomerSessionEntry[]; pagination: CustomerSessionPage['pagination'] }>): CustomerSessionPage {
  const items = response?.data?.data;
  const pagination = response?.data?.pagination;
  if (!Number.isSafeInteger(pagination?.current_page) || pagination.current_page < 1 ||
      !Number.isSafeInteger(pagination?.last_page) || pagination.last_page < 1 ||
      !Array.isArray(items) || !items.every((entry) =>
        Number.isSafeInteger(entry?.id) && entry.id > 0 &&
        (entry.surface === 'platform' || entry.surface === 'storefront') &&
        typeof entry.current === 'boolean' &&
        (entry.created_at === null || (typeof entry.created_at === 'string' && Number.isFinite(Date.parse(entry.created_at))))
      )) {
    throw new Error('Invalid customer session page');
  }
  return { items, pagination };
}

export interface Plan {
  id: number;
  version: number;
  name: string;
  description: string | null;
  translations: Record<string, { name: string; description?: string }>;
  billing_cycle: 1 | 2;
  currency_code: string;
  price: string;
  checkout_price?: string;
  trial_days: number;
  grace_days: number;
  max_products: number | null;
  max_vendors: number | null;
  max_staff: number | null;
  max_branches?: number | null;
  max_orders?: number | null;
  marketplace_enabled: boolean;
  is_test: boolean;
  package_key?: 'store' | 'marketplace' | null;
  feature_keys?: string[];
  feature_details?: PlanFeature[];
}
export interface ProposedMerchantOffer {
  id: number;
  name: string;
  billing_cycle: number;
  currency_code: string;
  total: string;
}
export interface RequestedMerchantDocument {
  reference: string;
  type: string;
  uploaded_at: string | null;
  verified_at: string | null;
}
export interface MerchantCorrectionProof {
  reference: string;
  phone: string;
  challenge_id: string;
  code: string;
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
export interface CustomerAuthCapabilities {
  login_mode: 'phone' | 'email_or_username' | 'email_or_username_or_phone';
  recovery_channels: ('email' | 'sms')[];
  phone_registration_available: boolean;
  recovery_resend_after_seconds: number;
}

export const LEGACY_CUSTOMER_AUTH_CAPABILITIES: CustomerAuthCapabilities = {
  login_mode: 'email_or_username_or_phone',
  recovery_channels: ['email', 'sms'],
  phone_registration_available: true,
  recovery_resend_after_seconds: 60,
};
export interface PublicOffer {
  reference: string;
  name: Record<string, string>;
  store: Record<string, string>;
  seller: Record<string, string> | null;
  seller_reference?: string | null;
  image: string | null;
  image_variants?: ImageSource[];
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

export interface PlanPageQuery {
  page?: number;
  perPage?: number;
  search?: string;
  id?: number;
  marketplace?: boolean;
}

function checkedApplication<T extends { status: number }>(response: Envelope<T>): Envelope<T> {
  const status = response?.data?.status;
  if (response?.success === false || !Number.isSafeInteger(status) || status < 1) {
    throw new Error('Missing application status');
  }
  return response;
}

@Injectable({ providedIn: "root" })
export class PlatformApi {
  private readonly http = inject(HttpClient);
  private readonly referenceCache = inject(ReferenceCache);
  customerAuthCapabilities() {
    return this.http.get<Envelope<CustomerAuthCapabilities>>('/api/platform/v1/customer/auth-capabilities').pipe(
      map((response) => response.data),
    );
  }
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
  discoverStores(after = 0, q = '') {
    return this.http.get<Envelope<unknown>>("/api/platform/v1/discovery/stores", { params: q ? { after, q } : { after } }).pipe(
      map((response) => normalizePaginationEnvelope(response.data) as CursorPaginated<PublicStore>),
    );
  }
  discover(after = 0, q = '') {
    return this.http.get<Envelope<unknown>>("/api/platform/v1/discovery", { params: q ? { after, q } : { after } }).pipe(
      map((response) => normalizePaginationEnvelope(response.data) as CursorPaginated<PublicOffer>),
    );
  }
  purchases(token: string, page = 1) {
    return this.http.get<Envelope<unknown>>("/api/platform/v1/customer/purchases", {
      headers: { Authorization: "Bearer " + token },
      params: offsetPageParams(page),
    }).pipe(map((response) => normalizePaginationEnvelope(response.data) as Paginated<PurchaseSummary>));
  }
  plans(locale = 'en', refresh = false, query: PlanPageQuery = {}) {
    if (refresh) this.referenceCache.invalidate('public-plans', { scope: 'platform' });
    const params = { ...offsetPageParams(query.page, query.perPage), group_family: 1,
      ...(query.search ? { search: query.search } : {}),
      ...(query.id ? { id: query.id } : {}),
      ...(query.marketplace ? { marketplace_enabled: 1 } : {}),
    };
    return this.referenceCache.read({ domain: 'public-plans', scope: 'platform', locale, params },
      () => this.http.get<Envelope<unknown>>("/api/platform/v1/plans", {
        headers: { 'Accept-Language': locale },
        params,
      }).pipe(map((response) => {
        const page = normalizePaginationEnvelope(response.data) as Paginated<Plan>;
        return { ...page, items: page.items.map((plan) => ({ ...plan, price: plan.checkout_price ?? plan.price })) };
      })));
  }
  capacityPacks() {
    return this.http.get<Envelope<{ id: number; resource: 'staff' | 'branches'; units: number; billing_cycle: number; price: string; currency_code: string }[]>>(
      '/api/platform/v1/capacity-packs',
    );
  }

  applyAsSeller(payload: Record<string, string>) {
    return this.http.post<void>('/api/platform/v1/seller-applications', payload);
  }
  verifySeller(payload: Record<string, string>) {
    return this.http.post<void>('/api/platform/v1/seller-applications/verify', payload);
  }
  apply(payload: ApplicationPayload) {
    return this.http.post<Envelope<{ reference: string; status: number }>>(
      "/api/platform/v1/merchant-applications",
      payload,
    ).pipe(
      timeout({ first: 10_000 }),
      map((response) => {
        // Only a reference accepted by the status form can complete a pending attempt.
        const { reference } = checkedApplication(response).data;
        if (typeof reference !== 'string' || !/^[\da-f]{8}-(?:[\da-f]{4}-){3}[\da-f]{12}$/i.test(reference)) {
          throw new Error('Missing application reference');
        }
        return response;
      }),
    );
  }
  applicationStatus(reference: string, phone: string) {
    return this.http.post<Envelope<{ status: number }>>(
      "/api/platform/v1/merchant-applications/status",
      { reference, phone },
    ).pipe(timeout({ first: 10_000 }), map(checkedApplication));
  }
  requestCorrectionCode(reference: string, phone: string) {
    return this.http.post<Envelope<{ challenge_id: string }>>(
      '/api/platform/v1/merchant-applications/correction-challenge', { reference, phone },
    );
  }

  requestedDocuments(identity: MerchantCorrectionProof, locale: 'en' | 'ar') {
    return this.http.post<Envelope<{ verified: boolean; message?: string | null; documents?: RequestedMerchantDocument[]; offer?: ProposedMerchantOffer | null }>>(
      '/api/platform/v1/merchant-applications/documents/requested', identity, { headers: { 'Accept-Language': locale } },
    );
  }

  uploadRequestedDocument(document: string, identity: MerchantCorrectionProof, file: File) {
    const body = new FormData();
    for (const [key, value] of Object.entries(identity)) body.set(key, value);
    body.set('file', file);
    return this.http.post<Envelope<RequestedMerchantDocument[]>>('/api/platform/v1/merchant-applications/documents/' + encodeURIComponent(document), body);
  }

  resubmitApplication(payload: MerchantCorrectionProof & {
    business_name: string; owner_name: string; email: string | null; accept_offer_id?: number;
  }) {
    return this.http.post<Envelope<{ status: number }>>('/api/platform/v1/merchant-applications/resubmit', payload);
  }

  requestOwnerSetupCode(reference: string, phone: string) {
    return this.http.post<Envelope<{
      challenge_id: string;
      expires_at: string;
      delivery_state: 'queued' | 'sent' | 'failed';
    }>>('/api/platform/v1/merchant-applications/owner-setup/challenge', { reference, phone });
  }

  completeOwnerSetup(payload: {
    reference: string;
    phone: string;
    challenge_id: string;
    code: string;
    password: string;
    password_confirmation: string;
  }) {
    return this.http.post<Envelope<{ tenant_code: string; dashboard_url?: string | null }>>(
      '/api/platform/v1/merchant-applications/owner-setup/complete',
      payload,
    );
  }
  login(identity: string, password: string) {
    return this.http.post<Envelope<CustomerSession>>("/api/platform/v1/customer/login", { identity, password });
  }
  session(token: string) {
    return this.http.get<Envelope<{ name: string }>>(
      "/api/platform/v1/customer/session",
      { headers: { Authorization: "Bearer " + token } },
    );
  }
  logout(token: string, everywhere = false) {
    return this.http.delete(everywhere ? "/api/platform/v1/customer/sessions" : "/api/platform/v1/customer/session", {
      headers: { Authorization: "Bearer " + token },
    });
  }

  customerSessions(token: string, page: number) {
    return this.http.get<Envelope<{ data: CustomerSessionEntry[]; pagination: CustomerSessionPage['pagination'] }>>(
      "/api/platform/v1/customer/sessions", { params: { page }, headers: { Authorization: "Bearer " + token } },
    ).pipe(map(sessionPage));
  }

  revokeCustomerSession(token: string, id: number) {
    return this.http.delete<Envelope<{ current: boolean }>>(`/api/platform/v1/customer/sessions/${id}`, {
      headers: { Authorization: "Bearer " + token },
    });
  }
}
