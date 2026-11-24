import { AppImageComponent } from '@cartjoin/dashboard-core/image';
import { SkeletonComponent } from '@cartjoin/dashboard-core/skeleton';
import { DOCUMENT } from '@angular/common';
import {
  Component, CUSTOM_ELEMENTS_SCHEMA,
  computed,
  DestroyRef,
  inject,
  input,
  isDevMode,
  OnInit,
  signal,
  viewChild,
  ElementRef,
  WritableSignal,
} from "@angular/core";
import { takeUntilDestroyed } from "@angular/core/rxjs-interop";
import {
  EMPTY, Observable, Subject, debounceTime, distinctUntilChanged, expand, filter, fromEvent, map,
  merge, reduce, takeUntil, timer,
} from "rxjs";
import { PlatformApi, PublicOffer, PublicStore } from "../platform-api";
import { screenImageSources } from '../guides/screen-image-dimensions';

type View = "stores" | "offers" | "sellers";
type Phase = "idle" | "loading" | "ready" | "error";
interface Page<T> {
  rows: T[];
  cursor: number | null;
}
interface Feed<T> extends Page<T> {
  phase: Phase;
  pages: number;
  refreshedAt: number;
}
const REFRESH_INTERVAL_MS = 60_000;

function feed<T>() {
  return signal<Feed<T>>(emptyFeed());
}

function emptyFeed<T>(): Feed<T> {
  return { rows: [], cursor: null, phase: "idle", pages: 0, refreshedAt: 0 };
}

