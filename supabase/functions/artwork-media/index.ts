/**
 * Edge Function entry point: artwork-media
 *
 * Exports the default handler for Supabase Edge Functions.
 */

import { handler } from './handler.ts';

if (typeof Deno !== 'undefined' && typeof Deno.serve === 'function') {
  Deno.serve(handler);
}

export { handler };
export default handler;