/**
 * ARTWORK API EDGE FUNCTION — Main entry point.
 *
 * Supabase expects a single `index.ts` as the entry bundle. This file
 * re-exports the handler; all validation, types, and helpers live in
 * `_shared/` and `handler.ts` to enable unit testing.
 *
 * Build with: deno bundle index.ts handler.js
 */

import { handler } from './handler.ts';

if (typeof Deno !== 'undefined' && typeof Deno.serve === 'function') {
  Deno.serve(handler);
}

export { handler };
export default handler;