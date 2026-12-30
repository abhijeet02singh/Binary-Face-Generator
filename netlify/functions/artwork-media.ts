/**
 * Netlify Function: /api/artwork-media/:id
 *
 * Controlled PNG streaming from the private Supabase Storage bucket `artworks`.
 * Enforces artwork ID validation, active status, and visibility rules.
 */

import { corsHeaders, handlePreflight } from './_shared/cors.ts';
import { getArtworkById, downloadStoragePng } from './_shared/supabase.ts';
import {
  errorResponse,
  goneResponse,
  internalErrorResponse,
} from '../../supabase/functions/_shared/responses.ts';

const ID_REGEX = /^[a-z2-7]{8,32}$/;

const cors = (origin: string | null) => corsHeaders(origin);

export async function handler(request: Request): Promise<Response> {
  const url = new URL(request.url);
  const pathname = url.pathname;
  const origin = request.headers.get('Origin');
  const method = request.method;

  if (method === 'OPTIONS') return handlePreflight(request);

  const idMatch = pathname.match(/^\/(?:\.netlify\/functions|api)\/artwork-media\/([^/]+)$/);
  if (idMatch && method === 'GET') {
    const id = idMatch[1];
    if (!ID_REGEX.test(id)) {
      return goneResponse(cors(origin));
    }

    try {
      const artwork = await getArtworkById(id);
      if (!artwork || artwork.status !== 'active' || artwork.visibility === 'private') {
        return goneResponse(cors(origin));
      }

      const pngBytes = await downloadStoragePng(artwork.storage_path);
      if (!pngBytes) {
        return goneResponse(cors(origin));
      }

      return new Response(pngBytes as BodyInit, {
        status: 200,
        headers: {
          ...cors(origin),
          'Content-Type': 'image/png',
          'Content-Length': String(pngBytes.byteLength),
          'Cache-Control': 'no-store',
          'X-Content-Type-Options': 'nosniff',
        },
      });
    } catch {
      return internalErrorResponse(cors(origin));
    }
  }

  return errorResponse('NOT_FOUND', 'Route not found.', undefined, cors(origin));
}

export default handler;
