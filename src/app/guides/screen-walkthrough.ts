import { AppImageComponent } from '@cartjoin/dashboard-core/image';
import { SkeletonComponent } from '@cartjoin/dashboard-core/skeleton';
import { NgTemplateOutlet } from '@angular/common';
import { Component, computed, effect, inject, input, signal } from '@angular/core';
import manifest from './screen-walkthroughs.json';
import { Step, TourData, TourDocuments } from './tour-documents';
import { TourMedia } from './tour-media';
import { screenImageSources } from './screen-image-dimensions';

type Locale = 'en' | 'ar';
export const walkthroughs: { id: string; en: string; ar: string; roles: string[] }[] = manifest;

const surfaceLabels = {
  tenant: { en: 'Merchant dashboard', ar: 'لوحة التاجر' },
  vendor: { en: 'Seller portal', ar: 'بوابة البائع' },
  customer: { en: 'Customer storefront', ar: 'واجهة المتجر' },
  admin: { en: 'Platform operations', ar: 'إدارة المنصة' },
  platform: { en: 'Public platform', ar: 'واجهة المنصة العامة' },
} as const;
export function screenRole(step: Step): keyof typeof surfaceLabels | undefined {
  const prefix = step.image.split('-')[0];
  if (['guest', 'discovery', 'checkout'].includes(prefix)) return 'customer';
  return Object.hasOwn(surfaceLabels, prefix) ? (prefix as keyof typeof surfaceLabels) : undefined;
}

export function guidePoster(step: Step | undefined, lang: Locale) {
  if (!step) return '';
  return '/guided-screens/' + (lang === 'ar' && step.imageAr ? step.imageAr : step.image);
}
export function posterInEnglish(step: Step | undefined, lang: Locale) {
  return lang === 'ar' && !!step && !step.imageAr && !/-ar\.(png|jpg|webp)$/i.test(step.image);
}

@Component({
  selector: 'cj-screen-walkthrough',
  imports: [AppImageComponent, SkeletonComponent, NgTemplateOutlet, TourMedia],
  templateUrl: './screen-walkthrough.html',
  styleUrl: './screen-walkthrough.scss',
})
export class ScreenWalkthrough {
  private readonly documents = inject(TourDocuments);
  readonly lang = input<Locale>('en');
  readonly tourId = input.required<string>();
  readonly entryRole = input('');
  readonly embedded = input(false);
  readonly returnUrl = input<string>('');
  readonly choice = computed(() => walkthroughs.find((tour) => tour.id === this.tourId()));
  readonly data = signal<TourData | null>(null);
  readonly failed = signal(false);
  readonly enlarged = signal(false);
  readonly index = signal(0);
  readonly finished = signal(false);
  readonly attempts = signal(0);
  readonly increment = (n: number) => n + 1;
  readonly step = computed(() => this.data()?.steps[this.index()]);
  readonly poster = computed(() => guidePoster(this.data()?.steps[0], this.lang()));
  readonly posterInEnglish = computed(() => posterInEnglish(this.data()?.steps[0], this.lang()));
  private readonly multipleRoles = computed(() =>
    new Set(this.data()?.steps.map(screenRole).filter(Boolean)).size > 1,
  );
  private readonly formatter = computed(() => new Intl.NumberFormat(this.lang() === 'ar' ? 'ar-EG' : 'en'));
  readonly surface = computed(() => {
    const current = this.step();
    if (!current || !this.multipleRoles()) return '';
    const role = screenRole(current);
    return role ? surfaceLabels[role][this.lang()] : '';
  });
  readonly image = computed(() => {
    const s = this.step();
    return s ? this.imageFor(s) : '';
  });
  readonly size = computed(() => this.data()?.sizes[this.image()]);
  readonly imageSources = computed(() =>
    this.size() ? screenImageSources('/guided-screens/' + this.image(), this.size()!.width) : [],
  );
  readonly focus = computed(() => {
    const s = this.step();
    return s ? this.focusFor(s) : [0, 0, 0, 0];
  });
  readonly markers = computed(() =>
    (this.data()?.steps ?? [])
      .map((s, i) => ({ s, i, focus: this.focusFor(s) }))
      .filter((m) => this.imageFor(m.s) === this.image()),
  );
  readonly screenshotLanguage = computed(() =>
    /-ar\.(png|jpg|webp)$/i.test(this.image()) || (this.lang() === 'ar' && !!this.step()?.imageAr)
      ? 'ar'
      : 'en',
  );

  constructor() {
    effect((onCleanup) => {
      const choice = this.choice();
      const requestedRole = this.entryRole();
      this.attempts();
      this.data.set(null);
      this.failed.set(!choice);
      this.index.set(0);
      this.finished.set(false);
      this.enlarged.set(false);
      if (!choice) return;
      const accept = (data: TourData) => {
        const first = data.steps.findIndex((step) => screenRole(step) === requestedRole);
        this.index.set(Math.max(0, first));
        this.data.set(data);
      };
      const request = this.documents.read(choice.id).subscribe({
        next: accept,
        error: () => this.failed.set(true),
      });
      onCleanup(() => request.unsubscribe());
    });
  }
  t(en: string, ar: string) {
    return this.lang() === 'ar' ? ar : en;
  }
  stepCount(n: number): string {
    if (this.lang() === 'en') return n === 1 ? '1 step' : this.number(n) + ' steps';
    if (n === 1) return 'خطوة واحدة';
    if (n === 2) return 'خطوتان';
    const few = new Intl.PluralRules('ar').select(n) === 'few';
    return this.number(n) + (few ? ' خطوات' : ' خطوة');
  }
  number(n: number) {
    return this.formatter().format(n);
  }
  imageFor(step: Step) {
    return this.lang() === 'ar' && step.imageAr ? step.imageAr : step.image;
  }
  focusFor(step: Step) {
    return this.lang() === 'ar' && step.focusAr ? step.focusAr : step.focus;
  }
  atEnd() {
    return this.index() === (this.data()?.steps.length ?? 0) - 1;
  }
  select(i: number) {
    if (i < 0 || i >= (this.data()?.steps.length ?? 0)) return;
    this.finished.set(false);
    this.index.set(i);
  }
  advance(dialog?: HTMLDialogElement) {
    if (this.atEnd()) {
      dialog?.close();
      this.finished.set(true);
    } else this.select(this.index() + 1);
  }
}
