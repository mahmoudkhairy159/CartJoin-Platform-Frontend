import { Component, input, output } from '@angular/core';
import type { Pagination } from '@cartjoin/dashboard-core/pagination';

@Component({
  selector: 'cj-pagination',
  template: `
    @if (pagination(); as meta) {
      @if (meta.last_page > 1) {
        <nav [attr.aria-label]="label()">
          <button class="button secondary small" type="button"
            [disabled]="loading() || meta.current_page <= 1" (click)="pageChange.emit(meta.current_page - 1)">
            {{ lang() === 'ar' ? 'السابق' : 'Previous' }}
          </button>
          <span>{{ meta.current_page }} / {{ meta.last_page }}</span>
          <button class="button secondary small" type="button"
            [disabled]="loading() || meta.current_page >= meta.last_page" (click)="pageChange.emit(meta.current_page + 1)">
            {{ lang() === 'ar' ? 'التالي' : 'Next' }}
          </button>
        </nav>
      }
    }
  `,
  styles: ['nav { display: flex; align-items: center; gap: 0.75rem; margin-block-start: 1rem; }'],
})
export class PlatformPagination {
  readonly pagination = input<Pagination | null>(null);
  readonly loading = input(false);
  readonly lang = input<'en' | 'ar'>('en');
  readonly label = input.required<string>();
  readonly pageChange = output<number>();
}
