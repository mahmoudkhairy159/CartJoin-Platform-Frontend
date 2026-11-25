import type { ProposedMerchantOffer, RequestedMerchantDocument } from './platform-api';
import { formatMoney } from './money-format';
import { AppImageComponent } from '@cartjoin/dashboard-core/image';
import { SkeletonComponent } from '@cartjoin/dashboard-core/skeleton';
import { screenImageSources } from './guides/screen-image-dimensions';
import { CustomerPurchases } from './discovery/customer-purchases';
import { CustomerAuth } from './customer-auth/customer-auth';
import { CustomerGoogleLink } from './customer-auth/customer-google-link';
import { Discovery } from './discovery/discovery';
import { FeatureStory } from './features/feature-story';
import { LiveProduct } from './product-demo/live-product';
import { MerchantOwnerSetup } from './merchant-owner-setup';
import { PlanPicker } from './pricing/plan-picker';
import { Workspace } from './guides/workspace';

import { effect, Component, computed, DestroyRef, signal, inject, HostListener } from '@angular/core';
import { HttpErrorResponse } from '@angular/common/http';
import { FormsModule } from '@angular/forms';
import { DatePipe } from '@angular/common';
import type { Subscription } from 'rxjs';
import type { Pagination } from '@cartjoin/dashboard-core/pagination';
import pageMeta from './page-meta.json';
import { indexablePages, platformPagePath, publicPageStructuredData } from './page-structured-data.mjs';
import { type ApplicationPayload, type CustomerAuthCapabilities, type CustomerSessionEntry, LEGACY_CUSTOMER_AUTH_CAPABILITIES, PlatformApi, Plan, CustomerSession } from './platform-api';
import { PlatformPagination } from './pagination';

type Page = 'home' | 'plans' | 'join' | 'discover' | 'features' | 'status' | 'account' | 'workspace';
const APPLICATION_RETRY_KEY = 'cartjoin.platform.application-attempt';
const pages: Page[] = [
  'home',
  'plans',
  'join',
  'discover',
  'features',
  'status',
  'account',
  'workspace',
];

