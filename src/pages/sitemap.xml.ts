import type { APIRoute } from 'astro';
import { getPosts } from '../lib/db';
import { errorResponse } from '../lib/validation';
import type { Env, Post } from '../lib/types';
import { xmlEscape } from './rss.xml';

export const prerender = false;

export function sitemapXml(origin: string, paths: string[]): string {
  const urls = paths.map(path => `<url><loc>${xmlEscape(new URL(path, origin).href)}</loc></url>`).join('');
  return `<?xml version="1.0" encoding="UTF-8"?>\n<urlset xmlns="http://www.sitemaps.org/schemas/sitemap/0.9">${urls}</urlset>`;
}

export const GET: APIRoute = async ({ locals, url }) => {
  try {
    const db = (locals.env as Env).DB;
    const posts: Post[] = [];
    let page = 1;
    let pages = 1;
    while (page <= pages) {
      const result = await getPosts(db, { limit: 30, page, sort: 'newest' });
      posts.push(...result.posts);
      pages = result.pages;
      page += 1;
    }
    const paths = ['/', '/about', ...posts.map(post => `/post/${post.slug}`)];
    const xml = sitemapXml(url.origin, paths);
    return new Response(xml, { headers: { 'Content-Type': 'application/xml; charset=utf-8', 'Cache-Control': 'public, max-age=60', 'X-Content-Type-Options': 'nosniff' } });
  } catch (error) { return errorResponse(error); }
};
