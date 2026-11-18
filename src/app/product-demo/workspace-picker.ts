import {
  Component,
  computed,
  ElementRef,
  HostListener,
  inject,
  input,
  output,
  signal,
} from '@angular/core';
import type { LiveRole } from './live-product';

const options = [
  {
    id: 'tenant',
    en: 'Merchant dashboard',
    ar: 'لوحة التاجر',
    hint: 'Catalog, stock and orders',
    hintAr: 'الكتالوج والمخزون والطلبات',
    icon: 'M3 10h18l-2-6H5l-2 6Zm2 0v10h14V10M9 20v-6h6v6',
  },
  {
    id: 'user',
    en: 'Customer storefront',
    ar: 'واجهة المتجر',
    hint: 'Browse and buy products',
    hintAr: 'تصفّح المنتجات وشراؤها',
    icon: 'M5 8h14l1 12H4L5 8Zm4 1V7a3 3 0 1 1 6 0v2',
  },
  {
    id: 'vendor',
    en: 'Vendor portal',
    ar: 'بوابة البائع',
    hint: 'Fulfillment and earnings',
    hintAr: 'تجهيز الطلبات والمستحقات',
    icon: 'M4 6h15v3H6a2 2 0 0 0-2 2V6Zm0 4v9h16V9h-4m4 4h-5v3h5',
  },
] as const;
let pickerCount = 0;
function normalize(text: string) {
  return text
    .toLocaleLowerCase()
    .normalize('NFKD')
    .replace(/[\u0300-\u036f\u064b-\u065f]/g, '')
    .replace(/[أإآ]/g, 'ا')
    .replace(/ـ/g, '');
}

@Component({
  selector: 'cj-workspace-picker',
  templateUrl: './workspace-picker.html',
  styleUrl: './workspace-picker.scss',
})
export class WorkspacePicker {
  readonly role = input<LiveRole>('tenant');
  readonly lang = input<'en' | 'ar'>('en');
  readonly picked = output<LiveRole>();
  readonly options = options;
  readonly listId = 'cj-workspaces-' + ++pickerCount;
  readonly selected = computed(() => this.options.find((o) => o.id === this.role()) ?? this.options[0]);
  readonly expanded = signal(false);
  readonly highlighted = signal(0);
  private readonly host = inject<ElementRef<HTMLElement>>(ElementRef);
  private typed = '';
  private typedAt = 0;

  t(en: string, ar: string) {
    return this.lang() === 'ar' ? ar : en;
  }
  show() {
    this.highlighted.set(this.options.indexOf(this.selected()));
    this.expanded.set(true);
    this.typed = '';
    this.typedAt = 0;
  }
  close() {
    this.expanded.set(false);
    this.typed = '';
  }
  toggle() {
    if (this.expanded()) this.close();
    else this.show();
  }
  pick(role: LiveRole) {
    this.close();
    if (role !== this.role()) this.picked.emit(role);
  }
  @HostListener('document:pointerdown', ['$event'])
  outside(event: PointerEvent) {
    if (this.expanded() && !this.host.nativeElement.contains(event.target as Node)) this.close();
  }
  key(event: KeyboardEvent) {
    if (event.altKey || event.ctrlKey || event.metaKey || event.isComposing) return;
    const key = event.key;
    if (key === 'Tab') {
      this.close();
      return;
    }
    if (key === 'Escape') {
      if (this.expanded()) {
        event.preventDefault();
        event.stopPropagation();
        this.close();
      }
      return;
    }
    if (key === 'Enter' || key === ' ') {
      event.preventDefault();
      if (this.expanded()) this.pick(this.options[this.highlighted()].id);
      else this.show();
      return;
    }
    if (['ArrowDown', 'ArrowUp', 'Home', 'End'].includes(key)) {
      event.preventDefault();
      const wasOpen = this.expanded();
      if (!wasOpen) this.show();
      if (key === 'Home') this.highlighted.set(0);
      else if (key === 'End') this.highlighted.set(this.options.length - 1);
      else if (wasOpen)
        this.highlighted.update(
          (i) => (i + (key === 'ArrowDown' ? 1 : -1) + this.options.length) % this.options.length,
        );
      return;
    }
    if (key.length !== 1) return;
    event.preventDefault();
    if (!this.expanded()) this.show();
    const now = Date.now(),
      letter = normalize(key);
    if (!letter) return;
    const repeated = now - this.typedAt < 700 && this.typed === letter;
    this.typed = now - this.typedAt < 700 && !repeated ? this.typed + letter : letter;
    this.typedAt = now;
    const start = repeated ? (this.highlighted() + 1) % this.options.length : 0;
    for (let offset = 0; offset < this.options.length; offset++) {
      const i = (start + offset) % this.options.length,
        item = this.options[i];
      const words = normalize(this.t(item.en, item.ar)).split(/\s+/);
      if (
        words.some(
          (word) => word.startsWith(this.typed) || word.replace(/^ال/, '').startsWith(this.typed),
        )
      ) {
        this.highlighted.set(i);
        break;
      }
    }
  }
}
