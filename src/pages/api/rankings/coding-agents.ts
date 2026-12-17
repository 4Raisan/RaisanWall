import type { APIRoute } from 'astro';
import { requireAuth } from '../../../lib/auth';
import { getCodingAgentRanking, readCodingAgentRanking, saveCodingAgentRanking } from '../../../lib/db';
import { errorResponse, json, readJson, validateRankingUpdate } from '../../../lib/validation';
import type { Env } from '../../../lib/types';

export const prerender = false;

/**
 * Coding-agent ranking shown on Thoughts.
 *
 * GET is public. PUT and PATCH use the same auth as /api/posts:
 * `Authorization: Bearer $AGENT_TOKEN`, or the `raisanwall_session` cookie with a matching Origin.
 *
 * Rank is the `items` array order (first item is rank 1).
 * PUT requires `items`. Omitted `title` / `best_brain` stay as they are.
 * PATCH changes only keys you send. `best_brain: ""` or null hides the callout.
 * Optional `expected_updated_at` is the `updated_at` from the last read, or null before the first save.
 *
 * {
 *   "title"?: string,
 *   "best_brain"?: string | null,
 *   "items"?: [{ "name": string, "note"?: string, "tag"?: string }],
 *   "expected_updated_at"?: string | null
 * }
 */
export const GET: APIRoute = async ({ locals }) => {
  try {
    return json(await getCodingAgentRanking((locals.env as Env).DB), 200, { 'Cache-Control': 'public, max-age=60' });
  } catch (error) { return errorResponse(error); }
};

async function write(request: Request, env: Env, mode: 'put' | 'patch'): Promise<Response> {
  const denied = await requireAuth(request, env);
  if (denied) return denied;
  const current = await readCodingAgentRanking(env.DB);
  const next = validateRankingUpdate(await readJson(request), current, mode);
  return json(await saveCodingAgentRanking(env.DB, next));
}

export const PUT: APIRoute = async ({ request, locals }) => {
  try { return await write(request, locals.env as Env, 'put'); }
  catch (error) { return errorResponse(error); }
};

export const PATCH: APIRoute = async ({ request, locals }) => {
  try { return await write(request, locals.env as Env, 'patch'); }
  catch (error) { return errorResponse(error); }
};
