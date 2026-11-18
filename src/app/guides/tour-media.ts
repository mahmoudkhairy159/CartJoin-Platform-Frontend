import { NgTemplateOutlet } from '@angular/common';
import { Component, TemplateRef, computed, contentChild, input, signal } from '@angular/core';

@Component({
  selector: 'cj-tour-media',
  imports: [NgTemplateOutlet],
  templateUrl: './tour-media.html',
  styleUrl: './tour-media.scss',
})
export class TourMedia {
  readonly lang = input.required<'en' | 'ar'>();
  readonly clip = input.required<string>();
  readonly title = input.required<string>();
  readonly poster = input('');
  readonly cover = input(false);
  readonly alternate = input<'screen' | 'steps'>('steps');
  readonly example = input('');
  readonly fallbackLanguage = input(false);
  readonly alternative = contentChild<TemplateRef<unknown>>('alternative');
  readonly videoSelection = signal('');
  readonly failed = signal('');
  readonly base = computed(() => '/tour-media/' + this.lang() + '/' + encodeURIComponent(this.clip()));
  readonly viewing = computed(() => this.cover() || this.videoSelection() === this.base());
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
    this.videoSelection.set(show ? this.base() : '');
  }
}