/** Local captures must never turn a production directory into a loopback link. */
export function discoveryDestination(
  origin: string,
  path: string,
  locale: "en" | "ar",
  development: boolean,
  browserHostname: string,
): URL | null {
  try {
    const exactLoopback = (host: string) =>
      ["localhost", "127.0.0.1", "[::1]"].includes(host.toLowerCase());
    // Inspect the original hostname too: URL canonicalizes numeric aliases such as 127.1.
    const rawHost = origin.match(/^https?:\/\/(\[[^\]]+\]|[^:/?#@]+)(?::\d+)?\/?$/i)?.[1];
    if (!rawHost) return null;
    const shop = new URL(origin);
    const local = exactLoopback(rawHost);
    if (
      shop.username || shop.password || shop.pathname !== "/" || shop.search || shop.hash ||
      !path.startsWith("/") ||
      (exactLoopback(shop.hostname) && !local) ||
      shop.hostname.endsWith(".localhost") ||
      (local
        ? !development || !exactLoopback(browserHostname) || !["http:", "https:"].includes(shop.protocol)
        : shop.protocol !== "https:")
    ) return null;
    const url = new URL(path, shop);
    if (url.origin !== shop.origin || url.username || url.password) return null;
    url.searchParams.set("lang", locale);
    return url;
  } catch {
    return null;
  }
}

@Component({
  schemas: [CUSTOM_ELEMENTS_SCHEMA],
  imports: [AppImageComponent, SkeletonComponent],
  selector: "cj-discovery",
  templateUrl: "./discovery.html",
  styleUrl: "./discovery.scss",
})
export class Discovery implements OnInit {
  readonly lang = input<"en" | "ar">("en");
  readonly sampleImage = computed(() => '/tour-screens/user-shop-native-' + this.lang() + '.webp');
  readonly sampleSources = computed(() => screenImageSources(this.sampleImage(), 1440));
  private readonly api = inject(PlatformApi);
  readonly sellerStep = signal<'application' | 'verification' | 'submitted'>('application');
  readonly sellerBusy = signal(false);
  readonly sellerError = signal(false);

  applyAsSeller(event: SubmitEvent, form: HTMLFormElement): void {
    event.preventDefault();
    if (this.sellerBusy()) return;
    const payload = Object.fromEntries(
      [...new FormData(form)].map(([key, value]) => [key, String(value)]),
    );
    const verification = this.sellerStep() === 'verification';
    this.sellerBusy.set(true);
    this.sellerError.set(false);
    const request = verification ? this.api.verifySeller(payload) : this.api.applyAsSeller(payload);
    request.pipe(takeUntilDestroyed(this.destroyRef)).subscribe({
      next: () => {
        this.sellerStep.set(verification ? 'submitted' : 'verification');
        this.sellerBusy.set(false);
      },
      error: () => {
        this.sellerError.set(true);
        this.sellerBusy.set(false);
      },
    });
  }
  private readonly destroyRef = inject(DestroyRef);
  private readonly document = inject(DOCUMENT);
  private readonly imagePreview = viewChild<ElementRef<HTMLDialogElement>>('imagePreview');
  private readonly queryInput = new Subject<string>();
  private readonly queryChanged = new Subject<void>();
  readonly query = signal('');
  readonly view = signal<View>("stores");
  readonly imageOffer = signal<PublicOffer | null>(null);
  readonly imageFailed = signal(false);
  private readonly storeFeed = feed<PublicStore>();
  private readonly offerFeed = feed<PublicOffer>();
  readonly current = computed(() =>
    this.view() === "stores" ? this.storeFeed() : this.offerFeed(),
  );

  readonly stores = computed(() =>
    this.storeFeed().rows.flatMap((store) => {
      const url = this.destination(store.shop_url);
      if (!url) return [];
      return [
        {
          reference: store.reference,
          name: this.name(store.name) || url.hostname,
          url: url.href,
          host: url.host,
        },
      ];
    }),
  );
  readonly offers = computed(() =>
    this.offerFeed().rows.flatMap((offer) => {
      const url = this.destination(offer.shop_url, offer.product_path);
      return url ? [{ ...offer, url: url.href }] : [];
    }),
  );
  readonly groups = computed(() => {
    const groups = new Map<
      string,
      { key: string; name: string; store: string; url: string }
    >();
    for (const offer of this.offers()) {
      const name = this.name(offer.seller);
      const url = this.destination(offer.shop_url);
      if (!name || !url) continue;
      const key = offer.seller_reference ?? JSON.stringify([
        url.origin, offer.seller?.["en"] ?? "", offer.seller?.["ar"] ?? "",
      ]);
      groups.set(key, {
        key,
        name,
        store: this.name(offer.store) || url.hostname,
        url: url.href,
      });
    }
    return [...groups.values()];
  });

  ngOnInit() {
    this.load();
    this.queryInput.pipe(
      map((value) => value.trim()),
      debounceTime(250),
      distinctUntilChanged(),
      takeUntilDestroyed(this.destroyRef),
    ).subscribe((query) => {
      if (query === this.query()) return;
      this.queryChanged.next();
      this.query.set(query);
      this.storeFeed.set(emptyFeed());
      this.offerFeed.set(emptyFeed());
      this.closeWithdrawnImage();
      this.load();
    });
    if (!this.document.defaultView) return;
    merge(
      timer(REFRESH_INTERVAL_MS, REFRESH_INTERVAL_MS),
      fromEvent(this.document, 'visibilitychange'),
    ).pipe(
      filter(() => this.document.visibilityState === 'visible'),
      takeUntilDestroyed(this.destroyRef),
    ).subscribe(() => this.refreshIfDue());
  }

  search(value: string): void {
    this.queryInput.next(value);
  }
  t(en: string, ar: string) {
    return this.lang() === "ar" ? ar : en;
  }
  openImage(dialog: HTMLDialogElement, offer: PublicOffer) {
    if (!offer.image) return;
    this.imageFailed.set(false);
    this.imageOffer.set(offer);
    dialog.showModal();
  }
  name(names: Record<string, string> | null) {
    return (
      names?.[this.lang()]?.trim() ||
      names?.["en"]?.trim() ||
      names?.["ar"]?.trim() ||
      ""
    );
  }
  private destination(origin: string, path = "/"): URL | null {
    return discoveryDestination(origin, path, this.lang(), isDevMode(), window.location.hostname);
  }
  select(view: View) {
    this.view.set(view);
    if (this.current().phase === "idle") this.load();
    else this.refreshIfDue();
  }

  private refreshIfDue(): void {
    const current = this.current();
    if (current.pages > 0 && current.phase !== 'loading'
      && Date.now() - current.refreshedAt >= REFRESH_INTERVAL_MS) {
      this.load(false, current.pages);
    }
  }

  load(more = false, pages = 1) {
    const query = this.query();
    if (this.view() === "stores") {
      this.loadPages(this.storeFeed, more, pages, (after) =>
        (query ? this.api.discoverStores(after, query) : this.api.discoverStores(after))
          .pipe(
            map((r) => ({ rows: r.items, cursor: r.pagination?.next_cursor as number | null })),
          ),
      );
    } else {
      this.loadPages(this.offerFeed, more, pages, (after) =>
        (query ? this.api.discover(after, query) : this.api.discover(after))
          .pipe(
            map((r) => ({ rows: r.items, cursor: r.pagination?.next_cursor as number | null })),
          ),
        () => this.closeWithdrawnImage(),
      );
    }
  }

  private closeWithdrawnImage(): void {
    const offer = this.imageOffer();
    if (offer && !this.offerFeed().rows.some(({ reference }) => reference === offer.reference)) {
      this.imagePreview()?.nativeElement.close();
      this.imageOffer.set(null);
    }
  }

  private loadPages<T extends { reference: string }>(
    feed: WritableSignal<Feed<T>>,
    more: boolean,
    pages: number,
    request: (after: number) => Observable<Page<T>>,
    onUpdate?: () => void,
  ) {
    const previous = feed();
    const after = more ? previous.cursor : 0;
    if (previous.phase === "loading" || after === null) return;
    const requestedAt = Date.now();
    // Load more from the server cursor, but recheck every loaded page from the
    // beginning when refreshing. Keep the current reading position in the list.
    const readPage = (cursor: number) => request(cursor).pipe(map((result) => {
      if (!Array.isArray(result.rows) ||
          (result.cursor !== null && (!Number.isSafeInteger(result.cursor) || result.cursor <= cursor))) {
        throw new Error('The discovery page has an invalid cursor.');
      }
      return result;
    }));
    feed.set({ ...previous, phase: "loading" });
    readPage(after)
      .pipe(
        expand((page, index) => {
          const scanSparsePage = page.rows.length === 0 && index + 1 < Math.max(pages, 5);
          return page.cursor !== null && (index + 1 < pages || scanSparsePage)
            ? readPage(page.cursor)
            : EMPTY;
        }),
        reduce((result, page) => {
          for (const row of page.rows) result.rows.set(row.reference, row);
          result.cursor = page.cursor;
          result.pages++;
          return result;
        }, {
          rows: new Map((more ? previous.rows : []).map((row) => [row.reference, row])),
          cursor: after as number | null,
          pages: more ? previous.pages : 0,
        }),
        takeUntil(this.queryChanged),
        takeUntilDestroyed(this.destroyRef),
      )
      .subscribe({
        next: ({ rows, cursor, pages: loadedPages }) => {
          feed.set({
            rows: [...rows.values()],
            cursor,
            pages: loadedPages,
            refreshedAt: more ? previous.refreshedAt : requestedAt,
            phase: "ready",
          });
          onUpdate?.();
        },
        error: () => {
          feed.set(more
            ? { ...previous, phase: "error" }
            : { rows: [], cursor: null, phase: "error", pages: 0, refreshedAt: 0 });
          onUpdate?.();
        },
      });
  }
}
