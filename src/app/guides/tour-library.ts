import { AppImageComponent } from '@cartjoin/dashboard-core/image';
import { NgTemplateOutlet } from '@angular/common';
import { Component, computed, effect, inject, input, resource, signal } from '@angular/core';
import imageMap from './tour-images.json';
import { screenImageDimensions } from './screen-image-dimensions';
import { screenImageSources } from './screen-image-sources';
import {
  ScreenWalkthrough,
  guidePoster,
  posterInEnglish,
  screenRole,
  walkthroughs,
} from './screen-walkthrough';
import { TourData, TourDocuments } from './tour-documents';
import { TourMedia } from './tour-media';

type Role = 'tenant' | 'vendor' | 'user' | 'admin';
type Feature = {
  id: string;
  role: Role;
  en: string;
  ar: string;
  group: string;
  groupAr: string;
  path: string;
  description: string;
  descriptionAr: string;
  area?: string;
};
type Capture = { en?: string; ar?: string };
const captures = imageMap as Record<string, Capture>;
// Landing pages show a count without fetching every description. Tests compare
// these badges with the canonical inventory for all four roles.
const roles = [
  {
    id: 'tenant',
    featureCount: 96,
    en: 'Merchant dashboard',
    ar: 'لوحة التاجر',
    lead: 'What needs your attention today?',
    leadAr: 'ما الذي يحتاج إلى متابعتك اليوم؟',
    desc: 'Check which products are running low, which orders need packing and which customers are waiting for a return.',
    descAr:
      'اعرف أي المنتجات أوشك على النفاد، وأي الطلبات يحتاج إلى تجهيز، ومن ينتظر ردّك على طلب إرجاع.',
    start: 'tenant',
    doc: 'tenant',
  },
  {
    id: 'user',
    featureCount: 30,
    en: 'Customer storefront',
    ar: 'واجهة المتجر',
    lead: 'See your store the way shoppers do.',
    leadAr: 'شاهد متجرك بعيون عملائك.',
    desc: 'Find a product, pick a size or color and place an order. Come back to track the delivery or ask for a return.',
    descAr:
      'ابحث عن منتج، واختر المقاس أو اللون، ثم أتمّ الطلب. يمكنك العودة لمتابعة التوصيل أو طلب الإرجاع.',
    start: 'customer-discover',
    doc: 'customer',
  },
  {
    id: 'vendor',
    featureCount: 47,
    en: 'Seller portal',
    ar: 'بوابة البائع',
    lead: 'What did you sell, and how much did you earn?',
    leadAr: 'ماذا بعت، وكم بلغت مستحقاتك؟',
    desc: 'See how a seller lists products for approval, prepares their share of an order and checks what’s owed after commission.',
    descAr:
      'تعرّف على طريقة عرض منتجاتك للموافقة، وتجهيز الأصناف المطلوبة منك، ومعرفة مستحقاتك بعد خصم العمولة.',
    start: 'vendor-offers',
    doc: 'vendor',
  },
  {
    id: 'admin',
    featureCount: 81,
    en: 'Platform operations',
    ar: 'إدارة المنصة',
    lead: 'How does CartJoin look after your store?',
    leadAr: 'كيف يتابع فريق كارت جوين شؤون متجرك؟',
    desc: 'See how the CartJoin team reviews new stores, publishes subscription plans and follows up on issues reported by merchants.',
    descAr:
      'اطّلع على الخطوات التي يتبعها فريق كارت جوين لمراجعة طلبات المتاجر الجديدة، ونشر الباقات، ومتابعة المشكلات التي يبلغ عنها التجار.',
    start: 'admin-priority',
    doc: 'admin',
  },
] as const;
function normalize(value: string) {
  return value
    .toLocaleLowerCase()
    .normalize('NFKD')
    .replace(/[\u0300-\u036f\u064b-\u065f]/g, '')
    .replace(/[أإآ]/g, 'ا')
    .replace(/ـ/g, '');
}
@Component({
  selector: 'cj-tour-library',
  imports: [AppImageComponent, NgTemplateOutlet, ScreenWalkthrough, TourMedia],
  templateUrl: './tour-library.html',
  styleUrl: './tour-library.scss',
})
export class TourLibrary {
  private readonly documents = inject(TourDocuments);
  readonly lang = input<'en' | 'ar'>('en');
  readonly hash = input('guides');
  readonly roles = roles;
  readonly search = signal('');
  readonly group = signal('');
  readonly parts = computed(() => this.hash().split('/'));
  readonly role = computed(() => roles.find((r) => r.id === this.parts()[1]) ?? roles[0]);
  readonly isDirectory = computed(() => ['features', 'screen'].includes(this.parts()[2]));
  readonly inventory = resource({
    params: () => this.isDirectory() ? true : undefined,
    loader: async () => (await import('./tour-inventory.json')).default as Feature[],
  });
  readonly allFeatures = computed(() =>
    this.inventory.hasValue() ? this.inventory.value().filter((f) => f.role === this.role().id) : [],
  );
  readonly allGuides = computed(() => walkthroughs.filter((w) => w.roles.includes(this.role().doc)));
  readonly firstGuide = computed(
    () => this.allGuides().find((g) => g.id === this.role().start)?.id ?? this.allGuides()[0]?.id ?? '',
  );
  readonly currentFeature = computed(() =>
    this.parts()[2] === 'screen' ? this.allFeatures().find((f) => f.id === this.parts()[3]) : undefined,
  );
  readonly currentGuide = computed(() =>
    this.parts()[2] === 'walk' ? this.allGuides().find((g) => g.id === this.parts()[3]) : undefined,
  );
  readonly featureImage = computed(() => {
    const f = this.currentFeature();
    if (!f) return '';
    const exact =
      captures[f.role + ':' + f.path] ?? captures[f.role + ':/' + f.path.replace(/^\/+/, '')];
    return exact?.[this.lang()] ?? '';
  });
  readonly featureImageDimensions = computed(() => screenImageDimensions(this.featureImage()));
  readonly featureImageSources = computed(() =>
    screenImageSources(this.featureImage(), this.featureImageDimensions().width),
  );
  readonly relevantGuide = computed(() => {
    const f = this.currentFeature();
    if (!f) return undefined;
    return (
      this.allGuides().find((g) => g.id === 'feature-' + f.area) ??
      this.allGuides().find((g) => g.id === f.area) ??
      (f.area === 'subscriptions' && f.role === 'admin'
        ? this.allGuides().find((g) => g.id === 'feature-merchant-onboarding')
        : undefined)
    );
  });
  readonly posterGuide = computed(() => {
    if (this.currentGuide() || (this.parts()[2] === 'screen' && !this.inventory.hasValue())) return '';
    if (this.currentFeature()) return this.featureImage() ? '' : (this.relevantGuide()?.id ?? '');
    if (this.role().id === 'user' && captures['user:/shop']?.[this.lang()]) return '';
    return this.firstGuide();
  });
  private readonly posterData = signal<{ id: string; data: TourData } | null>(null);
  readonly posterStep = computed(() => {
    const current = this.posterData();
    if (!current || current.id !== this.posterGuide()) return undefined;
    const steps = current.data.steps;
    return (
      (this.currentFeature() ? steps.find((s) => screenRole(s) === this.role().doc) : undefined) ??
      steps[0]
    );
  });
  readonly poster = computed(() => this.featureImage() || guidePoster(this.posterStep(), this.lang()));
  readonly leadPoster = computed(() =>
    this.role().id === 'user' ? captures['user:/shop']?.[this.lang()] || this.poster() : this.poster(),
  );
  readonly leadPosterSize = computed(() => {
    const poster = this.leadPoster();
    return poster.startsWith('/guided-screens/')
      ? this.posterData()?.data.sizes[poster.slice('/guided-screens/'.length)] ?? screenImageDimensions(poster)
      : screenImageDimensions(poster);
  });
  readonly englishPoster = computed(
    () => !this.featureImage() && posterInEnglish(this.posterStep(), this.lang()),
  );
  readonly leadTitle = computed(
    () => this.allGuides().find((g) => g.id === this.firstGuide())?.[this.lang()] ?? '',
  );
  readonly groups = computed(() => [
    ...new Map(this.allFeatures().map((f) => [f.group, { en: f.group, ar: f.groupAr }])).values(),
  ]);
  private readonly terms = computed(() => normalize(this.search()).trim().split(/\s+/).filter(Boolean));
  private readonly featureIndex = computed(() =>
    this.allFeatures().map((feature) => ({
      feature,
      text: normalize([feature.en, feature.ar, feature.group, feature.groupAr, feature.description, feature.descriptionAr].join(' ')),
    })),
  );
  readonly featureGroups = computed(() => {
    const result = new Map<string, Feature[]>();
    const selected = this.group();
    const terms = this.terms();
    for (const { feature, text } of this.featureIndex()) {
      if (selected && feature.group !== selected) continue;
      if (!terms.every((word) => text.includes(word))) continue;
      const group = result.get(feature.group);
      if (group) group.push(feature);
      else result.set(feature.group, [feature]);
    }
    return result;
  });
  private readonly guideIndex = computed(() =>
    this.allGuides().map((guide) => ({ guide, text: normalize(guide.en + ' ' + guide.ar) })),
  );
  readonly guideResults = computed(() => {
    const terms = this.terms();
    if (!terms.length) return this.allGuides();
    return this.guideIndex().filter(({ text }) => terms.every((word) => text.includes(word))).map(({ guide }) => guide);
  });
  private readonly number = computed(() => new Intl.NumberFormat(this.lang() === 'ar' ? 'ar-EG' : 'en-GB'));
  constructor() {
    effect(() => {
      this.role();
      this.isDirectory();
      this.search.set('');
      this.group.set('');
    });
    effect((onCleanup) => {
      const id = this.posterGuide();
      if (!id) return;
      const request = this.documents.read(id).subscribe({
        next: (data) => this.posterData.set({ id, data }),
        error: () => {
          /* Native playback remains available without its cover image. */
        },
      });
      onCleanup(() => request.unsubscribe());
    });
  }
  t(en: string, ar: string) {
    return this.lang() === 'ar' ? ar : en;
  }
  count(n: number) {
    return this.number().format(n);
  }
  link(mode = '', id = '', role: string = this.role().id) {
    return '/docs/' + this.lang() + '#guides/' + [role, mode, id].filter(Boolean).join('/');
  }
  quick() {
    return '/docs/' + this.lang() + '#catalog';
  }
  reload() {
    location.reload();
  }
  clear() {
    this.group.set('');
    this.search.set('');
  }
}
