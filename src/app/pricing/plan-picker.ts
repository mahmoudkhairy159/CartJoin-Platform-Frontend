import { CUSTOM_ELEMENTS_SCHEMA, Component, computed, input, output, signal } from '@angular/core';
import { Plan } from '../platform-api';
@Component({
  schemas: [CUSTOM_ELEMENTS_SCHEMA],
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
  readonly cycle = signal<1 | 2>(new URLSearchParams(location.search).get('cycle') === 'year' ? 2 : 1);
  readonly currency = signal('');
  readonly currencies = computed(() => {
    const candidates =
      this.cycle() === 2 ? this.plans() : this.plans().filter((plan) => plan.billing_cycle === 1);
    return [...new Set(candidates.map((plan) => plan.currency_code))].sort();
  });
  readonly activeCurrency = computed(() => {
    const available = this.currencies();
    if (available.includes(this.currency())) return this.currency();
    const publishedCurrencies = this.plans()
      .filter((plan) => plan.billing_cycle === this.cycle())
      .map((plan) => plan.currency_code);
    return available.find((code) => publishedCurrencies.includes(code)) ?? available[0];
  });
  readonly offersInCurrency = computed(() =>
    this.plans().filter((plan) => plan.currency_code === this.activeCurrency()),
  );
  readonly annualEstimate = computed(
    () =>
      this.cycle() === 2 &&
      this.offersInCurrency().some((plan) => plan.billing_cycle === 1) &&
      !this.offersInCurrency().some((plan) => plan.billing_cycle === 2),
  );
  readonly visible = computed(() => {
    const billingCycle = this.annualEstimate() ? 1 : this.cycle();
    return this.offersInCurrency()
      .filter((plan) => plan.billing_cycle === billingCycle)
      .sort(
        (a, b) =>
          Number(a.marketplace_enabled) - Number(b.marketplace_enabled) ||
          Number(a.price) - Number(b.price),
      );
  });
  readonly allTest = computed(() => this.visible().length > 0 && this.visible().every((p) => p.is_test));
  t(en: string, ar: string) {
    return this.lang() === 'ar' ? ar : en;
  }
  localNumber(n: number) {
    return new Intl.NumberFormat(this.lang() === 'ar' ? 'ar-EG' : 'en-GB').format(n);
  }
  trialDuration(days: number): string {
    return new Intl.NumberFormat(this.lang() === 'ar' ? 'ar-EG' : 'en', {
      style: 'unit', unit: 'day', unitDisplay: 'long'
    }).format(days);
  }
  applicationLabel(plan: Plan): string {
    if (this.annualEstimate()) return this.t('Apply for the monthly plan', 'اطلب الاشتراك الشهري');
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
  setCycle(cycle: 1 | 2): void {
    this.cycle.set(cycle);
    const url = new URL(location.href);
    if (cycle === 2) url.searchParams.set('cycle', 'year');
    else url.searchParams.delete('cycle');
    history.replaceState(history.state, '', url);
  }
  price(plan: Plan, months = 1) {
    const [whole, decimal = ''] = plan.price.split('.');
    const cents = (Number(whole) * 100 + Number(decimal.padEnd(2, '0'))) * months;
    return new Intl.NumberFormat(this.lang() === 'ar' ? 'ar-EG' : 'en-GB', {
      minimumFractionDigits: cents % 100 === 0 ? 0 : 2,
      maximumFractionDigits: 2,
    }).format(cents / 100);
  }
  limit(n: number | null) {
    return n === null ? this.t('Unlimited', 'بلا حد') : this.localNumber(n);
  }
  tour(id: string) {
    return '/' + this.lang() + '/workspace#' + id;
  }
}