@Component({
  selector: 'app-root',
  imports: [AppImageComponent, SkeletonComponent, DatePipe, FormsModule, Workspace, LiveProduct, PlanPicker, FeatureStory, Discovery, CustomerPurchases, CustomerAuth, CustomerGoogleLink, PlatformPagination, MerchantOwnerSetup],
  templateUrl: './app.html',
})
export class App {
  readonly formatMoney = formatMoney;
  readonly shopSample = computed(() => '/tour-screens/user-shop-native-' + this.language() + '.webp');
  readonly shopSampleSources = computed(() => screenImageSources(this.shopSample(), 1440));
  demo(screen: string) {
    return this.path('workspace') + '#' + screen;
  }
  readonly homeFeatures = [
    {
      route: 'catalog',
      en: 'Add a product in every size and color',
      ar: 'أضف منتجك بمقاساته وألوانه',
      description:
        'Set the price, add the sizes or colors you sell and enter the quantity you have for each. Shoppers can see what’s available before they order.',
      translation:
        'حدّد السعر، وأضف المقاسات أو الألوان المتاحة لديك والكمية من كل خيار، ليرى العميل ما يمكنه طلبه.',
      action: 'Open the sample catalog',
      actionAr: 'افتح الكتالوج التجريبي',
    },
    {
      route: 'orders',
      en: 'See which orders need packing',
      ar: 'اعرف أيّ الطلبات ينتظر التجهيز',
      description:
        'Open an order to see what the customer bought, whether they’ve paid and what still needs to ship. Follow any return from the same order.',
      translation:
        'افتح الطلب لتعرف ماذا اشترى العميل، وهل دفع، وما الذي ينتظر الشحن. وإذا طلب إرجاع منتج، يمكنك متابعته من الطلب نفسه.',
      action: 'Open a sample order',
      actionAr: 'افتح طلبًا تجريبيًا',
    },
    {
      route: 'settlements',
      en: 'Show each seller what they’ve earned',
      ar: 'وضّح لكل بائع قيمة مستحقاته',
      description:
        'When several sellers share your marketplace, each can check their sales, your commission and the amount due to them.',
      translation:
        'عندما تفتح سوقك لعدة بائعين، يستطيع كل بائع مراجعة مبيعاته وعمولة المتجر والمبلغ المستحق له.',
      action: 'See a seller statement',
      actionAr: 'اطّلع على كشف حساب بائع',
    },
  ];
  readonly menuOpen = signal(false);
  private readonly themeKey = 'cartjoin.platform.theme';
  readonly darkTheme = signal(App.initialDarkTheme(document.documentElement.dataset['theme']));
  private static initialDarkTheme(stored: string | undefined): boolean {
    if (stored === 'dark' || stored === 'light') return stored === 'dark';
    return typeof matchMedia === 'function' && matchMedia('(prefers-color-scheme: dark)').matches;
  }
  toggleTheme(): void {
    const dark = !this.darkTheme();
    this.darkTheme.set(dark);
    document.documentElement.dataset['theme'] = dark ? 'dark' : 'light';
    try {
      localStorage.setItem(this.themeKey, dark ? 'dark' : 'light');
    } catch {
      /* The choice still applies for this visit. */
    }
  }
  focusMain(): void {
    document.getElementById('main')?.focus();
  }
  /** Shows each field's error under it and moves focus to the first one. */
  showFieldErrors(): void {
    setTimeout(() => document.querySelector<HTMLElement>('.application-card [aria-invalid="true"]')?.focus());
  }
  readonly language = signal<'en' | 'ar'>('en');
  readonly arabic = computed(() => this.language() === 'ar');
  readonly view = signal<Page>('home');
  private readonly api = inject(PlatformApi);
  readonly plans = signal<Plan[]>([]);
  readonly plansLoading = signal(false);
  private planRequest?: Subscription;
  private planRequestKey?: string;
  private planLocale?: 'en' | 'ar';
  private selectedOfferRequest?: Subscription;
  private selectedOfferLoadingFor: number | null = null;
  private readonly selectedPlanDetails = signal<Plan | null>(null);
  private searchTimer?: ReturnType<typeof setTimeout>;
  readonly planSearch = signal('');
  readonly planPagination = signal<Pagination | null>(null);
  readonly planError = signal(false);
  readonly receipt = signal('');
  readonly submitted = signal(false);
  selectedPlan: number | null = null;
  readonly offerUnavailable = signal(false);
  private rejectedOfferId: number | null = null;
  private applicationKey = this.readPendingApplicationKey() ?? crypto.randomUUID();
  readonly restoredApplicationAttempt = signal(this.readPendingApplicationKey() !== null);
  private lastApplicationPayload = '';
  private uncertainApplication = '';
  readonly error = signal('');
  readonly busy = signal(false);
  businessName = '';
  ownerName = '';
  phone = '';
  email = '';
  mode = 1;
  readonly step = signal(1);
  readonly capacityPacks = signal<{ id: number; resource: 'staff' | 'branches'; units: number; billing_cycle: number; price: string; currency_code: string }[]>([]);
  readonly correctionMessage = signal<string | null>(null);
  readonly proposedMerchantOffer = signal<ProposedMerchantOffer | null>(null);
  acceptProposedMerchantOffer = false;
  readonly requestedDocuments = signal<RequestedMerchantDocument[]>([]);
  readonly correctionError = signal('');
  readonly correctionChallenge = signal<string | null>(null);
  readonly correctionIdentity = signal<{ reference: string; phone: string } | null>(null);
  correctionBusiness = '';
  correctionOwner = '';
  correctionEmail = '';
  correctionCode = '';
  readonly statusResult = signal<number | null>(null);
  readonly ownerSetupIdentity = signal<{ reference: string; phone: string } | null>(null);
  private readonly lookupHttpStatus = signal<number | null>(null);
  readonly lookupError = computed(() => {
    switch (this.lookupHttpStatus()) {
      case null:
        return '';
      case 404:
      case 422:
        return this.text('Check your reference and the phone number on your application, then try again.', 'راجع الرقم المرجعي ورقم الهاتف المسجّل في طلبك ثم أعد المحاولة.');
      case 429:
        return this.text('Please wait a moment before checking again.', 'انتظر قليلًا ثم أعد الاستعلام.');
      default:
        return this.text('We couldn’t check your application. Your details are still here. Please try again.', 'تعذّر الاستعلام عن طلبك. بياناتك ما زالت هنا. أعد المحاولة.');
    }
  });
  readonly lookupBusy = signal(false);
  reference = '';
  verificationPhone = '';
  identity = '';
  password = '';
  readonly customer = signal('');
  readonly authBusy = signal(false);
  readonly sessionPage = signal<{ items: CustomerSessionEntry[]; pagination: { current_page: number; last_page: number } } | null>(null);
  readonly authError = signal('');
  readonly customerAuthCapabilities = signal<CustomerAuthCapabilities | null>(null);
  readonly customerLoginLabel = computed(() => {
    switch (this.customerAuthCapabilities()?.login_mode) {
      case 'phone': return this.text('Mobile phone with country code', 'رقم الهاتف مع رمز الدولة');
      case 'email_or_username': return this.text('Username or email', 'اسم المستخدم أو البريد الإلكتروني');
      case 'email_or_username_or_phone': return this.text('Phone, username or email', 'الهاتف أو اسم المستخدم أو البريد الإلكتروني');
      default: return this.text('Account sign-in', 'بيانات تسجيل الدخول');
    }
  });
  private customerAuthRequest?: Subscription;
  private readonly storageKey = 'cartjoin.platform.customer';
  private readonly token = signal('');
  readonly customerToken = this.token.asReadonly();
  readonly restoringSession = signal(false);
  constructor() {
    effect((onCleanup) => {
      if (this.view() !== 'plans') return;
      const request = this.api.capacityPacks().subscribe({
        next: (result) => this.capacityPacks.set(result.data),
        error: () => this.capacityPacks.set([]),
      });
      onCleanup(() => request.unsubscribe());
    });
    const authRefreshTimer = window.setInterval(() => this.refreshVisibleCustomerPolicy(), 60_000);
    inject(DestroyRef).onDestroy(() => {
      window.clearInterval(authRefreshTimer);
      this.customerAuthRequest?.unsubscribe();
    });
    try {
      this.token.set(sessionStorage.getItem(this.storageKey) ?? '');
    } catch {
      /* Storage may be disabled. */
    }
    this.syncRoute();
  }
  previousStep = (step: number) => Math.max(1, step - 1);
  selectedOffer(): Plan | undefined {
    const candidate = this.plans().find((item) => item.id === this.selectedPlan) ?? this.selectedPlanDetails();
    return candidate?.id === this.selectedPlan && this.eligibleApplicationOffer(candidate) ? candidate : undefined;
  }

