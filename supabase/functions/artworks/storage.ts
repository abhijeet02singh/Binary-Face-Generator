/**
 * Supabase Storage client for the artwork API.
 *
 * Initializes a storage client using the service role credential, which has
 * full access to all buckets and objects. The frontend never accesses this
 * client or the service role key directly.
 *
 * SECURITY INVARIANT: The service role key is loaded from the environment
 * variable `SUPABASE_SERVICE_ROLE_KEY`. It must NOT be committed to version
 * control or exposed to any other context.
 *
 * Usage:
 *   const storage = getSupabaseStorageClient();
 *   const { data, error } = await storage.from('artworks').upload(path, object);
 */

import { createClient } from 'https://esm.sh/@supabase/supabase-js@2';

const SUPABASE_URL = Deno.env.get('SUPABASE_URL') || 'http://localhost:54321';
const SUPABASE_SERVICE_ROLE_KEY = Deno.env.get('SUPABASE_SERVICE_ROLE_KEY') || '';

/**
 * Create and return a Storage client using service-role credentials.
 * Returns a client with full bucket and object access rights.
 */
export function getSupabaseStorageClient() {
  // Local development uses HTTP; production will use HTTPS.
  return createClient(SUPABASE_URL, SUPABASE_SERVICE_ROLE_KEY, {
    auth: { persistence: 'memory' },
  });
}

/**
 * Check if a Storage bucket exists and is accessible.
 * Edge Functions should invoke this on start startup to verify configuration.
 */
export async function verifyStorageBucket(bucketName: string): Promise<boolean> {
  const storage = getSupabaseStorageClient();
  try {
    const { error } = await storage
      .from(bucketName)
      .list(''); // Empty prefix fetches bucket metadata
    return !error;
  } catch {
    return false;
  }
}

/**
 * Delete a Storage object by its full path.
 * Returns true on success, false on failure (graceful handling).
 */
export async function deleteStorageObject(objectPath: string): Promise<boolean> {
  const storage = getSupabaseStorageClient();
  try {
    const { error } = await storage
      .from('artworks')
      .remove([objectPath]);
    return !error;
  } catch {
    return false;
  }
}
