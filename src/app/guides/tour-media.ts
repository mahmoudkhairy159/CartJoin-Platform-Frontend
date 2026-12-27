import { NgTemplateOutlet } from '@angular/common';
import { afterNextRender, Component, computed, contentChild, ElementRef, inject, Injector, input, linkedSignal, signal, TemplateRef, viewChild } from '@angular/core';
import { AppImageComponent } from '@cartjoin/dashboard-core/image';
import { screenImageSources } from './screen-image-dimensions';

@Component({
  selector: 'cj-tour-media',
  imports: [AppImageComponent, NgTemplateOutlet],
  templateUrl: './tour-media.html',
  styleUrl: './tour-media.scss',
})
export class TourMedia {
  readonly lang = input.required<'en' | 'ar'>();
  readonly clip = input.required<string>();
  readonly title = input.required<string>();
  readonly poster = input('');
  readonly posterSize = input({ width: 1440, height: 900 });
  readonly posterSources = computed(() => screenImageSources(this.poster(), this.posterSize().width));
  readonly cover = input(false);
  readonly alternate = input<'screen' | 'steps'>('steps');
  readonly example = input('');
  readonly fallbackLanguage = input(false);
  readonly alternative = contentChild<TemplateRef<unknown>>('alternative');
  readonly failed = signal('');
  readonly base = computed(() => '/tour-media/' + this.lang() + '/' + encodeURIComponent(this.clip()));
  readonly viewing = linkedSignal({ source: this.base, computation: () => false });
  private readonly player = viewChild<ElementRef<HTMLVideoElement>>('player');
  private readonly injector = inject(Injector);
  readonly text = computed(() => {
    const ar = this.lang() === 'ar';
    return {
      watch: ar ? 'شاهد فيديو قصيرًا' : 'Watch short video',
      steps: ar ? 'اتبع الخطوات' : 'Follow the steps',
      screen: ar ? 'شاهد الشاشة' : 'View screen',
      mode: ar ? 'طريقة العرض' : 'How to explore',
      englishScreen: ar
        ? 'تظهر هذه الشاشة بالإنجليزية، والشرح بالعربية.'
        : 'This screen is shown in English.',
      failed: ar ? 'تعذّر تشغيل الفيديو.' : 'The video couldn’t load.',
      download: ar ? 'افتح ملف الفيديو' : 'Open video file',
    };
  });
  showVideo(show: boolean) {
    this.viewing.set(show);
    if (show && this.cover()) {
      afterNextRender(() => this.player()?.nativeElement.focus({ preventScroll: true }), { injector: this.injector });
    }
  }
}
