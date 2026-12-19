import type { APIRoute } from 'astro';
import { WALL_PAGE_SIZE, wallPath } from '../lib/seo';
import { getSitemapPosts } from '../lib/db';
import { errorResponse } from '../lib/validation';
import type { Env } from '../lib/types';
import { xmlEscape } from './rss.xml';

export const prerender = false;

export function sitemapXml(origin: string, paths: string[], modified = new Map<string, string>()): string {
  const urls = paths.map(path => {
    const date = modified.get(path);
    const lastmod = date ? `<lastmod>${xmlEscape(date)}</lastmod>` : '';
    return `<url><loc>${xmlEscape(new URL(path, origin).href)}</loc>${lastmod}</url>`;
  }).join('');
  return `<?xml version="1.0" encoding="UTF-8"?>\n<urlset xmlns="http://www.sitemaps.org/schemas/sitemap/0.9">${urls}</urlset>`;
}

export const GET: APIRoute = async ({ locals, url }) => {
  try {
    const db = (locals.env as Env).DB;
    const posts = await getSitemapPosts(db);
    const paths = ['/', '/about'];
    const modified = new Map<string, string>();
    const counts = new Map<string, number>();
    for (const post of posts) {
      const path = `/post/${post.slug}`;
      paths.push(path);
      counts.set(post.category, (counts.get(post.category) ?? 0) + 1);
      const timestamp = Math.max(Date.parse(post.updated_at), Date.parse(post.published_at!));
      if (Number.isFinite(timestamp)) modified.set(path, new Date(timestamp).toISOString());
    }
    for (let page = 2; page <= Math.ceil(posts.length / WALL_PAGE_SIZE); page++) paths.push(wallPath(page));
    for (const [category, count] of counts) {
      for (let page = 1; page <= Math.ceil(count / WALL_PAGE_SIZE); page++) paths.push(wallPath(page, category));
    }
    const xml = sitemapXml(url.origin, paths, modified);
    return new Response(xml, { headers: { 'Content-Type': 'application/xml; charset=utf-8', 'Cache-Control': 'public, max-age=60', 'X-Content-Type-Options': 'nosniff' } });
  } catch (error) { return errorResponse(error); }
};
