import { AppImageComponent } from '@cartjoin/dashboard-core/image';
import { NgTemplateOutlet } from '@angular/common';
import {
  afterRenderEffect,
  Component,
  computed,
  effect,
  ElementRef,
  HostListener,
  inject,
  input,
  model,
  OnDestroy,
  signal,
  untracked,
} from '@angular/core';
import { WorkspacePicker } from './workspace-picker';
import { ScreenActions } from './screen-actions';
import { recordedTour } from './recorded-tour';
import { screenImageDimensions, screenImageSources } from '../guides/screen-image-dimensions';

import {
  guestDemo,
  GuestResponseError,
  productViews,
  type Command,
  type Frame,
  type Locale,
  type LiveRole,
  type ProductView,
  type Viewport,
} from './product-demo-client';
export type { LiveRole } from './product-demo-client';

const workspaces = [
  { id: 'tenant', en: 'Merchant dashboard', ar: 'لوحة التاجر' },
  { id: 'user', en: 'Customer storefront', ar: 'واجهة المتجر' },
  { id: 'vendor', en: 'Seller portal', ar: 'بوابة البائع' },
] as const;

async function decodeFrame(frame: Frame) {
  const decoded = new Image();
  decoded.src = frame.image;
  await decoded.decode();
}
@Component({
  selector: 'cj-live-product',
  imports: [AppImageComponent, NgTemplateOutlet, WorkspacePicker, ScreenActions],
  templateUrl: './live-product.html',
  styleUrl: './live-product.scss',
})
export class LiveProduct implements OnDestroy {
  readonly lang = input<Locale>('en');
  readonly role = model<LiveRole>('tenant');
  readonly startView = input<ProductView>();
  readonly entry = computed(() => {
    const view = this.startView();
    return view && productViews[view].role === this.role() ? productViews[view] : undefined;
  });
  readonly showSwitcher = input(true);
  readonly workspaces = workspaces;
  readonly current = computed(() => workspaces.find((item) => item.id === this.role()) ?? workspaces[0]);
  readonly frame = signal<Frame | null>(null);
  readonly busy = signal(true);
  readonly error = signal(false);
  readonly attempts = signal(0);
  readonly recordedIndex = signal(0);
  readonly recordings = computed(() => recordedTour(this.entry() ? this.startView()! : this.role(), this.lang()));
  readonly recording = computed(() => this.recordings()[this.recordedIndex()] ?? this.recordings()[0]);
  readonly recordingDimensions = computed(() => screenImageDimensions(this.recording().image));
  readonly recordingSources = computed(() => screenImageSources(this.recording().image, this.recordingDimensions().width));
  readonly recordedPosition = computed(() => {
    const number = new Intl.NumberFormat(this.lang() === 'ar' ? 'ar-EG' : 'en');
    return number.format(this.recordedIndex() + 1) + ' / ' + number.format(this.recordings().length);
  });
  readonly inputText = signal('');
  readonly expanded = signal(false);
  private readonly viewport = signal<Viewport | null>(null);
  readonly ready = computed(() => !!this.frame() && !this.busy() && !this.error());
  readonly canType = computed(() => typeof this.frame()?.textField === 'string');
  readonly activeField = computed(() => this.frame()?.textField ?? '');
  readonly poster = computed(
    () => {
      const entry = this.entry();
      if (entry) return '/tour-screens/' + entry.poster.replace('{lang}', this.lang());
      return '/' +
      ((this.viewport()?.width ?? window.innerWidth) < 640 ? 'compact-' : 'role-') +
      this.current().id +
      '-' +
      this.lang() +
      '.webp';
    },
  );
  readonly posterDimensions = computed(() => screenImageDimensions(this.poster()));
  readonly posterSources = computed(() => screenImageSources(this.poster(), this.posterDimensions().width));
  readonly options = computed(
    () => this.frame()?.actions.filter((action) => action.label?.trim()) ?? [],
  );
  readonly selectMenu = computed(() => this.frame()?.selectMenu);
  readonly visibleRows = computed(() => Math.min(5, Math.max(2, this.selectMenu()?.items.length ?? 0)));
  private readonly host = inject<ElementRef<HTMLElement>>(ElementRef);
  private readonly requestedView = signal<{ role: LiveRole; view: ProductView } | null>(null);
  private session: string | null = null;
  private revision = 0;
  private opening?: AbortController;
  private wheelTimer: ReturnType<typeof setTimeout> | undefined;
  private wheelDelta = { dx: 0, dy: 0, x: 0.5, y: 0.5 };
  private touchStart: { x: number; y: number } | null = null;
  private readonly pendingInput: Extract<Command, { type: 'text' | 'key' }>[] = [];
  private typingTimer: ReturnType<typeof setTimeout> | undefined;
  private sendingInput: Promise<void> | null = null;

