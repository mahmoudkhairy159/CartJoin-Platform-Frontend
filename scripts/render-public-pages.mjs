import { readFile, writeFile, mkdir } from 'node:fs/promises';
import { resolve, join } from 'node:path';
import { indexablePages, publicPageStructuredData } from '../src/app/page-structured-data.mts';

const output = resolve(process.argv[2] ?? 'dist/cartjoin-platform/browser');
const shell = await readFile(join(output, 'index.html'), 'utf8');
const pages = JSON.parse(await readFile('src/app/page-meta.json', 'utf8'));
const publicUrl = process.env.PLATFORM_PUBLIC_ORIGIN ? new URL(process.env.PLATFORM_PUBLIC_ORIGIN) : null;
if (publicUrl && !['http:', 'https:'].includes(publicUrl.protocol)) {
  throw new Error('PLATFORM_PUBLIC_ORIGIN must use HTTP or HTTPS.');
}
const origin = publicUrl?.origin ?? '';
const routes = indexablePages;
const path = (language, page) => '/' + language + (page === 'home' ? '' : '/' + page);
const escape = value => value.replaceAll('&', '&amp;').replaceAll('"', '&quot;').replaceAll('<', '&lt;').replaceAll('>', '&gt;');
for (const language of ['en', 'ar']) {
  for (const [page, translations] of Object.entries(pages)) {
    const meta = translations[language];
    const url = path(language, page);
    const title = escape(meta.title) + ' | CartJoin';
    const tags = [
      `<meta name="description" content="${escape(meta.description)}">`,
      `<meta name="robots" content="${routes.includes(page) ? 'index' : 'noindex'},follow">`,
      `<meta property="og:title" content="${title}">`,
      `<meta property="og:description" content="${escape(meta.description)}">`,
      '<meta property="og:type" content="website">',
      '<noscript><style>main[data-static-summary]{display:block}</style></noscript>',
      `<meta property="og:locale" content="${language === 'ar' ? 'ar_EG' : 'en_US'}">`,
      `<link rel="canonical" href="${escape(origin + url)}">`,
      ...['en','ar'].map(lang => `<link rel="alternate" hreflang="${lang}" href="${escape(origin + path(lang,page))}">`),
    ];
    if (routes.includes(page)) {
      const structured = publicPageStructuredData(meta.title, meta.description, language, origin + url);
      tags.push('<script id="cartjoin-page-schema" type="application/ld+json">' +
        JSON.stringify(structured).replaceAll('<', '\\u003c') + '</script>');
    }
    if (origin) tags.push(`<meta property="og:url" content="${escape(origin+url)}">`);
    const links = routes.map(route => `<a href="${path(language, route)}">${escape(pages[route][language].title)}</a>`).join(' · ');
    const html = shell.replace(/<html[^>]*>/, `<html lang="${language}" dir="${language==='ar'?'rtl':'ltr'}">`)
      .replace(/<title>.*?<\/title>/s, `<title>${title}</title>`).replace('</head>', tags.join('\n')+'</head>')
      .replace('<app-root></app-root>', `<app-root><main data-static-summary><h1>${escape(meta.title)}</h1><p>${escape(meta.description)}</p><nav>${links}</nav></main></app-root>`);
    const folder = join(output, url);
    await mkdir(folder,{recursive:true});
    await writeFile(join(folder,'index.html'),html);
    if (page === 'workspace') {
      const docs = join(output, 'docs', language);
      await mkdir(docs, {recursive:true});
      await writeFile(join(docs, 'index.html'), html);
    }
    if (page==='home' && language==='en') await writeFile(join(output,'index.html'),html);
  }
}
const sitemap = origin && `<?xml version="1.0" encoding="UTF-8"?><urlset xmlns="http://www.sitemaps.org/schemas/sitemap/0.9">${['en','ar'].flatMap(lang=>routes.map(page=>`<url><loc>${escape(origin+path(lang,page))}</loc></url>`)).join('')}</urlset>`;
if (sitemap) await writeFile(join(output,'sitemap.xml'),sitemap);
await writeFile(join(output,'robots.txt'),'User-agent: *\nAllow: /\n'+(sitemap?'Sitemap: '+origin+'/sitemap.xml\n':''));
