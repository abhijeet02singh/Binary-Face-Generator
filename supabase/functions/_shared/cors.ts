/**
 * CORS handling for the artwork Edge Function.
 *
 * CORS is NOT authorization — it only governs browser fetch behavior. All real
 * access control lives in validation + the management-secret check + RLS.
 *
 * V1: lock to known studio origins. Set ALLOWED_ORIGINS in the Edge Function
 * environment (comma-separated). When unset, localhost dev origins are allowed
 * so local development works without secrets in code.
 */

const DEFAULT_DEV_ORIGINS = [
  'http://localhost:5173',
  'http://localhost:4173',
  'http://127.0.0.1:5173',
  'http://127.0.0.1:4173',
];

function allowedOrigins(): string[] {
  const denoEnv = (globalThis as { Deno?: { env?: { get(key: string): string | undefined } } }).Deno?.env?.get('ALLOWED_ORIGINS');
  const configured = denoEnv ?? (globalThis as { env?: Record<string, string> }).env?.ALLOWED_ORIGINS;
  if (configured && configured.trim().length > 0) {
    return configured.split(',').map((o) => o.trim()).filter(Boolean);
  }
  return DEFAULT_DEV_ORIGINS;
}

export function corsHeaders(origin: string | null): Record<string, string> {
  const headers: Record<string, string> = {
    'Access-Control-Allow-Methods': 'GET, POST, PATCH, DELETE, OPTIONS',
    'Access-Control-Allow-Headers': 'Content-Type, x-management-secret',
    'Access-Control-Max-Age': '86400',
    Vary: 'Origin',
  };
  if (origin && allowedOrigins().includes(origin)) {
    headers['Access-Control-Allow-Origin'] = origin;
  }
  return headers;
}

export function handlePreflight(request: Request): Response {
  const headers = corsHeaders(request.headers.get('Origin'));
  return new Response(null, { status: 204, headers });
}
