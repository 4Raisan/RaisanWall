import type { APIRoute } from 'astro';
import { requireAuth } from '../../../lib/auth';
import { createClaimed, getClaimed } from '../../../lib/db';
import { errorResponse, json, readJson, validateClaimed } from '../../../lib/validation';
import type { Env } from '../../../lib/types';

export const prerender = false;

/**
 * Claimed offers Rashen approved.
 *
 * GET is public and returns `{ claimed: [...] }` ordered by end date.
 * POST uses the same auth as /api/posts: `Authorization: Bearer $AGENT_TOKEN`,
 * or the `raisanwall_session` cookie with a matching Origin.
 *
 * POST body:
 * {
 *   "title": string,     // 1–40 characters
 *   "ends_on": string,   // calendar date YYYY-MM-DD
 *   "logo": string       // /media/{uuid}.png from POST /api/media, /claimed/..., or HTTPS
 * }
 */
export const GET: APIRoute = async ({ locals }) => {
  try {
    return json({ claimed: await getClaimed((locals.env as Env).DB) }, 200, { 'Cache-Control': 'public, max-age=30' });
  } catch (error) { return errorResponse(error); }
};

export const POST: APIRoute = async ({ request, locals }) => {
  try {
    const env = locals.env as Env;
    const denied = await requireAuth(request, env);
    if (denied) return denied;
    return json({ claimed: await createClaimed(env.DB, validateClaimed(await readJson(request))) }, 201);
  } catch (error) { return errorResponse(error); }
};
