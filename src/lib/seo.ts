export const WALL_PAGE_SIZE = 28;

// Only content-defining filters belong in the public URL. Ignore tracking parameters.
export function wallPath(page: number, category = '', topic = '') {
  const params = new URLSearchParams();
  if (topic) params.set('topic', topic);
  else if (category) params.set('category', category);
  if (page > 1) params.set('page', String(page));
  return params.size ? `/?${params}` : '/';
}

// JSON-LD is embedded in a raw script element, including author-provided titles.
export function jsonLd(value: object) {
  return JSON.stringify({ '@context': 'https://schema.org', ...value }).replaceAll('<', '\\u003c');
}
