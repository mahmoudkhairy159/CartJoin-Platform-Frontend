import { TestBed } from "@angular/core/testing";
import { provideHttpClient } from "@angular/common/http";
import {
  HttpTestingController,
  provideHttpClientTesting,
} from "@angular/common/http/testing";
import { of, throwError } from "rxjs";
import { Discovery } from "./discovery";
import { PlatformApi, PublicOffer } from "../platform-api";

const cursor = (next_cursor: number | null) => ({ mode: 'cursor', per_page: 24, next_cursor, prev_cursor: null });

describe("Public storefront directory", () => {
  const offer: PublicOffer = {
    reference: "1",
    name: { en: "Selected product", ar: "منتج مختار" },
    store: { en: "Approved store", ar: "متجر معتمد" },
    seller: null,
    image: null,
    shop_url: "https://shop.example.test",
    product_path: "/product/selected",
  };
  it("renders a retry instead of claiming that an unavailable directory is empty", () => {
    const api = {
      discoverStores: vi
        .fn()
        .mockReturnValueOnce(throwError(() => new Error("offline")))
        .mockReturnValueOnce(of({ items: [], pagination: cursor(null) })),
    };
    TestBed.configureTestingModule({
      providers: [{ provide: PlatformApi, useValue: api }],
    });
    const fixture = TestBed.createComponent(Discovery);
    fixture.detectChanges();
    expect(
      fixture.nativeElement.querySelector('[role="alert"]'),
    ).not.toBeNull();
    expect(fixture.nativeElement.textContent).not.toContain(
      "There are no published stores",
    );
    expect(
      fixture.nativeElement.querySelector('a[href="/docs/en#shop"]'),
    ).not.toBeNull();
    fixture.nativeElement.querySelector(".retry button").click();
    fixture.detectChanges();
    expect(fixture.nativeElement.textContent).toContain(
      "There are no published stores",
    );
    expect(
      fixture.nativeElement.querySelector('a[href="/en/plans"]'),
    ).not.toBeNull();
  });
  it("starts with approved stores from the anonymous API independently of product offers", () => {
    TestBed.configureTestingModule({
      providers: [provideHttpClient(), provideHttpClientTesting()],
    });
    const http = TestBed.inject(HttpTestingController);
    const fixture = TestBed.createComponent(Discovery);
    fixture.componentRef.setInput("lang", "ar");
    fixture.detectChanges();
    const first = http.expectOne("/api/platform/v1/discovery/stores?after=0");
    expect(first.request.method).toBe("GET");
    expect(first.request.headers.has("Authorization")).toBe(false);
    expect(fixture.nativeElement.querySelector("h1").textContent).toContain(
      "متاجر على كارت جوين",
    );
    expect(
      fixture.nativeElement.querySelector('[role="status"]'),
    ).not.toBeNull();
    expect(
      fixture.nativeElement.querySelector('a[href="/docs/ar#shop"]'),
    ).not.toBeNull();
    // A page may become empty between approval checks while retaining its continuation.
    first.flush({ data: { data: [], pagination: cursor(12) } });
    fixture.detectChanges();
    expect(fixture.nativeElement.textContent).not.toContain(
      "لا توجد متاجر منشورة",
    );
    // The directory follows a sparse page automatically, without a second user action.
    expect(fixture.nativeElement.querySelector(".load-more")).toBeNull();
    http.expectOne("/api/platform/v1/discovery/stores?after=12").flush({
      data: {
        data: [
          {
            reference: "17",
            name: { en: "First shop", ar: "المتجر الأول" },
            shop_url: "https://first.example.test",
          },
          {
            reference: "23",
            name: { en: "Second shop" },
            shop_url: "https://second.example.test/",
          },
          {
            reference: "27",
            name: { en: "Invalid origin" },
            shop_url: "http://invalid.example.test",
          },
        ],
        pagination: cursor(null),
      },
    });
    fixture.detectChanges();
    const links = Array.from(
      fixture.nativeElement.querySelectorAll(".store-link"),
    ) as HTMLAnchorElement[];
    expect(
      links.map((link) => [
        link.querySelector("strong")?.textContent,
        link.href,
      ]),
    ).toEqual([
      ["المتجر الأول", "https://first.example.test/?lang=ar"],
      ["Second shop", "https://second.example.test/?lang=ar"],
    ]);
    expect(
      fixture.nativeElement.querySelector('a[href="/ar/plans"]'),
    ).not.toBeNull();
    http.expectNone("/api/platform/v1/discovery?after=0");
    http.verify();
  });
  it("leaves store and offer pagination independent and restricts product links to their store", () => {
    const api = {
      discoverStores: vi
        .fn()
        .mockReturnValueOnce(of({
          items: [{ reference: "17", name: { en: "Approved store" }, shop_url: offer.shop_url }],
          pagination: cursor(42),
        }))
        .mockReturnValueOnce(of({ items: [], pagination: cursor(null) })),
      discover: vi.fn().mockReturnValue(
        of({
          items: [
              offer,
              {
                ...offer,
                reference: "2",
                product_path: "//elsewhere.example.test/product",
              },
          ],
          pagination: cursor(null),
        }),
      ),
    };
    TestBed.configureTestingModule({
      providers: [{ provide: PlatformApi, useValue: api }],
    });
    const fixture = TestBed.createComponent(Discovery);
    fixture.detectChanges();
    fixture.nativeElement
      .querySelectorAll(".directory-views button")[1]
      .click();
    fixture.detectChanges();
    expect(fixture.nativeElement.querySelectorAll(".offer-link")).toHaveLength(
      1,
    );
    expect(api.discover).toHaveBeenCalledWith(0);
    fixture.componentInstance.select("stores");
    fixture.detectChanges();
    fixture.nativeElement.querySelector(".load-more").click();
    expect(api.discoverStores).toHaveBeenLastCalledWith(42);
    expect(api.discoverStores).toHaveBeenCalledTimes(2);
    expect(api.discover).toHaveBeenCalledTimes(1);
  });
});
