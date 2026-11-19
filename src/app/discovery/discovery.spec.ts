import { TestBed } from "@angular/core/testing";
import { of, Subject, throwError } from "rxjs";
import { Discovery, discoveryDestination } from "./discovery";
import { CustomerPurchases } from "./customer-purchases";
import { PlatformApi, PublicOffer, PurchaseSummary } from "../platform-api";

describe("Opt-in discovery and private purchase summaries", () => {
  it("permits exact loopback store handoff only in a local development browser", () => {
    for (const host of ["localhost", "127.0.0.1", "[::1]"]) {
      expect(discoveryDestination(`http://${host}:4300`, "/product/selected", "ar", true, host)?.href)
        .toBe(`http://${host}:4300/product/selected?lang=ar`);
      expect(discoveryDestination(`https://${host}:4300`, "/", "en", false, host)).toBeNull();
      expect(discoveryDestination(`http://${host}:4300`, "/", "en", true, "cartjoin.example")).toBeNull();
    }
    expect(discoveryDestination("https://shop.example.test", "/product/selected", "en", false, "cartjoin.example")?.href)
      .toBe("https://shop.example.test/product/selected?lang=en");
  });
  it("rejects unsafe origins and destinations even during local development", () => {
    for (const origin of [
      "http://shop.example.test", "http://127.1:4300", "http://2130706433:4300", "http://0x7f000001:4300",
      "https://127.1:4300", "https://shop.localhost", "https://user:secret@shop.example.test",
      "https://shop.example.test/path", "https://shop.example.test?redirect=local", "https://shop.example.test#local",
      "javascript:alert(1)", "http://localhost.evil.example:4300", "http://localhost:4300/../",
    ]) expect(discoveryDestination(origin, "/", "en", true, "localhost")).toBeNull();
    for (const path of ["//evil.example/product", "https://evil.example/product", "/\\evil.example/product"])
      expect(discoveryDestination("https://shop.example.test", path, "en", true, "localhost")).toBeNull();
  });
  const offer: PublicOffer = {
    reference: "1",
    name: { en: "Selected product", ar: "منتج مختار" },
    store: { en: "Approved store", ar: "متجر معتمد" },
    seller: null,
    image: null,
    shop_url: "https://shop.example.test",
    product_path: "/product/selected",
  };
  it("preserves Arabic destination and follows the public cursor without claiming a checkout price", () => {
    const api = {
      discoverStores: vi
        .fn()
        .mockReturnValue(of({ data: { stores: [], next_cursor: null } })),
      discover: vi
        .fn()
        .mockReturnValueOnce(of({ data: { offers: [offer], next_cursor: 25 } }))
        .mockReturnValueOnce(of({ data: { offers: [], next_cursor: null } })),
    };
    TestBed.configureTestingModule({
      providers: [{ provide: PlatformApi, useValue: api }],
    });
    const fixture = TestBed.createComponent(Discovery);
    fixture.componentRef.setInput("lang", "ar");
    fixture.detectChanges();
    fixture.componentInstance.select("offers");
    fixture.detectChanges();
    expect(fixture.nativeElement.textContent).toContain("منتج مختار");
    expect(
      fixture.nativeElement.querySelector(".offer-link").getAttribute("href"),
    ).toBe("https://shop.example.test/product/selected?lang=ar");
    expect(fixture.nativeElement.textContent).toContain(
      "لمعرفة السعر والتوافر",
    );
    fixture.componentInstance.load(true);
    expect(api.discover).toHaveBeenLastCalledWith(25);
    expect(fixture.componentInstance.offers()).toHaveLength(1);
  });
  it("renders a retry instead of claiming that an unavailable directory is empty", () => {
    const api = {
      discoverStores: vi
        .fn()
        .mockReturnValueOnce(throwError(() => new Error("offline")))
        .mockReturnValueOnce(of({ data: { stores: [], next_cursor: null } })),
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
      fixture.nativeElement.querySelector('a[href="/en/workspace#shop"]'),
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
  it("discards an old customer response when the signed-in session changes", () => {
    const first = new Subject<unknown>();
    const second = new Subject<unknown>();
    const api = {
      purchases: vi.fn().mockReturnValueOnce(first).mockReturnValueOnce(second),
    };
    TestBed.configureTestingModule({
      providers: [{ provide: PlatformApi, useValue: api }],
    });
    const fixture = TestBed.createComponent(CustomerPurchases);
    fixture.componentRef.setInput("token", "first-session");
    fixture.detectChanges();
    fixture.componentRef.setInput("token", "second-session");
    fixture.detectChanges();
    second.next({
      data: {
        data: [],
        pagination: { current_page: 1, last_page: 1, total: 0 },
      },
    });
    first.next({
      data: {
        data: [{ reference: "private-first-customer" }],
        pagination: { current_page: 1, last_page: 1, total: 1 },
      },
    });
    fixture.detectChanges();
    expect(fixture.nativeElement.textContent).not.toContain(
      "private-first-customer",
    );
    expect(api.purchases).toHaveBeenLastCalledWith("second-session", 1);
  });

  it("keeps the purchase reference and language when linking to a storefront", () => {
    const order: PurchaseSummary = {
      reference: "ORD / 001",
      storefront_origin: "https://shop.example.test",
      store: { en: "Approved store", ar: "متجر معتمد" },
      status: "CONFIRMED",
      payment_status: "PAID",
      shipping_status: "PENDING",
      total: "100.00",
      currency: "EGP",
      placed_at: null,
    };
    const api = {
      purchases: vi.fn().mockReturnValue(of({
        data: {
          data: [
            { ...order, invoice_id: 71 },
            { ...order, reference: "ORD-002", invoice_id: 72, storefront_origin: "http://other.example.test" },
            { ...order, reference: "ORD-003", invoice_id: 73, storefront_origin: undefined },
            { ...order, reference: "ORD / 004", storefront_origin: "https://another.example.test" },
            { ...order, reference: "ORD-005", invoice_id: null },
          ],
          pagination: { current_page: 1, last_page: 1, total: 2 },
        },
      })),
    };
    TestBed.configureTestingModule({
      providers: [{ provide: PlatformApi, useValue: api }],
    });
    const fixture = TestBed.createComponent(CustomerPurchases);
    fixture.componentRef.setInput("lang", "ar");
    fixture.componentRef.setInput("token", "fixture-token");
    fixture.detectChanges();

    const links = (fixture.nativeElement as HTMLElement).querySelectorAll<HTMLAnchorElement>(".store-order a");
    expect(links).toHaveLength(2);
    const url = new URL(links[0].href);
    expect(url.origin).toBe(order.storefront_origin);
    expect(url.pathname).toBe("/account/invoices/71");
    expect(Object.fromEntries(url.searchParams)).toEqual({ lang: "ar" });
    expect(links[0].getAttribute("referrerpolicy")).toBe("no-referrer");
    const legacy = new URL(links[1].href);
    expect(legacy.origin).toBe("https://another.example.test");
    expect(legacy.pathname).toBe("/account/orders");
    expect(Object.fromEntries(legacy.searchParams)).toEqual({ order: "ORD / 004", lang: "ar" });
    expect(fixture.nativeElement.textContent.match(/رابط المتجر غير متاح/g)).toHaveLength(3);
  });

  it("rejects a non-advancing cursor without discarding already loaded offers", () => {
    const api = {
      discoverStores: vi.fn().mockReturnValue(of({ data: { stores: [], next_cursor: null } })),
      discover: vi.fn()
        .mockReturnValueOnce(of({ data: { offers: [offer], next_cursor: 25 } }))
        .mockReturnValueOnce(of({ data: { offers: [{ ...offer, reference: "2" }], next_cursor: 25 } })),
    };
    TestBed.configureTestingModule({ providers: [{ provide: PlatformApi, useValue: api }] });
    const fixture = TestBed.createComponent(Discovery);
    fixture.detectChanges();
    fixture.componentInstance.select("offers");
    fixture.componentInstance.load(true);
    fixture.detectChanges();
    expect(fixture.componentInstance.current().phase).toBe("error");
    expect(fixture.componentInstance.offers()).toHaveLength(1);
    expect(fixture.nativeElement.querySelector('[role="alert"]')).not.toBeNull();
  });

  it("gives identically named sellers independent stable keys across stores", () => {
    const seller = { en: "Shared seller", ar: "بائع مشترك" };
    const api = {
      discoverStores: vi.fn().mockReturnValue(of({ data: { stores: [], next_cursor: null } })),
      discover: vi.fn().mockReturnValue(of({ data: { offers: [
        { ...offer, seller },
        { ...offer, reference: "2", seller, shop_url: "https://another.example.test" },
      ], next_cursor: null } })),
    };
    TestBed.configureTestingModule({ providers: [{ provide: PlatformApi, useValue: api }] });
    const fixture = TestBed.createComponent(Discovery);
    fixture.detectChanges();
    fixture.componentInstance.select("sellers");
    fixture.detectChanges();
    expect(fixture.componentInstance.groups()).toHaveLength(2);
    expect(new Set(fixture.componentInstance.groups().map((row) => row.key)).size).toBe(2);
  });

});