  constructor() {
    effect(() => {
      const request = this.requestedView();
      if (!request) return;
      if (request.role !== this.role()) {
        this.requestedView.set(null);
        return;
      }
      if (!this.ready()) return;
      this.requestedView.set(null);
      void this.send({ type: 'view', view: request.view });
    });
    afterRenderEffect(() => {
      if (!this.selectMenu() || !this.ready()) return;
      const container = this.host.nativeElement;
      const chooser =
        container.querySelector<HTMLSelectElement>('dialog[open] .native-options select') ??
        container.querySelector<HTMLSelectElement>('.native-options select');
      chooser?.focus({ preventScroll: true });
    });
    // Measure the visible product surface, excluding the platform's toolbars.
    afterRenderEffect((onCleanup) => {
      const expanded = this.expanded();
      const dashboard = this.role() !== 'user';
      if (this.error()) return;
      const selector = expanded ? '.expanded-panel[open] .viewport' : '.inline-screen';
      const surface = this.host.nativeElement.querySelector<HTMLElement>(selector);
      if (!surface) return;
      let timer: ReturnType<typeof setTimeout>;
      const measure = () => {
        const w = surface.clientWidth,
          h = surface.clientHeight;
        if (!w || !h) return;
        const property = dashboard ? '--demo-overview-width' : '--demo-storefront-overview-width';
        const overviewWidth = Number(getComputedStyle(surface).getPropertyValue(property));
        const targetWidth = !expanded && w >= 600 ? Math.max(w, overviewWidth) : w;
        const targetHeight = Math.round(h * targetWidth / w);
        const scale = Math.min(1, 2560 / targetWidth, 2560 / targetHeight, Math.sqrt(4096000 / (targetWidth * targetHeight)));
        const width = Math.max(320, Math.floor(targetWidth * scale)),
          height = Math.max(320, Math.floor(targetHeight * scale));
        this.viewport.update((size) =>
          size?.width === width && size.height === height ? size : { width, height },
        );
      };
      measure();
      const observer = new ResizeObserver(() => {
        clearTimeout(timer);
        timer = setTimeout(measure, 100);
      });
      observer.observe(surface);
      onCleanup(() => {
        observer.disconnect();
        clearTimeout(timer);
      });
    });
    let activeKey = '';
    effect(() => {
      const role = this.role(),
        lang = this.lang(),
        view = this.entry() ? this.startView() : undefined,
        key = [role, lang, view, this.attempts()].join('/');
      const size = this.viewport(),
        current = this.frame(),
        busy = this.busy();
      if (!size) return;
      if (activeKey !== key) {
        activeKey = key;
        untracked(() => void this.newSession(role, lang, size, view));
      } else if (current && !busy && (size.width !== current.width || size.height !== current.height)) {
        untracked(() => void this.send({ type: 'resize', ...size }));
      }
    });
  }
  ngOnDestroy() {
    this.invalidate();
  }
  @HostListener('window:pagehide')
  onPageHide() {
    this.invalidate();
  }
  @HostListener('window:pageshow', ['$event'])
  onPageShow(event: PageTransitionEvent) {
    if (event.persisted) this.retry();
  }
  t(en: string, ar: string) {
    return this.lang() === 'ar' ? ar : en;
  }
  switchRole(role: LiveRole) {
    if (role !== this.role()) {
      this.busy.set(true);
      this.role.set(role);
    }
  }
  retry() {
    this.attempts.update((n) => n + 1);
  }
  openView(view: ProductView) {
    this.host.nativeElement.scrollIntoView({
      block: 'nearest',
      behavior: matchMedia('(prefers-reduced-motion: reduce)').matches ? 'instant' : 'smooth',
    });
    this.requestedView.set({ role: this.role(), view });
    if (this.error()) this.retry();
  }
  private clearWheel() {
    clearTimeout(this.wheelTimer);
    this.wheelTimer = undefined;
    this.wheelDelta = { dx: 0, dy: 0, x: 0.5, y: 0.5 };
  }
  private invalidate() {
    this.revision++;
    this.opening?.abort();
    this.clearWheel();
    clearTimeout(this.typingTimer);
    this.pendingInput.length = 0;
    this.sendingInput = null;
    if (this.session) {
      guestDemo.release(this.session);
      this.session = null;
    }
  }
  private async newSession(role: LiveRole, lang: Locale, viewport: Viewport, view?: ProductView) {
    this.invalidate();
    const revision = this.revision;
    this.opening = new AbortController();
    this.recordedIndex.set(0);
    this.frame.set(null);
    this.busy.set(true);
    this.error.set(false);
    this.inputText.set('');
    try {
      const frame = await guestDemo.open(role, lang, viewport, view, this.opening.signal);
      if (revision !== this.revision) {
        guestDemo.release(frame.id);
        return;
      }
      this.session = frame.id;
      await decodeFrame(frame);
      if (revision === this.revision) this.frame.set(frame);
    } catch {
      if (revision === this.revision) this.fail();
    } finally {
      if (revision === this.revision) this.busy.set(false);
    }
  }
  private fail() {
    if (this.session) {
      guestDemo.release(this.session);
      this.session = null;
    }
    this.frame.set(null);
    this.error.set(true);
    this.clearWheel();
  }
  async send(command: Command) {
    const revision = this.revision;
    // Finish text for the current field before a click or shortcut moves the remote focus.
    if (this.pendingInput.length || this.sendingInput) await this.flushInput();
    return revision === this.revision && this.dispatch(command);
  }
  private async dispatch(command: Command) {
    const session = this.session,
      revision = this.revision;
    if (!session || !this.ready()) return false;
    this.clearWheel();
    this.busy.set(true);
    try {
      const result = await guestDemo.action(session, command);
      if (revision !== this.revision) return false;
      await decodeFrame(result);
      if (revision !== this.revision) return false;
      const previous = this.frame();
      if (previous?.path !== result.path || previous?.textField !== result.textField ||
          command.type === 'click' || command.type === 'activate') {
        this.inputText.set('');
      }
      this.frame.set(result);
      return true;
    } catch (error) {
      if (revision === this.revision) {
        // A dormant tab can outlive its guest workspace. Start fresh without replaying the last action.
        if (error instanceof GuestResponseError && error.status === 404) this.retry();
        else this.fail();
      }
      return false;
    } finally {
      if (revision === this.revision) this.busy.set(false);
    }
  }
  async tap(event: MouseEvent) {
    if (!this.ready() || this.selectMenu()) return;
    const surface = event.currentTarget as HTMLElement;
    const image = surface.querySelector('img');
    if (!image?.complete || image.currentSrc !== this.frame()?.image) return;
    const r = image.getBoundingClientRect();
    const x = (event.clientX - r.left) / r.width,
      y = (event.clientY - r.top) / r.height;
    if (x < 0 || x > 1 || y < 0 || y > 1) return;
    surface.focus({ preventScroll: true });
    const touch = 'pointerType' in event && event.pointerType === 'touch';
    if (await this.send({ type: 'click', x, y }) && touch && this.canType()) {
      this.focusEditorOrScreen();
    }
  }
  key(event: KeyboardEvent) {
    if (
      this.selectMenu() ||
      (!this.ready() && !this.sendingInput) ||
      event.defaultPrevented ||
      event.isComposing ||
      event.altKey ||
      event.metaKey ||
      event.ctrlKey
    )
      return;
    if (event.key.length === 1 && this.canType()) {
      event.preventDefault();
      this.queueText(event.key);
      return;
    }
    if (
      [
        'ArrowDown',
        'ArrowUp',
        'ArrowLeft',
        'ArrowRight',
        'PageDown',
        'PageUp',
        'Home',
        'End',
        'Enter',
        'Escape',
        'Backspace',
        'Delete',
        ' ',
      ].includes(event.key)
    ) {
      event.preventDefault();
      this.pendingInput.push({ type: 'key', key: event.key === ' ' ? 'Space' : event.key });
      void this.flushInput();
    }
  }
  paste(event: ClipboardEvent) {
    const text = event.clipboardData?.getData('text/plain');
    if (!text || !this.canType() || (!this.ready() && !this.sendingInput)) return;
    event.preventDefault();
    this.queueText(text.slice(0, 240));
  }
  private queueText(text: string) {
    const last = this.pendingInput.at(-1);
    if (last?.type === 'text' && last.text.length + text.length <= 240) last.text += text;
    else this.pendingInput.push({ type: 'text', text });
    clearTimeout(this.typingTimer);
    this.typingTimer = setTimeout(() => void this.flushInput(), 120);
  }
  private flushInput(): Promise<void> {
    clearTimeout(this.typingTimer);
    if (this.sendingInput) return this.sendingInput;
    const revision = this.revision;
    const drain = async () => {
      while (this.pendingInput.length && this.ready() && this.revision === revision) {
        const command = this.pendingInput.shift()!;
        if (!await this.dispatch(command)) break;
      }
    };
    this.sendingInput = drain().finally(() => {
      if (revision === this.revision) this.sendingInput = null;
    });
    return this.sendingInput;
  }
  scrollScreen(direction: -1 | 1) {
    const distance = Math.round((this.frame()?.height ?? 600) * 0.75);
    return this.send({ type: 'scroll', dy: direction * Math.min(1100, distance) });
  }
  wheel(event: WheelEvent) {
    if (!this.ready() || event.ctrlKey || event.metaKey || (!event.deltaY && !event.deltaX)) return;
    const surface = event.currentTarget as HTMLElement;
    if (!surface.matches(':focus') && !surface.closest('dialog[open]')) return;
    event.preventDefault();
    const scale = event.deltaMode === 1 ? 18 : event.deltaMode === 2 ? 600 : 1;
    const image = surface.querySelector('img');
    if (!image) return;
    const r = image.getBoundingClientRect();
    this.wheelDelta.x = Math.min(1, Math.max(0, (event.clientX - r.left) / r.width));
    this.wheelDelta.y = Math.min(1, Math.max(0, (event.clientY - r.top) / r.height));
    this.wheelDelta.dx += (event.shiftKey && !event.deltaX ? event.deltaY : event.deltaX) * scale;
    this.wheelDelta.dy += (event.shiftKey && !event.deltaX ? 0 : event.deltaY) * scale;
    clearTimeout(this.wheelTimer);
    this.wheelTimer = setTimeout(() => {
      void this.send({ type: 'scroll', ...this.wheelDelta });
    }, 120);
  }
  startSwipe(event: TouchEvent) {
    const point = event.touches[0];
    this.touchStart =
      point && event.touches.length === 1 ? { x: point.clientX, y: point.clientY } : null;
  }
  endSwipe(event: TouchEvent) {
    const start = this.touchStart;
    this.touchStart = null;
    const point = event.changedTouches[0];
    if (!start || !point || !this.ready()) return;
    const dx = start.x - point.clientX,
      dy = start.y - point.clientY;
    if (Math.max(Math.abs(dx), Math.abs(dy)) < 12) return;
    // Vertical gestures on an inline screen keep scrolling the marketing page.
    if (!this.expanded() && Math.abs(dy) > Math.abs(dx)) return;
    const r = (event.currentTarget as HTMLElement).querySelector('img')?.getBoundingClientRect();
    if (!r) return;
    if (event.cancelable) event.preventDefault();
    void this.send({
      type: 'scroll',
      dx,
      dy,
      x: Math.max(0, Math.min(1, (start.x - r.left) / r.width)),
      y: Math.max(0, Math.min(1, (start.y - r.top) / r.height)),
    });
  }
  async pickAction(id: string) {
    if (await this.send({ type: 'activate', id }) && !this.selectMenu()) this.focusEditorOrScreen();
  }
  private focusEditorOrScreen() {
    requestAnimationFrame(() => {
      const container = this.host.nativeElement;
      const panel = this.expanded() ? container.querySelector('.expanded-panel[open]') : container;
      const editor = panel?.querySelector<HTMLInputElement>('.field-composer input');
      if (editor && this.canType()) editor.focus();
      else panel?.querySelector<HTMLElement>('.frame')?.focus({ preventScroll: true });
    });
  }
  chooseOption(id: string) {
    if (!this.selectMenu()?.items.some((item) => item.id === id && !item.disabled)) return;
    void this.send({ type: 'activate', id });
  }
  dismissOptions(event: Event) {
    event.preventDefault();
    event.stopPropagation();
    void this.send({ type: 'key', key: 'Escape' });
  }
  async submitText(event?: Event) {
    // The IME owns Enter until the visitor has confirmed the composition.
    if (event instanceof KeyboardEvent && (event.isComposing || event.keyCode === 229)) return;
    event?.preventDefault();
    if (!this.ready() || !this.canType() || this.selectMenu()) return;
    const text = this.inputText();
    const sent = await this.send(text ? { type: 'text', text } : { type: 'key', key: 'Enter' });
    if (sent && this.inputText() === text) this.inputText.set('');
  }
  enlarge(dialog: HTMLDialogElement) {
    dialog.showModal();
    this.expanded.set(true);
  }
}
