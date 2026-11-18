import {
  Component,
  computed,
  ElementRef,
  HostListener,
  inject,
  input,
  output,
  viewChild,
} from '@angular/core';
import type { Chapter } from './product-tour';

const workspaces = [
  {
    key: 'merchant',
    en: 'Store dashboard',
    ar: 'لوحة المتجر',
    hint: 'Publish products and fulfill orders',
    hintAr: 'انشر المنتجات وجهّز الطلبات',
    icon: 'M3 10h18l-2-6H5l-2 6Zm2 0v10h14V10M9 20v-6h6v6',
  },
  {
    key: 'shopper',
    en: 'Customer storefront',
    ar: 'واجهة المتجر',
    hint: 'Shop as a customer',
    hintAr: 'تسوّق كما يفعل العميل',
    icon: 'M5 8h14l1 12H4L5 8Zm4 1V7a3 3 0 0 1 6 0v2',
  },
  {
    key: 'vendor',
    en: 'Vendor portal',
    ar: 'بوابة البائع',
    hint: 'Review earnings and settlements',
    hintAr: 'راجع المستحقات والتسويات',
    icon: 'M4 6h15v3H6a2 2 0 0 0-2 2V6Zm0 4v9h16V9h-4m4 4h-5v3h5',
  },
] as const;

@Component({
  selector: 'cj-workspace-switcher',
  templateUrl: './workspace-switcher.html',
  styleUrl: './workspace-switcher.scss',
})
export class WorkspaceSwitcher {
  readonly lang = input<'en' | 'ar'>('en');
  readonly scene = input.required<Chapter>();
  readonly changeScene = output<Chapter>();
  readonly workspaces = workspaces;
  readonly active = computed(() =>
    this.scene() === 'shop'
      ? workspaces[1]
      : this.scene() === 'settlements'
        ? workspaces[2]
        : workspaces[0],
  );
  private readonly host = inject(ElementRef<HTMLElement>);
  private readonly disclosure = viewChild.required<ElementRef<HTMLDetailsElement>>('disclosure');
  private readonly trigger = viewChild.required<ElementRef<HTMLElement>>('trigger');
  t(en: string, ar: string) {
    return this.lang() === 'ar' ? ar : en;
  }
  pick(key: (typeof workspaces)[number]['key']) {
    const scene: Chapter =
      key === 'vendor'
        ? 'settlements'
        : key === 'shopper'
          ? 'shop'
          : this.scene() === 'orders'
            ? 'orders'
            : 'catalog';
    this.close(true);
    this.changeScene.emit(scene);
  }
  @HostListener('document:pointerdown', ['$event'])
  outside(event: Event) {
    if (!this.host.nativeElement.contains(event.target as Node)) this.close(false);
  }
  @HostListener('focusout', ['$event'])
  onBlur(event: FocusEvent) {
    if (event.relatedTarget && !this.host.nativeElement.contains(event.relatedTarget as Node))
      this.close(false);
  }
  @HostListener('keydown', ['$event'])
  keydown(event: KeyboardEvent) {
    const el = this.disclosure().nativeElement;
    if (event.key === 'Escape' && el.open) {
      event.preventDefault();
      event.stopPropagation();
      this.close(true);
      return;
    }
    if (!['ArrowDown', 'ArrowUp', 'Home', 'End'].includes(event.key)) return;
    if (!el.open && ['Home', 'End'].includes(event.key)) return;
    event.preventDefault();
    const options = Array.from(el.querySelectorAll<HTMLButtonElement>('button'));
    const index = options.indexOf(document.activeElement as HTMLButtonElement);
    el.open = true;
    const target =
      event.key === 'Home'
        ? 0
        : event.key === 'End'
          ? options.length - 1
          : index < 0
            ? this.workspaces.findIndex((w) => w === this.active())
            : (index + (event.key === 'ArrowDown' ? 1 : -1) + options.length) % options.length;
    options[target]?.focus();
  }
  private close(restoreFocus: boolean) {
    const el = this.disclosure().nativeElement;
    if (!el.open) return;
    el.open = false;
    if (restoreFocus) this.trigger().nativeElement.focus();
  }
}
