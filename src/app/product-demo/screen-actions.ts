import {
  afterRenderEffect,
  Component,
  computed,
  ElementRef,
  input,
  output,
  signal,
  viewChild,
} from '@angular/core';
import type { LiveAction } from './product-demo-client';

export type ScreenAction = LiveAction;
type Group = 'screen' | 'navigation';
let instanceCount = 0;
const groups: readonly Group[] = ['screen', 'navigation'];
const directionMarks = /[\u061c\u200e\u200f\u2066-\u2069]/g;

function normalize(value: string) {
  return value
    .toLocaleLowerCase()
    .normalize('NFKD')
    .replace(/[\u0300-\u036f\u064b-\u065f\u0670]/g, '')
    .replace(directionMarks, '')
    .replace(/[٠-٩]/g, (digit) => String(digit.charCodeAt(0) - 0x0660))
    .replace(/[۰-۹]/g, (digit) => String(digit.charCodeAt(0) - 0x06f0))
    .replace(/ـ/g, '');
}

// Product cards expose their title, seller and price together as one actionable link.
const priceSuffix =
  /^(.*?)\s+([0-9٠-٩۰-۹][0-9٠-٩۰-۹.,٬٫]*\s*(?:EGP|USD|EUR|GBP|SAR|AED|ج\.\s?م\.?|ر\.\s?س\.?|د\.\s?إ\.?))$/iu;

@Component({
  selector: 'cj-screen-actions',
  templateUrl: './screen-actions.html',
  styleUrl: './screen-actions.scss',
})
export class ScreenActions {
  readonly actions = input<readonly ScreenAction[]>([]);
  readonly lang = input<'en' | 'ar'>('en');
  readonly disabled = input(false);
  readonly picked = output<string>();
  readonly dialog = viewChild.required<ElementRef<HTMLDialogElement>>('dialog');
  readonly trigger = viewChild.required<ElementRef<HTMLButtonElement>>('trigger');
  readonly field = viewChild.required<ElementRef<HTMLInputElement>>('field');
  readonly list = viewChild.required<ElementRef<HTMLElement>>('list');
  readonly id = 'cj-action-list-' + ++instanceCount;
  readonly opened = signal(false);
  readonly query = signal('');
  private readonly selection = signal('');
  private pointer: { x: number; y: number } | null = null;
  private readonly entries = computed(() =>
    this.actions()
      .filter((action) => action.label?.trim())
      .map((action) => {
        const price =
          action.kind === 'a' ? priceSuffix.exec(action.label.replace(directionMarks, '')) : null;
        return {
          action,
          name: price?.[1] ?? action.label,
          price: price?.[2],
          search: normalize(action.label),
        };
      }),
  );
  readonly filtered = computed(() => {
    const terms = normalize(this.query()).trim().split(/\s+/).filter(Boolean);
    const matches = this.entries().filter((entry) => terms.every((term) => entry.search.includes(term)));
    return groups
      .map((key) => ({
        key,
        items: matches.filter(({ action }) => (action.group ?? 'screen') === key),
      }))
      .filter((section) => section.items.length);
  });
  readonly ordered = computed(() =>
    this.filtered().flatMap((section) => section.items.map((entry) => entry.action)),
  );
  readonly active = computed(
    () => this.ordered().find((action) => action.id === this.selection()) ?? this.ordered().at(0),
  );
  readonly nextGroup = computed(() => {
    const groups = this.filtered();
    if (groups.length < 2) return undefined;
    return groups.find((section) => section.key !== (this.active()?.group ?? 'screen'));
  });
  readonly number = computed(() => new Intl.NumberFormat(this.lang() === 'ar' ? 'ar-EG' : 'en'));
  constructor() {
    afterRenderEffect((cleanup) => {
      if (!this.opened() || !this.ordered().length) return;
      const list = this.list().nativeElement;
      const fitRows = () => {
        // End the initial view on a complete action, including when a localized label wraps.
        list.style.removeProperty('max-height');
        if (list.scrollHeight <= list.clientHeight) return;
        const top = list.getBoundingClientRect().top - list.scrollTop;
        const available = list.clientHeight;
        let lastBottom = 0;
        for (const row of list.querySelectorAll<HTMLElement>('[role=option]')) {
          const bottom = Math.ceil(row.getBoundingClientRect().bottom - top);
          if (bottom > available) break;
          lastBottom = bottom;
        }
        if (lastBottom) list.style.maxHeight = lastBottom + 'px';
      };
      fitRows();
      window.addEventListener('resize', fitRows);
      cleanup(() => window.removeEventListener('resize', fitRows));
    });
  }
  t(en: string, ar: string) {
    return this.lang() === 'ar' ? ar : en;
  }

