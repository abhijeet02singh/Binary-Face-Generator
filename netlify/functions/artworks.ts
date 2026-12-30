/**
 * Netlify Function: /api/artworks & /api/artworks/:id
 *
 * Implements POST, GET, PATCH, DELETE for BinaryFace Studio artworks.
 * Preserves the API contract, PNG validation, binary multipart handling,
 * settings validation, and PBKDF2 management-secret ownership checks.
 */

import { corsHeaders, handlePreflight } from './_shared/cors.ts';
import {
  getArtworkById,
  createArtworkRow,
  updateArtworkRow,
  softDeleteArtworkRow,
  uploadStoragePng,
  deleteStorageObject,
} from './_shared/supabase.ts';
import {
  jsonResponse,
  errorResponse,
  goneResponse,
  internalErrorResponse,
} from '../../supabase/functions/_shared/responses.ts';
import {
  sanitizeArtworkMetadata,
  validateCreateArtworkFields,
  validateUpdateArtworkFields,
} from '../../supabase/functions/_shared/validation.ts';
import {
  generateArtworkId,
  generateManagementSecret,
  hashManagementSecret,
  verifyManagementSecret,
  extractManagementSecret,
} from '../../supabase/functions/_shared/security.ts';
import { validateArtworkFile } from '../../supabase/functions/_shared/pngValidation.ts';
import { SUPPORTED_SETTINGS_VERSIONS } from '../../supabase/functions/_shared/types.ts';
import type { CreateArtworkResponse } from '../../supabase/functions/_shared/types.ts';

const ID_REGEX = /^[a-z2-7]{8,32}$/;

const cors = (origin: string | null) => corsHeaders(origin);