  eligibleApplicationOffer(plan: Plan): boolean {
    return plan.id !== this.rejectedOfferId && (this.mode === 1 || plan.marketplace_enabled);
  }
  planTerms(plan: Plan): string {
    const price = new Intl.NumberFormat(this.arabic() ? 'ar-EG' : 'en-GB', {
      style: 'currency',
      currency: plan.currency_code,
      minimumFractionDigits: 0,
      maximumFractionDigits: 2,
    }).format(Number(plan.price));
    const period = plan.billing_cycle === 1 ? this.text('monthly', 'شهريًا') : this.text('yearly', 'سنويًا');
    const version = new Intl.NumberFormat(this.arabic() ? 'ar-EG' : 'en').format(plan.version);
    const testLabel = plan.is_test ? ' · ' + this.text('Test', 'اختبار') : '';
    return `${this.planName(plan)} · ${price} ${period} · ${this.text('Version', 'النسخة')} ${version}${testLabel}`;
  }
  updateChoice(mode: number, plan: number | null): void {
    const modeChanged = this.mode !== mode;
    this.selectedPlanDetails.set(this.plans().find((item) => item.id === plan) ?? this.selectedPlanDetails());
    this.mode = mode;
    this.selectedPlan = plan;
    this.offerUnavailable.set(plan !== null && !this.selectedOffer() && !this.plansLoading() && !this.planError());
    this.error.set('');
    const url = new URL(location.href);
    url.searchParams.set('mode', String(mode));
    if (plan === null) url.searchParams.delete('plan');
    else url.searchParams.set('plan', String(plan));
    history.replaceState(history.state, '', url);
    if (modeChanged && this.view() === 'join') this.loadPlans(false, 1);
  }
  advance(): void {
    if (this.step() < 3) this.step.update((step) => step + 1);
    else this.submit();
  }

  canRetryApplication(): boolean {
    return this.restoredApplicationAttempt() ||
      this.uncertainApplication === JSON.stringify(this.applicationPayload());
  }