  open() {
    if (this.disabled() || !this.entries().length) return;
    this.query.set('');
    this.selection.set('');
    this.pointer = null;
    const dialog = this.dialog().nativeElement;
    if (!dialog.open) dialog.showModal();
    this.opened.set(true);
    this.field().nativeElement.focus({ preventScroll: true });
    this.list().nativeElement.scrollTop = 0;
  }

  close() {
    if (!this.dialog().nativeElement.open) return;
    this.dialog().nativeElement.close();
    this.opened.set(false);
    this.trigger().nativeElement.focus({ preventScroll: true });
  }

  choose(action?: ScreenAction) {
    if (
      !action ||
      this.disabled() ||
      !this.actions().some((item) => item.id === action.id && item.label === action.label)
    )
      return;
    this.close();
    this.picked.emit(action.id);
  }

  update(value: string) {
    this.query.set(value);
    this.selection.set('');
    this.list().nativeElement.scrollTop = 0;
  }

  clear() {
    this.update('');
    this.field().nativeElement.focus({ preventScroll: true });
  }

  jumpGroup(event: MouseEvent) {
    const target = this.nextGroup();
    if (!target) return;
    this.selection.set(target.items[0].action.id);
    const list = this.list().nativeElement;
    const heading = document.getElementById(this.id + '-' + target.key);
    if (heading)
      list.scrollTop += heading.getBoundingClientRect().top - list.getBoundingClientRect().top;
    if (!event.detail) this.field().nativeElement.focus({ preventScroll: true });
  }

  hover(event: PointerEvent, id: string) {
    if (event.pointerType !== 'mouse') return;
    if (this.pointer?.x === event.clientX && this.pointer?.y === event.clientY) return;
    this.pointer = { x: event.clientX, y: event.clientY };
    this.selection.set(id);
  }

  key(event: KeyboardEvent) {
    if (event.isComposing || event.ctrlKey || event.metaKey || event.altKey) return;
    if (event.key === 'Escape') {
      event.preventDefault();
      event.stopPropagation();
      this.close();
      return;
    }
    if (event.target !== this.field().nativeElement) return;
    if (event.key === 'Enter') {
      event.preventDefault();
      event.stopPropagation();
      this.choose(this.active());
      return;
    }
    const actions = this.ordered();
    const last = actions.length - 1;
    if (last < 0) return;
    const current = actions.findIndex((action) => action.id === this.active()?.id);
    let next: number;
    switch (event.key) {
      case 'ArrowDown':
        next = Math.min(last, current + 1);
        break;
      case 'ArrowUp':
        next = Math.max(0, current - 1);
        break;
      case 'Home':
        if (this.query()) return;
        next = 0;
        break;
      case 'End':
        if (this.query()) return;
        next = last;
        break;
      default:
        return;
    }
    event.preventDefault();
    event.stopPropagation();
    this.selection.set(actions[next].id);
    // Only scroll the result list. The marketing page and any expanded tour stay in place.
    const list = this.list().nativeElement;
    const option = document.getElementById(this.id + '-' + actions[next].id);
    if (!option) return;
    const row = option.getBoundingClientRect(),
      bounds = list.getBoundingClientRect();
    if (row.top < bounds.top) list.scrollTop += row.top - bounds.top;
    else if (row.bottom > bounds.bottom) list.scrollTop += row.bottom - bounds.bottom;
  }

  backdrop(event: MouseEvent) {
    const dialog = this.dialog().nativeElement;
    if (event.target !== dialog) return;
    const r = dialog.getBoundingClientRect();
    if (
      event.clientX < r.left ||
      event.clientX > r.right ||
      event.clientY < r.top ||
      event.clientY > r.bottom
    )
      this.close();
  }
}
