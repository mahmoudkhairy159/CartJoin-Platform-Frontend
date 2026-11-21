import { AppImageComponent } from '@cartjoin/dashboard-core/image';
import { SkeletonComponent } from '@cartjoin/dashboard-core/skeleton';
import {
  Component, CUSTOM_ELEMENTS_SCHEMA,
  computed,
  DestroyRef,
  inject,
  input,
  isDevMode,
  OnInit,
  signal,
  WritableSignal,
} from "@angular/core";
import { takeUntilDestroyed } from "@angular/core/rxjs-interop";
import { map, Observable } from "rxjs";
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
}
function feed<T>() {
  return signal<Feed<T>>({ rows: [], cursor: null, phase: "idle" });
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
  private readonly destroyRef = inject(DestroyRef);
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
      const key = JSON.stringify([
        url.origin,
        offer.seller?.["en"] ?? "",
        offer.seller?.["ar"] ?? "",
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
  }
  load(more = false) {
    if (this.view() === "stores") {
      this.loadPage(this.storeFeed, more, (after) =>
        this.api
          .discoverStores(after)
          .pipe(
            map((r) => ({ rows: r.items, cursor: r.pagination?.next_cursor as number | null })),
          ),
      );
    } else {
      this.loadPage(this.offerFeed, more, (after) =>
        this.api
          .discover(after)
          .pipe(
            map((r) => ({ rows: r.items, cursor: r.pagination?.next_cursor as number | null })),
          ),
      );
    }
  }
  private loadPage<T>(
    feed: WritableSignal<Feed<T>>,
    more: boolean,
    request: (after: number) => Observable<Page<T>>,
  ) {
    const previous = feed();
    const after = more ? previous.cursor : 0;
    if (previous.phase === "loading" || after === null) return;
    feed.set({ ...previous, phase: "loading" });
    request(after)
      .pipe(takeUntilDestroyed(this.destroyRef))
      .subscribe({
        next: ({ rows, cursor }) => {
          if (
            !Array.isArray(rows) ||
            (cursor !== null &&
              (!Number.isSafeInteger(cursor) || cursor <= after))
          ) {
            feed.set({ ...previous, phase: "error" });
            return;
          }
          feed.set({
            rows: more ? [...previous.rows, ...rows] : rows,
            cursor,
            phase: "ready",
          });
        },
        error: () => feed.set({ ...previous, phase: "error" }),
      });
  }
}