  applicationOfferBlocked(): boolean {
    return this.selectedPlan !== null && !this.canRetryApplication() &&
      (this.plansLoading() || this.planError() || this.offerUnavailable() || !this.selectedOffer());
  }
  clearLookup(): void {
    this.statusResult.set(null);
    this.correctionIdentity.set(null);
    this.correctionChallenge.set(null);
    this.correctionError.set('');
    this.correctionMessage.set(null);
    this.requestedDocuments.set([]);
    this.ownerSetupIdentity.set(null);
    this.lookupHttpStatus.set(null);
  }
  lookup(): void {
    if (this.lookupBusy()) return;
    this.clearLookup();
    this.lookupBusy.set(true);
    const phone = this.verificationPhone.trim()
      .replace(/[٠-٩]/g, digit => String('٠١٢٣٤٥٦٧٨٩'.indexOf(digit)))
      .replace(/[۰-۹]/g, digit => String('۰۱۲۳۴۵۶۷۸۹'.indexOf(digit)));
    const reference = this.reference.trim();
    this.api.applicationStatus(reference, phone).subscribe({
      next: (r) => {
        this.statusResult.set(r.data.status);
        if (r.data.status === 7) this.correctionIdentity.set({ reference, phone });
        if (r.data.status === 5) this.ownerSetupIdentity.set({ reference, phone });
        this.lookupBusy.set(false);
      },
      error: (e: HttpErrorResponse) => {
        this.lookupBusy.set(false);
        this.lookupHttpStatus.set(e.status ?? 0);
      },
    });
  }
  requestCorrection(): void {
    const identity = this.correctionIdentity();
    if (!identity || this.lookupBusy()) return;
    this.lookupBusy.set(true);
    this.correctionError.set('');
    this.api.requestCorrectionCode(identity.reference, identity.phone).subscribe({
      next: (result) => { this.correctionChallenge.set(result.data.challenge_id); this.lookupBusy.set(false); },
      error: () => { this.correctionError.set(this.text('Could not send a code. Try again.', 'تعذر إرسال رمز. حاول مجددًا.')); this.lookupBusy.set(false); },
    });
  }

  loadRequestedDocuments(): void {
    const identity = this.correctionIdentity();
    const challenge = this.correctionChallenge();
    if (!identity || !challenge || !/^\d{6}$/.test(this.correctionCode) || this.lookupBusy()) return;
    this.lookupBusy.set(true);
    this.correctionError.set('');
    this.api.requestedDocuments({ ...identity, challenge_id: challenge, code: this.correctionCode }).subscribe({
      next: (result) => {
        this.requestedDocuments.set(result.data.documents ?? []);
        this.correctionMessage.set(result.data.message ?? null);
        this.proposedMerchantOffer.set(result.data.offer ?? null);
        this.acceptProposedMerchantOffer = false;
        if (!result.data.verified) this.correctionError.set(this.text('Check your verification code.', 'تحقق من رمز التحقق.'));
        this.lookupBusy.set(false);
      },
      error: () => { this.correctionError.set(this.text('Could not load documents.', 'تعذر تحميل المستندات.')); this.lookupBusy.set(false); },
    });
  }

  uploadRequestedDocument(reference: string, event: Event): void {
    const identity = this.correctionIdentity();
    const challenge = this.correctionChallenge();
    const file = (event.target as HTMLInputElement).files?.[0];
    if (!identity || !challenge || !file || this.lookupBusy()) return;
    this.lookupBusy.set(true);
    this.api.uploadRequestedDocument(reference, { ...identity, challenge_id: challenge, code: this.correctionCode }, file).subscribe({
      next: (result) => { this.requestedDocuments.set(result.data); this.lookupBusy.set(false); },
      error: () => { this.correctionError.set(this.text('Could not upload the document.', 'تعذر رفع المستند.')); this.lookupBusy.set(false); },
    });
  }

  submitCorrection(): void {
    const identity = this.correctionIdentity();
    const challenge = this.correctionChallenge();
    if (!identity || !challenge || this.lookupBusy()) return;
    this.lookupBusy.set(true);
    this.correctionError.set('');
    this.api.resubmitApplication({
      ...identity, challenge_id: challenge, code: this.correctionCode.trim(),
      business_name: this.correctionBusiness.trim(), owner_name: this.correctionOwner.trim(),
      email: this.correctionEmail.trim() || null,
      ...(this.acceptProposedMerchantOffer && this.proposedMerchantOffer() ? { accept_offer_id: this.proposedMerchantOffer()!.id } : {}),
    }).subscribe({
      next: (result) => {
        this.statusResult.set(result.data.status);
        this.correctionIdentity.set(null);
        this.correctionChallenge.set(null);
        this.correctionCode = '';
        this.lookupBusy.set(false);
      },
      error: () => { this.correctionError.set(this.text('Check your code and application details.', 'تحقق من الرمز وبيانات الطلب.')); this.lookupBusy.set(false); },
    });
  }

