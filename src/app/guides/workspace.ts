import { TourLibrary } from './tour-library';
import { SkeletonComponent } from '@cartjoin/dashboard-core/skeleton';
import { Component, CUSTOM_ELEMENTS_SCHEMA, computed, HostListener, input, signal } from '@angular/core';
import { chapters, chapterFromHash } from './workspace-chapters';
import { ProductPreview } from '../product-demo/product-preview';
import { productViews, type LiveRole } from '../product-demo/product-demo-client';

@Component({
  schemas: [CUSTOM_ELEMENTS_SCHEMA],
  selector: 'cj-workspace',
  imports: [ProductPreview, TourLibrary, SkeletonComponent],
  templateUrl: './workspace.html',
  styleUrl: './workspace.scss',
})
export class Workspace {
  readonly lang = input<'en' | 'ar'>('en');
  readonly hash = signal(location.hash.slice(1));
  readonly guides = computed(
    () => !this.hash() || this.hash().split('/')[0] === 'guides',
  );
  readonly chapter = computed(() => chapterFromHash(this.hash()));
  readonly chapters = chapters;
  readonly stepNumber = computed(() => new Intl.NumberFormat(this.lang() === 'ar' ? 'ar-EG' : 'en'));
  readonly current = computed(() => chapters.find((c) => c.id === this.chapter())!);
  readonly position = computed(() => chapters.indexOf(this.current()));
  readonly screenGuide = computed(() =>
    this.route('guides/' + this.current().role + '/screen/' + productViews[this.chapter()].feature),
  );
  readonly next = computed(() => chapters[this.position() + 1]);
  t(en: string, ar: string) {
    return this.lang() === 'ar' ? ar : en;
  }
  route(id: string, lang = this.lang()) {
    return '/docs/' + lang + '#' + id;
  }
  reloadPage(): void {
    location.reload();
  }
  private listingPosition = 0;
  @HostListener('window:hashchange') sync() {
    const old = this.hash().split('/');
    const next = location.hash.slice(1).split('/');
    const detail = (parts: string[]) => parts[2] === 'walk' || parts[2] === 'screen';
    const sameRole = old[0] === next[0] && old[1] === next[1];
    const restoring = detail(old) && !detail(next) && sameRole;
    if (!detail(old) && detail(next) && sameRole) this.listingPosition = window.scrollY;
    this.hash.set(location.hash.slice(1));
    if (!sameRole || detail(next) || restoring) {
      requestAnimationFrame(() =>
        window.scrollTo({ top: restoring ? this.listingPosition : 0, behavior: 'instant' }),
      );
    }
  }
  switchWorkspace(role: LiveRole) {
    const entry = chapters.find((c) => c.role === role);
    if (entry && role !== this.current().role) location.hash = entry.id;
  }
}