export async function handler(request: Request): Promise<Response> {
  const url = new URL(request.url);
  const pathname = url.pathname;
  const origin = request.headers.get('Origin');
  const method = request.method;

  if (method === 'OPTIONS') return handlePreflight(request);

  // ── POST /api/artworks ────────────────────────────────────────────────────
  if (/^\/(?:\.netlify\/functions|api)\/artworks\/?$/.test(pathname) && method === 'POST') {
    try {
      const contentType = request.headers.get('Content-Type');
      if (!contentType?.toLowerCase().includes('multipart/form-data')) {
        return errorResponse('VALIDATION_ERROR', 'Content-Type must be multipart/form-data', undefined, cors(origin));
      }

      let form: FormData;
      try {
        form = await request.formData();
      } catch {
        return errorResponse('VALIDATION_ERROR', 'Invalid multipart/form-data payload', undefined, cors(origin));
      }

      const fileEntry = form.get('file');
      if (!fileEntry || typeof fileEntry === 'string') {
        return errorResponse('VALIDATION_ERROR', 'Missing or invalid file', undefined, cors(origin));
      }

      const pngBytes = new Uint8Array(await fileEntry.arrayBuffer());
      const pngBlob = new Blob([pngBytes], { type: fileEntry.type || 'image/png' });

      const modeEntry = form.get('mode');
      const titleEntry = form.get('title');
      const descriptionEntry = form.get('description');
      const settingsVersionEntry = form.get('settingsVersion');
      const settingsEntry = form.get('settings');

      let parsedSettings: Record<string, unknown>;
      if (typeof settingsEntry === 'string') {
        try {
          parsedSettings = JSON.parse(settingsEntry) as Record<string, unknown>;
        } catch {
          return errorResponse('VALIDATION_ERROR', 'settings must be valid JSON', undefined, cors(origin));
        }
      } else {
        return errorResponse('VALIDATION_ERROR', 'settings must be a JSON string', undefined, cors(origin));
      }

      const fieldValidation = validateCreateArtworkFields(
        {
          mode: typeof modeEntry === 'string' ? (modeEntry as any) : undefined,
          title: typeof titleEntry === 'string' ? titleEntry : undefined,
          description: typeof descriptionEntry === 'string' ? descriptionEntry : null,
          settingsVersion:
            typeof settingsVersionEntry === 'string' ? Number(settingsVersionEntry) : undefined,
          settings: parsedSettings,
          file: pngBlob,
        },
        SUPPORTED_SETTINGS_VERSIONS,
      );

      if (!fieldValidation.ok) {
        return errorResponse('VALIDATION_ERROR', fieldValidation.error, undefined, cors(origin));
      }

      const validation = await validateArtworkFile(pngBlob);
      if (!validation.valid) {
        return errorResponse('VALIDATION_ERROR', validation.error || 'Invalid PNG file', undefined, cors(origin));
      }

      const id = generateArtworkId();
      const managementSecret = generateManagementSecret();
      const managementSecretHash = await hashManagementSecret(managementSecret);
      const storagePath = `artworks/${id}/original.png`;

      await uploadStoragePng(storagePath, pngBytes);

      const row = await createArtworkRow({
        id,
        title: fieldValidation.value.title,
        description: fieldValidation.value.description,
        mode: fieldValidation.value.mode,
        visibility: 'unlisted',
        fileSizeBytes: validation.size,
        width: validation.width,
        height: validation.height,
        settingsVersion: fieldValidation.value.settingsVersion,
        settings: fieldValidation.value.settings,
        managementSecretHash,
        storagePath,
      });

      const createResponse: CreateArtworkResponse = {
        id: row.id,
        visibility: row.visibility as CreateArtworkResponse['visibility'],
        artworkUrl: `/artwork/${row.id}`,
        embedUrl: `/embed/${row.id}`,
        imageUrl: `/api/artwork-media/${row.id}`,
        managementSecret,
      };

      return jsonResponse({ data: createResponse } as unknown as any, 201, cors(origin));
    } catch {
      return internalErrorResponse(cors(origin));
    }
  }

  // ── :id routes (/api/artworks/:id or /.netlify/functions/artworks/:id) ────
  const idMatch = pathname.match(/^\/(?:\.netlify\/functions|api)\/artworks\/([^/]+)$/);
  if (!idMatch) {
    return errorResponse('NOT_FOUND', 'Route not found.', undefined, cors(origin));
  }
  const id = idMatch[1];

  // ── GET /api/artworks/:id ─────────────────────────────────────────────────
  if (method === 'GET') {
    if (!ID_REGEX.test(id)) {
      return errorResponse('NOT_FOUND', 'Artwork not found.', undefined, cors(origin));
    }

    try {
      const row = await getArtworkById(id);
      if (!row || row.status !== 'active' || row.visibility === 'private') {
        return goneResponse(cors(origin));
      }

      const publicMetadata = {
        ...sanitizeArtworkMetadata(row),
        imageUrl: `/api/artwork-media/${row.id}`,
      };
      return jsonResponse({ data: publicMetadata }, 200, cors(origin));
    } catch {
      return internalErrorResponse(cors(origin));
    }
  }

  // ── PATCH /api/artworks/:id ───────────────────────────────────────────────
  if (method === 'PATCH') {
    if (!ID_REGEX.test(id)) {
      return goneResponse(cors(origin));
    }

    const managementSecret = extractManagementSecret(request);
    if (!managementSecret) {
      return errorResponse('UNAUTHORIZED', 'Management secret required', undefined, cors(origin));
    }

    const bodyText = await request.text();
    if (!bodyText || bodyText.trim().length === 0) {
      return errorResponse('VALIDATION_ERROR', 'Request body must be non-empty JSON', undefined, cors(origin));
    }

    let bodyJson: Record<string, unknown>;
    try {
      bodyJson = JSON.parse(bodyText.trim()) as Record<string, unknown>;
    } catch {
      return errorResponse('VALIDATION_ERROR', 'Invalid JSON body', undefined, cors(origin));
    }

    const validationResult = validateUpdateArtworkFields(bodyJson);
    if (!validationResult.ok) {
      return errorResponse('VALIDATION_ERROR', validationResult.error, undefined, cors(origin));
    }

    try {
      const existing = await getArtworkById(id);
      if (!existing || existing.status !== 'active') {
        return goneResponse(cors(origin));
      }

      const validSecret = await verifyManagementSecret(managementSecret, existing.management_secret_hash);
      if (!validSecret) {
        return errorResponse('FORBIDDEN', 'Invalid management secret', undefined, cors(origin));
      }

      const updated = await updateArtworkRow(id, validationResult.value);
      if (!updated) {
        return goneResponse(cors(origin));
      }

      return jsonResponse(
        {
          data: {
            id: updated.id,
            title: updated.title,
            description: updated.description,
            visibility: updated.visibility,
            updatedAt: updated.updated_at,
          },
        },
        200,
        cors(origin),
      );
    } catch {
      return internalErrorResponse(cors(origin));
    }
  }

  // ── DELETE /api/artworks/:id ──────────────────────────────────────────────
  if (method === 'DELETE') {
    if (!ID_REGEX.test(id)) {
      return goneResponse(cors(origin));
    }

    const managementSecret = extractManagementSecret(request);
    if (!managementSecret) {
      return errorResponse('UNAUTHORIZED', 'Management secret required', undefined, cors(origin));
    }

    try {
      const existing = await getArtworkById(id);
      if (!existing || existing.status !== 'active') {
        return goneResponse(cors(origin));
      }

      const validSecret = await verifyManagementSecret(managementSecret, existing.management_secret_hash);
      if (!validSecret) {
        return errorResponse('FORBIDDEN', 'Invalid management secret', undefined, cors(origin));
      }

      const deletedAt = await softDeleteArtworkRow(id);
      if (!deletedAt) {
        return goneResponse(cors(origin));
      }

      await deleteStorageObject(existing.storage_path);

      return jsonResponse(
        {
          data: {
            id,
            status: 'deleted',
            deletedAt,
          },
        },
        200,
        cors(origin),
      );
    } catch {
      return internalErrorResponse(cors(origin));
    }
  }

  return errorResponse('NOT_FOUND', 'Route not found.', undefined, cors(origin));
}

export default handler;
