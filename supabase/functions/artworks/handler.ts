/**
 * ARTWORK API HANDLER (Phase 2.1)
 *
 * Implements POST /artworks, GET /artworks/:id, PATCH /artworks/:id, DELETE /artworks/:id
 * with full storage integration, PNG validation, visibility control.
 * URL contract corrected: no public Storage URLs returned.
 */

import { jsonResponse, errorResponse, goneResponse, internalErrorResponse } from '../_shared/responses.ts';
import { corsHeaders, handlePreflight } from '../_shared/cors.ts';
import {
  sanitizeArtworkMetadata,
  validateCreateArtworkFields,
  validateUpdateArtworkFields,
} from '../_shared/validation.ts';
import { getArtworkById, createArtworkRow, updateArtworkRow, deleteArtworkRow } from './db.ts';
import { generateArtworkId, generateManagementSecret, hashManagementSecret, extractManagementSecret } from '../_shared/security.ts';
import { validateArtworkFile } from '../_shared/pngValidation.ts';
import { getSupabaseStorageClient, deleteStorageObject } from './storage.ts';
import { SUPPORTED_SETTINGS_VERSIONS } from '../_shared/types.ts';
import type { CreateArtworkResponse } from '../_shared/types.ts';

const cors = (origin: string | null) => corsHeaders(origin);

export async function handler(request: Request): Promise<Response> {
  const url = new URL(request.url);
  const pathname = url.pathname;
  const origin = request.headers.get('Origin');
  const method = request.method;

  if (method === 'OPTIONS') return handlePreflight(request);

  // ── POST /artworks ───────────────────────────────────────────────────────────
  if (pathname === '/artworks' && method === 'POST') {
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

      // Preserve exact binary PNG bytes without UTF-8 decoding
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
      const storage = getSupabaseStorageClient();

      const { error: uploadError } = await storage
        .from('artworks')
        .upload(storagePath, pngBytes, {
          contentType: validation.mimeType,
          upsert: false,
        });

      if (uploadError) {
        return errorResponse('INTERNAL_ERROR', `Storage upload failed: ${uploadError.message}`, undefined, cors(origin));
      }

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

      // ── URL CONTRACT REMEDIATION (Phase 2.1) ──
      // The `artworks` bucket is private; all image delivery is mediated by
      // Edge Function: /functions/v1/artwork-media/:id
      // Public Storage URLs are NOT returned. Instead, canonical app routes are
      // provided so the frontend can construct the correct URLs at runtime.
      //
      // Canonical routes (relative, to be resolved against the deployed origin):
      //   /artwork/:id       — Artwork detail page
      //   /embed/:id         — Embedded artwork view
      //   /functions/v1/artwork-media/:id  — Controlled PNG delivery
      //
      // These are NOT absolute URLs. The frontend must prepend the deployment
      // origin (e.g. http://localhost:5173 or https://app.binaryface.com).
      // Returning absolute public Storage URLs would violate the private-bucket
      // security model.
      //
      // Example frontend construction:
      //   const base = window.location.origin || 'http://localhost:5173';
      //   artworkUrl = `${base}/artwork/${id}`;
      //   embedUrl   = `${base}/embed/${id}`;
      //   imageUrl   = `${base}/functions/v1/artwork-media/${id}`;
      //
      // The managementSecret is the only secret returned; never the hash or
      // storage path. It must be stored securely and sent via the
      // `x-management-secret` header for PATCH/DELETE.

      const createResponse: CreateArtworkResponse = {
        id: row.id,
        visibility: row.visibility as any,
        artworkUrl: `/artwork/${row.id}`,
        embedUrl: `/embed/${row.id}`,
        imageUrl: `/functions/v1/artwork-media/${row.id}`,
        managementSecret,
      };

      return jsonResponse(createResponse, 201, cors(origin));
    } catch (err) {
      return internalErrorResponse(cors(origin));
    }
  }

  // ── GET /artworks/:id ──────────────────────────────────────────────────────
  const idMatch = pathname.match(/^\/artworks\/([^/]+)$/);
  if (idMatch && method === 'GET') {
    const id = idMatch[1];
    if (id === ':id' || !/^[a-z2-7]{8,32}$/.test(id)) {
      return errorResponse('NOT_FOUND', 'Artwork not found.', undefined, cors(origin));
    }

    const row = await getArtworkById(id);
    if (!row) {
      return goneResponse(cors(origin));
    }

    if (row.status === 'deleted') {
      return goneResponse(cors(origin));
    }
    if (row.visibility === 'private' && row.status === 'active') {
      return goneResponse(cors(origin));
    }
    if (row.status !== 'active') {
      return goneResponse(cors(origin));
    }

    const publicMetadata = sanitizeArtworkMetadata({
      id: row.id,
      title: row.title,
      description: row.description,
      mode: row.mode,
      visibility: row.visibility,
      mime_type: row.mime_type,
      width: row.width,
      height: row.height,
      settings_version: row.settings_version,
      settings: row.settings,
      created_at: row.created_at,
      updated_at: row.updated_at,
    });

    return jsonResponse({ data: publicMetadata }, 200, cors(origin));
  }

  // ── PATCH /artworks/:id ─────────────────────────────────────────────────
  if (idMatch && method === 'PATCH') {
    const id = idMatch[1];
    if (!/^[a-z2-7]{8,32}$/.test(id)) {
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

    try {
      const bodyJson = JSON.parse(bodyText.trim()) as Record<string, unknown>;
      const validationResult: any = validateUpdateArtworkFields(bodyJson);

      if (!validationResult.ok) {
        return errorResponse('VALIDATION_ERROR', validationResult.error, undefined, cors(origin));
      }

      const row = await updateArtworkRow(id, managementSecret, validationResult.value);
      if (!row) {
        return goneResponse(cors(origin));
      }

      return jsonResponse({
        id: row.id,
        title: row.title,
        description: row.description,
        visibility: row.visibility,
        updatedAt: row.updated_at,
      }, 200, cors(origin));
    } catch {
      return errorResponse('VALIDATION_ERROR', 'Invalid JSON body', undefined, cors(origin));
    }
  }

  // ── DELETE /artworks/:id ─────────────────────────────────────────────────
  if (idMatch && method === 'DELETE') {
    const id = idMatch[1];
    if (!/^[a-z2-7]{8,32}$/.test(id)) {
      return goneResponse(cors(origin));
    }
    const managementSecret = extractManagementSecret(request);

    if (!managementSecret) {
      return errorResponse('UNAUTHORIZED', 'Management secret required', undefined, cors(origin));
    }

    const deleted = await deleteArtworkRow(id, managementSecret);
    if (!deleted) {
      return goneResponse(cors(origin));
    }

    const dbRow = await getArtworkById(id);
    if (dbRow) {
      try {
        await deleteStorageObject(dbRow.storage_path);
      } catch (storageErr) {
        console.error(`Failed to delete storage object ${dbRow.storage_path}:`, storageErr);
      }
    }

    const now = new Date().toISOString();
    return jsonResponse({
      id: id,
      status: 'deleted',
      deletedAt: now,
    }, 200, cors(origin));
  }

  return errorResponse('NOT_FOUND', 'Route not found.', undefined, cors(origin));
}

export default handler;
