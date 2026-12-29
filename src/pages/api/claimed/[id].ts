import type { APIRoute } from 'astro';
import { requireAuth } from '../../../lib/auth';
import { deleteClaimed, getClaimedById, updateClaimed } from '../../../lib/db';
import { errorResponse, HttpError, json, readJson, validateClaimed } from '../../../lib/validation';
import type { Env } from '../../../lib/types';

export const prerender = false;

export const GET: APIRoute = async ({ locals, params }) => {
  try {
    const claimed = await getClaimedById((locals.env as Env).DB, params.id ?? '');
    if (!claimed) throw new HttpError('Claimed entry not found.', 404);
    return json({ claimed }, 200, { 'Cache-Control': 'public, max-age=30' });
  } catch (error) { return errorResponse(error); }
};

async function update(request: Request, env: Env, id: string): Promise<Response> {
  const denied = await requireAuth(request, env);
  if (denied) return denied;
  const existing = await getClaimedById(env.DB, id);
  if (!existing) throw new HttpError('Claimed entry not found.', 404);
  const input = await readJson(request);
  if (Object.hasOwn(input, 'expected_updated_at') && input.expected_updated_at !== existing.updated_at) {
    throw new HttpError('Claimed entry has changed. Reload and try again.', 409);
  }
  delete input.expected_updated_at;
  return json({ claimed: await updateClaimed(env.DB, existing, validateClaimed(input, existing)) });
}

export const PUT: APIRoute = async ({ request, locals, params }) => {
  try { return await update(request, locals.env as Env, params.id ?? ''); }
  catch (error) { return errorResponse(error); }
};

export const PATCH: APIRoute = async ({ request, locals, params }) => {
  try { return await update(request, locals.env as Env, params.id ?? ''); }
  catch (error) { return errorResponse(error); }
};

export const DELETE: APIRoute = async ({ request, locals, params }) => {
  try {
    const env = locals.env as Env;
    const denied = await requireAuth(request, env);
    if (denied) return denied;
    const match = request.headers.get('If-Match');
    if (match !== null && !/^"[^"]+"$/.test(match)) throw new HttpError('Invalid claimed version.');
    await deleteClaimed(env.DB, params.id ?? '', match?.slice(1, -1));
    return json({ ok: true });
  } catch (error) { return errorResponse(error); }
};
