/**
 * Server-side Supabase PostgreSQL & Storage REST client for Netlify Functions.
 *
 * Uses `SUPABASE_URL` and `SUPABASE_SERVICE_ROLE_KEY` from server-side
 * `process.env` only (never `VITE_*`). Zero external runtime dependencies.
 */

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

function getSupabaseConfig(): { url: string; serviceRoleKey: string } {
  const url = process.env.SUPABASE_URL?.replace(/\/+$/, '') || '';
  const serviceRoleKey = process.env.SUPABASE_SERVICE_ROLE_KEY || '';
  if (!url || !serviceRoleKey) {
    throw new Error('Missing SUPABASE_URL or SUPABASE_SERVICE_ROLE_KEY environment variable');
  }
  return { url, serviceRoleKey };
}

function authHeaders(extra?: Record<string, string>): Record<string, string> {
  const { serviceRoleKey } = getSupabaseConfig();
  return {
    apikey: serviceRoleKey,
    Authorization: `Bearer ${serviceRoleKey}`,
    ...(extra ?? {}),
  };
}

export async function getArtworkById(id: string): Promise<DbArtworkRow | null> {
  const { url } = getSupabaseConfig();
  const res = await fetch(
    `${url}/rest/v1/artworks?id=eq.${encodeURIComponent(id)}&select=*&limit=1`,
    {
      method: 'GET',
      headers: authHeaders({ Accept: 'application/json' }),
    },
  );
  if (!res.ok) {
    throw new Error(`DB select error: ${res.status}`);
  }
  const rows = (await res.json()) as DbArtworkRow[];
  return rows.length > 0 ? rows[0] : null;
}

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
  const { url } = getSupabaseConfig();
  const res = await fetch(`${url}/rest/v1/artworks`, {
    method: 'POST',
    headers: authHeaders({
      'Content-Type': 'application/json',
      Prefer: 'return=representation',
    }),
    body: JSON.stringify({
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
    }),
  });
  if (!res.ok) {
    throw new Error(`DB insert error: ${res.status}`);
  }
  const rows = (await res.json()) as DbArtworkRow[];
  if (!rows.length) {
    throw new Error('DB insert returned no rows');
  }
  return rows[0];
}

export async function updateArtworkRow(
  id: string,
  patch: { title?: string; description?: string | null; visibility?: string },
): Promise<DbArtworkRow | null> {
  const { url } = getSupabaseConfig();
  const res = await fetch(
    `${url}/rest/v1/artworks?id=eq.${encodeURIComponent(id)}&status=eq.active`,
    {
      method: 'PATCH',
      headers: authHeaders({
        'Content-Type': 'application/json',
        Prefer: 'return=representation',
      }),
      body: JSON.stringify({ ...patch, updated_at: new Date().toISOString() }),
    },
  );
  if (!res.ok) {
    throw new Error(`DB update error: ${res.status}`);
  }
  const rows = (await res.json()) as DbArtworkRow[];
  return rows.length > 0 ? rows[0] : null;
}

export async function softDeleteArtworkRow(id: string): Promise<string | null> {
  const { url } = getSupabaseConfig();
  const deletedAt = new Date().toISOString();
  const res = await fetch(
    `${url}/rest/v1/artworks?id=eq.${encodeURIComponent(id)}&status=eq.active`,
    {
      method: 'PATCH',
      headers: authHeaders({
        'Content-Type': 'application/json',
        Prefer: 'return=representation',
      }),
      body: JSON.stringify({ status: 'deleted', deleted_at: deletedAt }),
    },
  );
  if (!res.ok) {
    throw new Error(`DB delete error: ${res.status}`);
  }
  const rows = (await res.json()) as DbArtworkRow[];
  return rows.length > 0 ? deletedAt : null;
}

export async function uploadStoragePng(storagePath: string, bytes: Uint8Array): Promise<void> {
  const { url } = getSupabaseConfig();
  const res = await fetch(`${url}/storage/v1/object/artworks/${storagePath}`, {
    method: 'POST',
    headers: authHeaders({
      'Content-Type': 'image/png',
      'x-upsert': 'false',
    }),
    body: bytes as BodyInit,
  });
  if (!res.ok) {
    throw new Error(`Storage upload failed: ${res.status}`);
  }
}

export async function downloadStoragePng(storagePath: string): Promise<Uint8Array | null> {
  const { url } = getSupabaseConfig();
  const res = await fetch(`${url}/storage/v1/object/artworks/${storagePath}`, {
    method: 'GET',
    headers: authHeaders(),
  });
  if (res.status === 404 || res.status === 400) {
    return null;
  }
  if (!res.ok) {
    throw new Error(`Storage download failed: ${res.status}`);
  }
  return new Uint8Array(await res.arrayBuffer());
}

export async function deleteStorageObject(storagePath: string): Promise<boolean> {
  const { url } = getSupabaseConfig();
  try {
    const res = await fetch(`${url}/storage/v1/object/artworks/${storagePath}`, {
      method: 'DELETE',
      headers: authHeaders(),
    });
    return res.ok;
  } catch {
    return false;
  }
}
