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