  statusLabel(value: number): string {
    return (
      [
        this.text('Submitted', 'تم التقديم'),
        this.text('Under review', 'قيد المراجعة'),
        this.text('Approved', 'موافق عليه'),
        this.text('Declined', 'مرفوض'),
        this.text('Store created', 'تم إنشاء المتجر'),
        this.text('Application closed', 'الطلب مغلق'),
        this.text('Changes requested', 'التغييرات مطلوبة'),
      ][value - 1] ?? this.text('Contact support', 'تواصل مع الدعم')
    );
  }
  statusExplanation(value: number): string {
    return [
      this.text('We received your store application.', 'استلمنا طلب فتح متجرك.'),
      this.text('Our team is reviewing the business details you submitted.', 'يراجع فريقنا بيانات نشاطك التي أرسلتها.'),
      this.text('We approved your application. Check back here to see when your store is ready.', 'وافق فريقنا على طلبك. ارجع إلى هذه الصفحة لمتابعة تجهيز متجرك.'),
      this.text('Our team reviewed your application and declined the request to open a store.', 'راجع فريقنا طلبك وقرّر عدم الموافقة على فتح المتجر.'),
      this.text('Your store and owner account are ready.', 'أنشأنا متجرك وحساب صاحب المتجر.'),
      this.text('This application is closed. Contact support if you need help.', 'هذا الطلب مغلق. تواصل مع الدعم إذا احتجت إلى مساعدة.'),
      this.text('Verify your phone to update and resubmit your application.', 'تحقق من هاتفك لتحديث طلبك وإعادة إرساله.'),
    ][value - 1] ?? '';
  }
  signIn(): void {
    if (this.authBusy()) return;
    this.authBusy.set(true);
    this.authError.set('');
    this.api.login(this.identity.trim(), this.password).subscribe({
      next: (r) => {
        this.token.set(r.data.token);
        try {
          sessionStorage.setItem(this.storageKey, r.data.token);
        } catch {
          /* Keep the session in memory. */
        }
        this.customer.set(r.data.name);
        this.password = '';
        this.identity = '';
        this.authBusy.set(false);
      },
      error: (e: HttpErrorResponse) => {
        this.authBusy.set(false);
        this.password = '';
        if (e.status === 428) {
          this.authError.set(this.text(
            'Set a password before signing in. Choose Set or reset password below.',
            'عيّن كلمة مرور قبل تسجيل الدخول. اختر تعيين أو إعادة تعيين كلمة المرور أدناه.',
          ));
        } else if (e.status === 429) {
          this.authError.set(this.text('Too many sign-in attempts. Wait a moment and try again.', 'أجريت محاولات دخول كثيرة. انتظر قليلًا ثم حاول مرة أخرى.'));
        } else {
          this.authError.set(this.text(
            'Unable to sign in. Check your details or choose Set or reset password below.',
            'تعذّر تسجيل الدخول. تحقق من بياناتك أو اختر تعيين أو إعادة تعيين كلمة المرور أدناه.',
          ));
        }
      },
    });
  }
  acceptCustomerRegistration(session: CustomerSession): void {
    this.token.set(session.token);
    try {
      sessionStorage.setItem(this.storageKey, session.token);
    } catch {
      /* Keep the session in memory when storage is disabled. */
    }
    this.customer.set(session.name);
    this.password = '';
    this.identity = '';
    this.authError.set('');
  }
  signOut(everywhere = false): void {
    if (this.authBusy()) return;
    this.authBusy.set(true);
    this.api.logout(this.token(), everywhere).subscribe({
      next: () => {
        this.clearSession();
        this.authBusy.set(false);
      },
      error: (e: HttpErrorResponse) => {
        this.authBusy.set(false);
        if (e.status === 401) this.clearSession();
        else
          this.authError.set(
            this.text(
              'Sign-out did not finish. Please retry.',
              'تعذّر إكمال تسجيل الخروج. أعد المحاولة.',
            ),
          );
      },
    });
  }

  showCustomerSessions(page = 1): void {
    if (this.authBusy() || !this.token()) return;
    this.authBusy.set(true);
    this.authError.set('');
    this.api.customerSessions(this.token(), page).subscribe({
      next: (result) => {
        this.sessionPage.set(result);
        this.authBusy.set(false);
      },
      error: (error: HttpErrorResponse) => this.sessionActionFailed(error),
    });
  }

