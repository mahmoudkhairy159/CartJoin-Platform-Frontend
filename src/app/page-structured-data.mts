export const indexablePages = ['home', 'features', 'plans', 'discover', 'workspace'];

export function platformPagePath(language: string, page: string): string {
  if (page === 'workspace') return '/docs/' + language;
  return '/' + language + (page === 'home' ? '' : '/' + page);
}

export function publicPageStructuredData(title: string, description: string, language: string, url: string) {
  return {
    '@context': 'https://schema.org',
    '@type': 'WebPage',
    name: title,
    description,
    inLanguage: language,
    url,
    isPartOf: {
      '@type': 'WebSite',
      name: 'CartJoin',
    },
  };
}
