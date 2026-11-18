import { TourLibrary } from './tour-library';
import { Component, computed, HostListener, input, signal } from '@angular/core';
import { chapters, Chapter, chapterFromHash, ProductTour } from './product-tour';

@Component({
  selector: 'cj-workspace',
  imports: [ProductTour, TourLibrary],
  templateUrl: './workspace.html',
  styleUrl: './workspace.scss',
})
export class Workspace {
  readonly lang = input<'en' | 'ar'>('en');
  readonly hash = signal(location.hash.slice(1));
  readonly guides = computed(
    () => !this.hash() || this.hash().split('/')[0] === 'guides' || location.pathname.startsWith('/docs/'),
  );
  readonly chapter = computed(() => chapterFromHash(this.hash()));
  readonly chapters = chapters;
  readonly current = computed(() => chapters.find((c) => c.id === this.chapter())!);
  t(en: string, ar: string) {
    return this.lang() === 'ar' ? ar : en;
  }
  route(id: string, lang = this.lang()) {
    return '/' + lang + '/workspace#' + id;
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
  move(chapter: Chapter) {
    if (this.chapter() !== chapter) location.hash = chapter;
  }
}
