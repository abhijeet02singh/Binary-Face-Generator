/**
 * ARTWORK MEDIA HANDLER (Phase 2.1 — Gate B)
 *
 * Implements GET /functions/v1/artwork-media/:id
 *
 * Controlled PNG delivery with visibility enforcement:
 * - Validates artwork ID format
 * - Retrieves artwork metadata via service role
 * - Enforces visibility rules (unlisted/public only for anonymous access)
 * - Streams PNG from private Storage bucket
 * - Sets correct headers (MIME type, Cache-Control: no-store)
 * - Returns 410 GONE for deleted/private/not-found (indistinguishable)
 * - Never exposes Storage paths, management secrets, or internal errors
 */

import { corsHeaders, handlePreflight } from '../_shared/cors.ts';
import { getArtworkById } from '../artworks/db.ts';
import { getSupabaseStorageClient } from '../artworks/storage.ts';
import { errorResponse, goneResponse, internalErrorResponse } from '../_shared/responses.ts';

const cors = (origin: string | null) => corsHeaders(origin);

const ID_REGEX = /^[a-z2-7]{8,32}$/;

export async function handler(request: Request): Promise<Response> {
  const url = new URL(request.url);
  const pathname = url.pathname;
  const origin = request.headers.get('Origin');
  const method = request.method;

  if (method === 'OPTIONS') return handlePreflight(request);

  // ── GET /artwork-media/:id ──────────────────────────────────────────────────
  const idMatch = pathname.match(/^(?:\/functions\/v1)?\/artwork-media\/([^/]+)$/);
  if (idMatch && method === 'GET') {
    const id = idMatch[1];

    // Validate ID format (base32, URL-safe, 8-32 chars)
    if (!ID_REGEX.test(id)) {
      return goneResponse(cors(origin));
    }

    try {
      // Fetch artwork metadata via service role (bypasses RLS)
      const artwork = await getArtworkById(id);

      if (!artwork) {
        return goneResponse(cors(origin));
      }

      // Deleted artworks are never served
      if (artwork.status === 'deleted') {
        return goneResponse(cors(origin));
      }

      // Private artworks are not accessible anonymously
      if (artwork.visibility === 'private') {
        return goneResponse(cors(origin));
      }

      // Only active artworks are served
      if (artwork.status !== 'active') {
        return goneResponse(cors(origin));
      }

      // Retrieve PNG from private Storage bucket
      const storage = getSupabaseStorageClient();
      const { data: fileData, error: downloadError } = await storage
        .from('artworks')
        .download(artwork.storage_path);

      if (downloadError || !fileData) {
        console.error(`Storage download failed for ${artwork.storage_path}:`, downloadError);
        return internalErrorResponse(cors(origin));
      }

      // Stream the PNG with correct headers
      return new Response(fileData, {
        status: 200,
        headers: {
          ...cors(origin),
          'Content-Type': 'image/png',
          'Content-Length': String(fileData.size),
          'Cache-Control': 'no-store', // Prevent caching after revocation/update
          'X-Content-Type-Options': 'nosniff',
        },
      });
    } catch (err) {
      console.error(`Artwork media error for ${id}:`, err);
      return internalErrorResponse(cors(origin));
    }
  }

  return errorResponse('NOT_FOUND', 'Route not found.', undefined, cors(origin));
}

export default handler;