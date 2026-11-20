# AGENTS.md

This Angular app hosts CartJoin's public site, plans, store directory and
assisted merchant applications. Start with `README.md` and `package.json`.

- Check `src/app/platform-api.ts` and the matching routes and API resources in
  `../CartJoin-Backend` before changing requests or responses.
- Keep English and Arabic routes, direction and page metadata in sync. For new
  public pages, check the static renderer in `scripts/render-public-pages.mjs`.
- Follow `scripts/product-demo/README.md` for demo configuration. The demo
  reads built tenant dashboard, vendor dashboard and storefront bundles from
  the sibling repositories.
- Use `bun run typecheck`, `bun run test` and `bun run build` for the relevant
  checks.
