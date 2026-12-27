import { CUSTOM_ELEMENTS_SCHEMA, Component, computed, input, output, signal } from '@angular/core';
import { SkeletonComponent } from '@cartjoin/dashboard-core/skeleton';
import type { Plan, PlanFeature } from '../platform-api';

type BillingCycle = Plan['billing_cycle'];

interface OfferGroup {
  key: string;
  monthly?: Plan;
  annual?: Plan;
}

@Component({
  schemas: [CUSTOM_ELEMENTS_SCHEMA],
  imports: [SkeletonComponent],
  selector: 'cj-plan-picker',
  templateUrl: './plan-picker.html',
  styleUrl: './plan-picker.scss',
})
export class PlanPicker {
  readonly standalone = input(false);
  readonly lang = input<'en' | 'ar'>('en');
  readonly plans = input<Plan[]>([]);
  readonly loading = input(false);
  readonly error = input(false);
  readonly chosen = output<Plan>();
  readonly retry = output<void>();
  private readonly preferredCycle = signal(this.requestedCycle());
  readonly currency = signal('');
  readonly currencies = computed(() => [...new Set(this.plans().map((plan) => plan.currency_code))].sort());
  readonly activeCurrency = computed(() => {
    const available = this.currencies();
    if (available.includes(this.currency())) return this.currency();
    return available.includes('EGP') ? 'EGP' : available[0];
  });
  private readonly offersInCurrency = computed(() =>
    this.plans().filter((plan) => plan.currency_code === this.activeCurrency()),
  );
  readonly cycle = computed<BillingCycle>(
    () => this.preferredCycle() ?? (this.offersInCurrency().some((plan) => plan.billing_cycle === 1) ? 1 : 2),
  );
  readonly cards = computed(() => {
    const families = new Map<string, Plan[]>();
    const offers = [...this.offersInCurrency()].sort(
      (a, b) => Number(a.is_test) - Number(b.is_test) ||
        Number(a.marketplace_enabled) - Number(b.marketplace_enabled) || b.version - a.version,
    );
    for (const plan of offers) {
      const family = plan.package_key ?? `offer-${plan.id}`;
      const key = `${family}-${plan.is_test}`;
      const members = families.get(key) ?? [];
      members.push(plan);
      families.set(key, members);
    }

    const groups = Array.from(families, ([key, members]): OfferGroup[] => {
      const monthly = members.filter((plan) => plan.billing_cycle === 1);
      const annual = members.filter((plan) => plan.billing_cycle === 2);
      if (monthly.length <= 1 && annual.length <= 1) {
        return [{ key, monthly: monthly[0], annual: annual[0] }];
      }
      return members.map((plan) => plan.billing_cycle === 1
        ? { key: `offer-${plan.id}`, monthly: plan }
        : { key: `offer-${plan.id}`, annual: plan });
    }).flat();

    return groups.map((group) => {
      const selected = this.cycle() === 1 ? group.monthly : group.annual;
      const alternative = this.cycle() === 1 ? group.annual : group.monthly;
      return { ...group, selected, alternative };
    });
  });
  readonly availableOffers = computed(() => this.cards().flatMap((card) => card.selected ? [card.selected] : []));
  readonly features = computed(() => {
    const features = new Map<string, PlanFeature>();
    for (const plan of this.availableOffers()) {
      for (const feature of plan.feature_details ?? []) features.set(feature.key, feature);
    }
    return [...features.values()];
  });

  t(en: string, ar: string) {
    return this.lang() === 'ar' ? ar : en;
  }
  private readonly locale = computed(() => this.lang() === 'ar' ? 'ar-EG' : 'en-GB');
  private readonly numberFormatter = computed(() => new Intl.NumberFormat(this.locale()));
  private readonly durationFormatter = computed(() => new Intl.NumberFormat(this.locale(), {
    style: 'unit', unit: 'day', unitDisplay: 'long',
  }));
  private readonly decimalFormats = new Map<string, Intl.NumberFormat>();