  revokeCustomerSession(id: number): void {
    if (this.authBusy() || !this.token()) return;
    this.authBusy.set(true);
    this.authError.set('');
    this.api.revokeCustomerSession(this.token(), id).subscribe({
      next: (result) => {
        this.authBusy.set(false);
        if (result.data.current) this.clearSession();
        else this.showCustomerSessions();
      },
      error: (error: HttpErrorResponse) => this.sessionActionFailed(error),
    });
  }

  private sessionActionFailed(error: HttpErrorResponse): void {
    this.authBusy.set(false);
    if (error.status === 401) this.clearSession();
    else this.authError.set(this.text('Couldn’t update your sessions. Try again.', 'تعذّر تحديث جلساتك. حاول مجددًا.'));
  }

  private clearSession(): void {
    this.sessionPage.set(null);
    this.customer.set('');
    this.token.set('');
    this.authError.set('');
    try {
      sessionStorage.removeItem(this.storageKey);
    } catch {
      /* Storage may be disabled. */
    }
  }
  private restoreCustomerSession(): void {
    const token = this.token();
    if (!token || this.customer() || this.restoringSession()) return;

    this.restoringSession.set(true);
    this.api.session(token).subscribe({
      next: (r) => {
        if (this.token() === token) this.customer.set(r.data.name);
        this.restoringSession.set(false);
      },
      error: () => {
        if (this.token() === token) this.clearSession();
        this.restoringSession.set(false);
      },
    });
  }
  private updateMetadata(): void {
    const page = this.view();
    const metadata = pageMeta[page][this.language()];
    const origin = document.documentElement.dataset['platformPublicOrigin'] || location.origin;
    document.title = metadata.title + ' | CartJoin';
    const isPublic = indexablePages.includes(page);
    let schema = document.head.querySelector<HTMLScriptElement>('#cartjoin-page-schema');
    if (isPublic) {
      if (!schema) {
        schema = document.createElement('script');
        schema.type = 'application/ld+json';
        schema.id = 'cartjoin-page-schema';
        document.head.append(schema);
      }
      schema.textContent = JSON.stringify(
        publicPageStructuredData(
          metadata.title,
          metadata.description,
          this.language(),
          origin + this.path(page),
        ),
      );
    } else {
      schema?.remove();
    }
    const values = {
      description: metadata.description,
      robots: isPublic ? 'index,follow' : 'noindex,follow',
      'og:title': document.title,
      'og:description': metadata.description,
      'og:url': origin + this.path(page),
      'og:locale': this.arabic() ? 'ar_EG' : 'en_US',
    };
    for (const [key, value] of Object.entries(values)) {
      const attr = key.startsWith('og:') ? 'property' : 'name';
      let element = document.head.querySelector<HTMLMetaElement>(`meta[${attr}="${key}"]`);
      if (!element) {
        element = document.createElement('meta');
        element.setAttribute(attr, key);
        document.head.append(element);
      }
      element.content = value;
    }
    for (const locale of ['en', 'ar', null]) {
      const selector = locale
        ? 'link[rel="alternate"][hreflang="' + locale + '"]'
        : 'link[rel="canonical"]';
      let el = document.head.querySelector<HTMLLinkElement>(selector);
      if (!el) {
        el = document.createElement('link');
        document.head.append(el);
      }
      el.rel = locale ? 'alternate' : 'canonical';
      if (locale) el.hreflang = locale;
      el.href = origin + platformPagePath(locale ?? this.language(), page);
    }
  }
  @HostListener('window:popstate') syncRoute(): void {
    const segments = location.pathname.split('/').filter(Boolean);
    const docs = segments[0] === 'docs';
    if (docs) segments.shift();
    const locale = segments[0];
    if (locale === 'en' || locale === 'ar') this.language.set(segments.shift() as 'en' | 'ar');
    this.applyLanguage();
    const path = docs ? 'workspace' : (segments[0] ?? 'home');
    this.view.set(pages.includes(path as Page) ? (path as Page) : 'home');
    if (this.view() === 'join') {
      const params = new URLSearchParams(location.search);
      const id = Number(params.get('plan'));
      this.selectedPlan = Number.isSafeInteger(id) && id > 0 ? id : null;
      this.mode = params.get('mode') === '2' ? 2 : 1;
      this.offerUnavailable.set(false);
    }
    this.updateMetadata();
    this.loadRouteData();
  }
  private applyLanguage(): void {
    document.documentElement.lang = this.language();
    document.documentElement.dir = this.arabic() ? 'rtl' : 'ltr';
    document.title = this.text(
      'CartJoin — online stores and marketplaces',
      'كارت جوين — متاجر وأسواق إلكترونية',
    );
  }
  path(view: Page): string {
    return platformPagePath(this.language(), view);
  }
  loadPlans(refresh = true, page = this.planPagination()?.current_page ?? 1): void {
    const locale = this.language();
    if (this.planLocale !== locale) {
      this.selectedOfferRequest?.unsubscribe();
      this.selectedOfferLoadingFor = null;
      this.selectedPlanDetails.set(null);
      this.plans.set([]);
      this.planLocale = locale;
    }
    const application = this.view() === 'join';
    const query = { page, search: application ? this.planSearch().trim() : '', marketplace: application && this.mode === 2 };
    const requestKey = JSON.stringify([locale, query]);
    if (!refresh && this.plansLoading() && this.planRequestKey === requestKey) return;
    this.planRequest?.unsubscribe();
    this.planRequestKey = requestKey;
    this.plansLoading.set(true);
    this.planError.set(false);
    this.planRequest = this.api.plans(locale, refresh, query).subscribe({
      next: (r) => {
        this.plans.set(r.items);
        this.planPagination.set(r.pagination);
        this.plansLoading.set(false);
        this.updateOfferAvailability(refresh);
      },
      error: () => {
        this.planRequestKey = undefined;
        this.planError.set(true);
        this.plansLoading.set(false);
      },
    });
  }
  private updateOfferAvailability(refresh: boolean): void {
    const id = this.selectedPlan;
    if (this.view() !== 'join' || id === null) return;
    const onPage = this.plans().find((plan) => plan.id === id);
    if (onPage || id === this.rejectedOfferId || (!refresh && this.selectedOffer())) {
      if (onPage) this.selectedPlanDetails.set(onPage);
      this.offerUnavailable.set(!this.selectedOffer());
      return;
    }
    if (this.selectedOfferLoadingFor === id) return;
    this.selectedOfferRequest?.unsubscribe();
    this.selectedOfferLoadingFor = id;
    this.selectedOfferRequest = this.api.plans(this.language(), false, { id, perPage: 1 }).subscribe({
      next: ({ items }) => {
        this.selectedOfferLoadingFor = null;
        if (this.selectedPlan !== id || this.view() !== 'join') return;
        this.selectedPlanDetails.set(items[0] ?? null);
        this.offerUnavailable.set(!this.selectedOffer());
      },
      error: () => {
        this.selectedOfferLoadingFor = null;
        this.planError.set(true);
      },
    });
  }
  searchPlans(search: string): void {
    this.planSearch.set(search);
    clearTimeout(this.searchTimer);
    this.searchTimer = setTimeout(() => this.loadPlans(false, 1), 250);
  }
  private loadRouteData(planPage = 1): void {
    const view = this.view();
    if (view === 'home' || view === 'plans' || view === 'join') {
      this.loadPlans(false, planPage);
    } else {
      clearTimeout(this.searchTimer);
      this.planRequest?.unsubscribe();
      this.selectedOfferRequest?.unsubscribe();
      this.selectedOfferLoadingFor = null;
      this.planRequestKey = undefined;
      this.plansLoading.set(false);
    }
    this.customerAuthRequest?.unsubscribe();
    if (view === 'account') {
      this.restoreCustomerSession();
      this.refreshCustomerPolicy();
    } else {
      this.customerAuthCapabilities.set(null);
    }
  }

