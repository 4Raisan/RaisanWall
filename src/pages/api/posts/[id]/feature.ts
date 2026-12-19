import type { APIRoute } from 'astro';
import { requireAuth } from '../../../../lib/auth';
import { setFeature } from '../../../../lib/db';
import { errorResponse, HttpError, json, readJson } from '../../../../lib/validation';

export const prerender = false;

export const PUT: APIRoute = async ({ request, locals, params }) => {
  try {
    const denied = await requireAuth(request, locals.env);
    if (denied) return denied;
    const { feature, enabled } = await readJson(request);
    if ((feature !== 'hot' && feature !== 'ending') || typeof enabled !== 'boolean') {
      throw new HttpError('Choose a feature and a boolean state.');
    }
    await setFeature(locals.env.DB, params.id ?? '', feature, enabled);
    return json({ feature, enabled });
  } catch (error) { return errorResponse(error); }
};
