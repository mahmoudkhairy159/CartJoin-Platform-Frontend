import { Component, computed, ElementRef, input, output, signal, viewChild } from '@angular/core';

export interface ScreenAction {
  id: string;
  label: string;
  kind?: string;
  group?: 'screen' | 'navigation';
}
let instanceCount = 0;
const sections = ['screen', 'navigation'] as const;

function normalize(label: string) {
  return label
    .toLocaleLowerCase()
    .normalize('NFKD')
    .replace(/[\u0300-\u036f\u064b-\u065f]/g, '')
    .replace(/[أإآ]/g, 'ا')
    .replace(/ـ/g, '');
}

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
  readonly field = viewChild.required<ElementRef<HTMLInputElement>>('field');
  readonly id = 'cj-action-list-' + ++instanceCount;
  readonly query = signal('');
  readonly cursor = signal(0);
  readonly filtered = computed(() => {
    const terms = normalize(this.query()).trim().split(/\s+/).filter(Boolean);
    const matches = this.actions().filter(
      (action) => action.label?.trim() && terms.every((term) => normalize(action.label).includes(term)),
    );
    return sections
      .map((key) => ({ key, items: matches.filter((action) => (action.group ?? 'screen') === key) }))
      .filter((section) => section.items.length);
  });
  readonly ordered = computed(() => this.filtered().flatMap((section) => section.items));
  readonly active = computed<ScreenAction | undefined>(
    () => this.ordered()[Math.min(this.cursor(), this.ordered().length - 1)],
  );
  t(en: string, ar: string) {
    return this.lang() === 'ar' ? ar : en;
  }
  open() {
    if (this.disabled() || !this.actions().length) return;
    this.query.set('');
    this.cursor.set(0);
    const dialog = this.dialog().nativeElement;
    if (!dialog.open) dialog.showModal();
    this.field().nativeElement.focus({ preventScroll: true });
    dialog.querySelector('.results')?.scrollTo(0, 0);
  }
  close() {
    this.dialog().nativeElement.close();
  }
  choose(action?: ScreenAction) {
    if (!action || this.disabled() || !this.actions().some((a) => a.id === action.id)) return;
    this.close();
    this.picked.emit(action.id);
  }
  update(value: string) {
    this.query.set(value);
    this.cursor.set(0);
    this.dialog().nativeElement.querySelector('.results')?.scrollTo(0, 0);
  }
  hover(id: string) {
    const index = this.ordered().findIndex((a) => a.id === id);
    if (index >= 0) this.cursor.set(index);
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
    if (!['ArrowDown', 'ArrowUp'].includes(event.key)) return;
    const count = this.ordered().length;
    event.preventDefault();
    event.stopPropagation();
    if (!count) return;
    const index = (this.cursor() + (event.key === 'ArrowDown' ? 1 : -1) + count) % count;
    this.cursor.set(index);
    this.dialog()
      .nativeElement.querySelectorAll<HTMLElement>('[role=option]')
      [index]?.scrollIntoView({ block: 'nearest' });
  }
  backdrop(event: MouseEvent) {
    const el = this.dialog().nativeElement;
    if (event.target !== el) return;
    const r = el.getBoundingClientRect();
    if (
      event.clientX < r.left ||
      event.clientX > r.right ||
      event.clientY < r.top ||
      event.clientY > r.bottom
    )
      this.close();
  }
}