  @HostListener('window:focus')
  @HostListener('document:visibilitychange')
  refreshVisibleCustomerPolicy(): void {
    if (document.visibilityState === 'visible') this.refreshCustomerPolicy();
  }

  private refreshCustomerPolicy(): void {
    if (this.view() !== 'account' || (this.customerAuthRequest && !this.customerAuthRequest.closed)) return;

    this.customerAuthRequest = this.api.customerAuthCapabilities().subscribe({
      next: (capabilities) => this.customerAuthCapabilities.set(capabilities),
      error: (error: HttpErrorResponse) => {
        if (error.status === 404) this.customerAuthCapabilities.set(LEGACY_CUSTOMER_AUTH_CAPABILITIES);
      },
    });
  }
  planName(plan: Plan): string {
    return plan.translations[this.language()]?.name ?? plan.name;
  }
  choosePlan(plan: Plan): void {
    this.mode = plan.marketplace_enabled ? 2 : 1;
    this.selectedPlan = plan.id;
    this.selectedPlanDetails.set(plan);
    this.offerUnavailable.set(false);
    this.step.set(1);
    this.submitted.set(false);
    this.receipt.set('');
    this.navigate('join');
  }
  submit(): void {
    if (this.busy() || this.submitted()) return;
    if (this.applicationOfferBlocked()) return;
    this.busy.set(true);
    this.error.set('');
    const payload = this.applicationPayload();
    const serialized = JSON.stringify(payload);
    if (this.lastApplicationPayload && this.lastApplicationPayload !== serialized)
      this.applicationKey = crypto.randomUUID();
    this.lastApplicationPayload = serialized;
    this.rememberPendingApplicationKey(this.applicationKey);
    this.api.apply({ ...payload, idempotency_key: this.applicationKey }).subscribe({
      next: (r) => {
        this.uncertainApplication = '';
        this.restoredApplicationAttempt.set(false);
        this.rememberPendingApplicationKey(null);
        this.receipt.set(r.data.reference);
        this.submitted.set(true);
        this.busy.set(false);
      },
      error: (response: HttpErrorResponse) => {
        this.busy.set(false);
        if (response.status === 422 && response.error?.errors?.idempotency_key) {
          this.restoredApplicationAttempt.set(true);
          this.lastApplicationPayload = '';
          this.error.set(this.text(
            'This attempt already used different details. Re-enter the original details to recover the reference.',
            'استُخدمت بيانات مختلفة في هذه المحاولة. أعد إدخال البيانات الأصلية لاستعادة الرقم المرجعي.',
          ));
          return;
        }
        if (response.status === 422 && response.error?.errors?.code === 'offer_unavailable') {
          this.uncertainApplication = '';
          this.restoredApplicationAttempt.set(false);
          this.rememberPendingApplicationKey(null);
          this.rejectedOfferId = payload.plan_id ?? null;
          this.offerUnavailable.set(true);
          this.step.set(2);
          this.loadPlans();
          return;
        }
        if (!response.status || response.status === 408 || response.status >= 500) {
          this.uncertainApplication = serialized;
        } else if (response.status !== 429 || this.uncertainApplication !== serialized) {
          this.uncertainApplication = '';
        }
        this.error.set(
          this.text(
            'Your application couldn’t be sent. Your details are still here. Try submitting again.',
            'تعذّر إرسال طلبك. ما زالت بياناتك موجودة هنا، ويمكنك إعادة الإرسال.',
          ),
        );
      },
    });
  }