  localNumber(n: number) {
    return this.numberFormatter().format(n);
  }
  trialDuration(days: number): string {
    return this.durationFormatter().format(days);
  }
  applicationLabel(plan: Plan): string {
    const name = plan.translations[this.lang()]?.name || plan.name;
    return this.t('Choose ' + name, 'اختر باقة ' + name);
  }
  applicationUrl(plan: Plan): string {
    return '/' + this.lang() + '/join?mode=' + (plan.marketplace_enabled ? 2 : 1) + '&plan=' + plan.id;
  }
  choose(event: MouseEvent, plan: Plan): void {
    if (event.button !== 0 || event.ctrlKey || event.metaKey || event.altKey || event.shiftKey) return;
    event.preventDefault();
    this.chosen.emit(plan);
  }
  private requestedCycle(): BillingCycle | null {
    const cadence = new URLSearchParams(location.search).get('cycle');
    return cadence === 'year' ? 2 : cadence === 'month' ? 1 : null;
  }

  setCycle(cycle: BillingCycle): void {
    this.preferredCycle.set(cycle);
    const url = new URL(location.href);
    url.searchParams.set('cycle', cycle === 2 ? 'year' : 'month');
    history.replaceState(history.state, '', url);
  }

  private readonly currencyDigits = new Map<string, number>();

  private minorDigits(currency: string): number {
    const cached = this.currencyDigits.get(currency);
    if (cached !== undefined) return cached;
    let digits = 2;
    try {
      digits = new Intl.NumberFormat('en', { style: 'currency', currency }).resolvedOptions()
        .maximumFractionDigits ?? 2;
    } catch {
      digits = 2;
    }
    this.currencyDigits.set(currency, digits);
    return digits;
  }

  private minorUnits(plan: Plan): number {
    const digits = this.minorDigits(plan.currency_code);
    const [whole, fraction = ''] = (plan.checkout_price ?? plan.price).split('.');
    return Number(whole) * 10 ** digits + Number(fraction.padEnd(digits, '0').slice(0, digits));
  }

  private amount(minor: number, digits: number): string {
    const scale = 10 ** digits;
    if (minor % scale === 0) return this.localNumber(minor / scale);
    const key = this.locale() + digits;
    let format = this.decimalFormats.get(key);
    if (!format) {
      format = new Intl.NumberFormat(this.locale(), {
        minimumFractionDigits: digits,
        maximumFractionDigits: digits,
      });
      this.decimalFormats.set(key, format);
    }
    return format.format(minor / scale);
  }

  price(plan: Plan): string {
    return this.amount(this.minorUnits(plan), this.minorDigits(plan.currency_code));
  }
  currencyLabel(code: string): string {
    return this.lang() === 'ar' && code === 'EGP' ? 'ج.م' : code;
  }
  sellerLimit(count: number | null): string {
    return count === 0 ? this.t('Your products only', 'منتجاتك فقط') : this.limit(count);
  }

  monthlyEquivalent(plan: Plan): string {
    return this.amount(Math.round(this.minorUnits(plan) / 12), this.minorDigits(plan.currency_code));
  }

  annualSavings(group: OfferGroup): string | null {
    const { monthly, annual } = group;
    if (!monthly || !annual || !monthly.feature_keys || !annual.feature_keys ||
        monthly.marketplace_enabled !== annual.marketplace_enabled ||
        monthly.trial_days !== annual.trial_days || monthly.grace_days !== annual.grace_days ||
        monthly.max_products !== annual.max_products || monthly.max_staff !== annual.max_staff ||
        monthly.max_vendors !== annual.max_vendors || (monthly.max_branches ?? null) !== (annual.max_branches ?? null) ||
        (monthly.max_orders ?? null) !== (annual.max_orders ?? null) ||
        monthly.feature_keys.length !== annual.feature_keys.length ||
        !monthly.feature_keys.every((key) => this.includesFeature(annual, key))) return null;

    const savings = this.minorUnits(monthly) * 12 - this.minorUnits(annual);
    return savings > 0 ? this.amount(savings, this.minorDigits(monthly.currency_code)) : null;
  }

  private readonly featureKeys = new WeakMap<Plan, Set<string>>();

  includesFeature(plan: Plan, key: string): boolean {
    let keys = this.featureKeys.get(plan);
    if (!keys) {
      keys = new Set(plan.feature_keys ?? plan.feature_details?.map((feature) => feature.key));
      this.featureKeys.set(plan, keys);
    }
    return keys.has(key);
  }
  limit(n: number | null) {
    return n === null ? this.t('Unlimited', 'بلا حد') : this.localNumber(n);
  }
  tour(id: string) {
    return '/docs/' + this.lang() + '#' + id;
  }
}
