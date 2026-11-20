import { AppImageComponent } from '@cartjoin/dashboard-core/image';
import { Component, computed, effect, inject, input, signal } from '@angular/core';
import inventory from './tour-inventory.json';
import imageMap from './tour-images.json';
import { screenImageDimensions, screenImageSources } from './screen-image-dimensions';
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
  imageEn?: string;
  imageAr?: string;
};
type Capture = { en?: string; ar?: string };
const features = inventory as Feature[];
const captures = imageMap as Record<string, Capture>;
const roles = [
  {
    id: 'tenant',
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
  imports: [AppImageComponent, ScreenWalkthrough, TourMedia],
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
  readonly allFeatures = computed(() => features.filter((f) => f.role === this.role().id));
  readonly allGuides = computed(() => walkthroughs.filter((w) => w.roles.includes(this.role().doc)));
  readonly firstGuide = computed(
    () => this.allGuides().find((g) => g.id === this.role().start)?.id ?? this.allGuides()[0]?.id ?? '',
  );
  readonly isDirectory = computed(() => ['features', 'screen'].includes(this.parts()[2]));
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
    return (this.lang() === 'ar' ? exact?.ar || f.imageAr : exact?.en || f.imageEn) ?? '';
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
    if (this.currentGuide()) return '';
    if (this.currentFeature()) return this.featureImage() ? '' : (this.relevantGuide()?.id ?? '');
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
  readonly englishPoster = computed(
    () => !this.featureImage() && posterInEnglish(this.posterStep(), this.lang()),
  );
  readonly leadTitle = computed(
    () => this.allGuides().find((g) => g.id === this.firstGuide())?.[this.lang()] ?? '',
  );
  readonly groups = computed(() => [
    ...new Map(this.allFeatures().map((f) => [f.group, { en: f.group, ar: f.groupAr }])).values(),
  ]);
  readonly featureResults = computed(() =>
    this.allFeatures().filter(
      (f) =>
        (!this.group() || this.group() === f.group) &&
        this.matches(f.en, f.ar, f.group, f.groupAr, f.description, f.descriptionAr),
    ),
  );
  readonly guideResults = computed(() => this.allGuides().filter((g) => this.matches(g.en, g.ar)));
  readonly resultsCount = computed(() =>
    this.isDirectory() ? this.featureResults().length : this.guideResults().length,
  );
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
    return Intl.NumberFormat(this.lang() === 'ar' ? 'ar-EG' : 'en-GB').format(n);
  }
  link(mode = '', id = '', role: string = this.role().id) {
    return '/' + this.lang() + '/workspace#guides/' + [role, mode, id].filter(Boolean).join('/');
  }
  quick() {
    return '/' + this.lang() + '/workspace#catalog';
  }
  featuresIn(group: string) {
    return this.featureResults().filter((f) => f.group === group);
  }
  clear() {
    this.group.set('');
    this.search.set('');
  }
  private matches(...fields: string[]) {
    const words = normalize(this.search()).trim().split(/\s+/);
    const haystack = normalize(fields.join(' '));
    return words.every((w) => haystack.includes(w));
  }
}