  startAnotherApplication(): void {
    if (this.busy()) return;
    this.applicationKey = crypto.randomUUID();
    this.lastApplicationPayload = '';
    this.uncertainApplication = '';
    this.error.set('');
    this.restoredApplicationAttempt.set(false);
    this.rememberPendingApplicationKey(null);
  }

  private readPendingApplicationKey(): string | null {
    try {
      const key = sessionStorage.getItem(APPLICATION_RETRY_KEY);
      return key && /^[a-f\d-]{36}$/i.test(key) ? key : null;
    } catch {
      return null;
    }
  }

  private rememberPendingApplicationKey(key: string | null): void {
    try {
      if (key) sessionStorage.setItem(APPLICATION_RETRY_KEY, key);
      else sessionStorage.removeItem(APPLICATION_RETRY_KEY);
    } catch {
      /* The current page can still retry with its in-memory key. */
    }
  }

  private applicationPayload(): Omit<ApplicationPayload, 'idempotency_key'> {
    return {
      business_name: this.businessName.trim(),
      owner_name: this.ownerName.trim(),
      phone: this.phone.trim(),
      ...(this.email.trim() ? { email: this.email.trim() } : {}),
      requested_mode: this.mode,
      ...(this.selectedPlan !== null ? { plan_id: this.selectedPlan } : {}),
    };
  }
  text(en: string, ar: string): string {
    return this.arabic() ? ar : en;
  }
  switchLanguage(): void {
    this.language.update((v) => (v === 'en' ? 'ar' : 'en'));
    this.applyLanguage();
    history.replaceState({}, '', this.path(this.view()) + location.search + location.hash);
    this.updateMetadata();
    this.loadRouteData(this.planPagination()?.current_page);
  }
  navigate(view: Page): void {
    this.menuOpen.set(false);
    this.view.set(view);
    history.pushState({}, '', this.path(view));
    if (view === 'join') this.updateChoice(this.mode, this.selectedPlan);
    this.updateMetadata();
    this.loadRouteData();
    window.scrollTo({ top: 0, behavior: 'smooth' });
  }
  openMode(mode: 1 | 2): void {
    this.updateChoice(mode, null);
    this.navigate('join');
    history.replaceState({}, '', this.path('join') + '?mode=' + mode);
  }
}
