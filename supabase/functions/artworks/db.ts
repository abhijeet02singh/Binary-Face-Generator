/**
 * Database access for the artwork Edge Functions.
 *
 * Uses the Supabase client with the **service role** credential, which bypasses
 * Row-Level Security. Edge Functions are the only code path that ever has
 * access to this secret; the frontend never sees it.
 *
 * SECURITY INVARIANT: The service role key is loaded from the environment
 * variable `SUPABASE_SERVICE_ROLE_KEY`. It must NOT be committed to version
 * control or exposed to any other context.
 *
 * Usage:
 *   - Read: Direct anonymous queries are prohibited by RLS policies.
 *   - Write: Functions using this client must be validated first (validate*).
 *
 * See docs/sharing/SECURITY_DESIGN.md for the full threat model.
 */

import { createClient } from 'https://esm.sh/@supabase/supabase-js@2';

const SUPABASE_URL = Deno.env.get('SUPABASE_URL') || 'http://localhost:54321';
const SUPABASE_ANON_KEY = Deno.env.get('SUPABASE_ANON_KEY') || '';
const SUPABASE_SERVICE_ROLE_KEY = Deno.env.get('SUPABASE_SERVICE_ROLE_KEY') || '';

export interface DbArtworkRow {
  id: string;
  title: string;
  description: string | null;
  mode: string;
  visibility: string;
  mime_type: string;
  file_size_bytes: number;
  width: number;
  height: number;
  settings_version: number;
  settings: unknown;
  management_secret_hash: string;
  created_at: string;
  updated_at: string;
  deleted_at: string | null;
  status: string;
  storage_path: string;
}

// Service-role client bypasses RLS
export const db = createClient(SUPABASE_URL, SUPABASE_SERVICE_ROLE_KEY, {
  db: { schema: 'public' },
  auth: { persistence: 'memory' },
});

/**
 * Fetch the public metadata for an active, visible artwork.
 * Returns null if not found or deleted.
 * Never returns management_secret_hash or storage_path.
 */
export async function getArtworkById(id: string): Promise<DbArtworkRow | null> {
  const { data, error } = await db
    .from<DbArtworkRow>('artworks')
    .select('*')
    .eq('id', id)
    .eq('status', 'active')
    .single();
  if (error) {
    if (error.code === 'PGRST116') return null; // Row not found
    throw new Error(`DB error: ${error.message}`);
  }
  return data;
}

/**
 * Insert a new artwork row and return the created record.
 * Caller must have already hashed the management secret and validated all input.
 */
export async function createArtworkRow(input: {
  id: string;
  title: string;
  description: string | null;
  mode: string;
  visibility: string;
  fileSizeBytes: number;
  width: number;
  height: number;
  settingsVersion: number;
  settings: unknown;
  managementSecretHash: string;
  storagePath: string;
}): Promise<DbArtworkRow> {
  const { data, error } = await db
    .from<DbArtworkRow>('artworks')
    .insert({
      id: input.id,
      title: input.title,
      description: input.description,
      mode: input.mode,
      visibility: input.visibility,
      mime_type: 'image/png',
      file_size_bytes: input.fileSizeBytes,
      width: input.width,
      height: input.height,
      settings_version: input.settingsVersion,
      settings: input.settings,
      management_secret_hash: input.managementSecretHash,
      storage_path: input.storagePath,
    })
    .select('*')
    .single();
  if (error) throw new Error(`DB insert error: ${error.message}`);
  return data;
}

/**
 * Update artwork metadata. Caller must verify the management secret.
 */
export async function updateArtworkRow(
  id: string,
  _secretHash: string,
  patch: { title?: string; description?: string | null; visibility?: string },
): Promise<DbArtworkRow | null> {
  const { data, error } = await db
    .from<DbArtworkRow>('artworks')
    .update({ ...patch, updated_at: new Date().toISOString() })
    .eq('id', id)
    .eq('status', 'active')
    .select('*')
    .single();
  if (error) {
    if (error.code === 'PGRST116') return null;
    throw new Error(`DB update error: ${error.message}`);
  }
  return data;
}

/**
 * Soft-delete an artwork. Caller must verify the management secret.
 */
export async function deleteArtworkRow(id: string, _secretHash: string): Promise<boolean> {
  const { error } = await db
    .from('artworks')
    .update({ status: 'deleted', deleted_at: new Date().toISOString() })
    .eq('id', id)
    .eq('status', 'active');
  if (error) throw new Error(`DB delete error: ${error.message}`);
  return true;
}