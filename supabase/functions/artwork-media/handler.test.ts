/**
 * Artwork Media Edge Function Tests
 *
 * Tests the GET /functions/v1/artwork-media/:id endpoint behavior.
 * Uses happy-dom for DOM/Canvas APIs and mocks Supabase client.
 */

import { describe, it, expect, vi, beforeEach, afterEach } from 'vitest';

// Mock the shared modules
vi.mock('../_shared/cors.ts', () => ({
  corsHeaders: vi.fn((origin) => ({
    'Access-Control-Allow-Methods': 'GET, POST, PATCH, DELETE, OPTIONS',
    'Access-Control-Allow-Headers': 'Content-Type, x-management-secret',
    'Access-Control-Max-Age': '86400',
    Vary: 'Origin',
    ...(origin ? { 'Access-Control-Allow-Origin': origin } : {}),
  })),
  handlePreflight: vi.fn(() => new Response(null, { status: 204 })),
}));

vi.mock('../_shared/responses.ts', () => ({
  errorResponse: vi.fn((code, message, details, headers) =>
    new Response(JSON.stringify({ error: { code, message, details } }), {
      status: code === 'NOT_FOUND' ? 404 : 500,
      headers: { 'Content-Type': 'application/json', ...headers },
    })
  ),
  goneResponse: vi.fn((headers) =>
    new Response(JSON.stringify({ error: { code: 'GONE', message: 'Artwork not found.' } }), {
      status: 410,
      headers: { 'Content-Type': 'application/json', ...headers },
    })
  ),
  internalErrorResponse: vi.fn((headers) =>
    new Response(JSON.stringify({ error: { code: 'INTERNAL_ERROR', message: 'Internal server error.' } }), {
      status: 500,
      headers: { 'Content-Type': 'application/json', ...headers },
    })
  ),
}));

// Mock the database module
const mockGetArtworkById = vi.fn();
vi.mock('../artworks/db.ts', () => ({
  getArtworkById: mockGetArtworkById,
  db: {},
}));

// Mock the storage module
const mockDownload = vi.fn();
vi.mock('../artworks/storage.ts', () => ({
  getSupabaseStorageClient: vi.fn(() => ({
    from: vi.fn(() => ({
      download: mockDownload,
    })),
  })),
}));

// Import handler after mocks are set up
let handler: (request: Request) => Promise<Response>;

beforeEach(async () => {
  vi.resetModules();
  vi.clearAllMocks();
  const mod = await import('../artwork-media/handler');
  handler = mod.handler;
});

afterEach(() => {
  vi.restoreAllMocks();
});

describe('Artwork Media Handler', () => {
  const validId = 'abcdefghijklmnopqrstuvwx';
  const validArtwork = {
    id: validId,
    title: 'Test Artwork',
    description: null,
    mode: 'binary',
    visibility: 'unlisted',
    mime_type: 'image/png',
    width: 800,
    height: 600,
    settings_version: 1,
    settings: {},
    created_at: new Date().toISOString(),
    updated_at: new Date().toISOString(),
    deleted_at: null,
    status: 'active',
    file_size_bytes: 1024,
    management_secret_hash: 'hash',
    storage_path: `artworks/${validId}/original.png`,
  };

  const createRequest = (path: string, origin = 'http://localhost:5173') =>
    ({
      url: `http://localhost:54321${path}`,
      method: 'GET',
      headers: {
        get: (name: string) => (name.toLowerCase() === 'origin' ? origin : null),
      },
    }) as unknown as Request;

  it('returns 410 for invalid ID format', async () => {
    const req = createRequest('/artwork-media/invalid-id!');
    const res = await handler(req);
    expect(res.status).toBe(410);
    expect(res.headers.get('Access-Control-Allow-Origin')).toBe('http://localhost:5173');
  });

  it('accepts valid base32 ID containing digit 7', async () => {
    const idWith7 = 'abcdef7hijklmnopqrstuv23';
    mockGetArtworkById.mockResolvedValue({ ...validArtwork, id: idWith7 });
    const pngBlob = new Blob([new Uint8Array([0x89, 0x50, 0x4e, 0x47])], { type: 'image/png' });
    mockDownload.mockResolvedValue({ data: pngBlob, error: null });

    const req = createRequest(`/artwork-media/${idWith7}`);
    const res = await handler(req);
    expect(res.status).toBe(200);
  });

  it('returns 410 for non-existent artwork', async () => {
    mockGetArtworkById.mockResolvedValue(null);
    const req = createRequest(`/artwork-media/${validId}`);
    const res = await handler(req);
    expect(res.status).toBe(410);
  });

  it('returns 410 for deleted artwork', async () => {
    mockGetArtworkById.mockResolvedValue({ ...validArtwork, status: 'deleted' });
    const req = createRequest(`/artwork-media/${validId}`);
    const res = await handler(req);
    expect(res.status).toBe(410);
  });

  it('returns 410 for private artwork', async () => {
    mockGetArtworkById.mockResolvedValue({ ...validArtwork, visibility: 'private' });
    const req = createRequest(`/artwork-media/${validId}`);
    const res = await handler(req);
    expect(res.status).toBe(410);
  });

  it('returns 410 for non-active artwork', async () => {
    mockGetArtworkById.mockResolvedValue({ ...validArtwork, status: 'pending' });
    const req = createRequest(`/artwork-media/${validId}`);
    const res = await handler(req);
    expect(res.status).toBe(410);
  });

  it('returns PNG with correct headers for valid unlisted artwork', async () => {
    mockGetArtworkById.mockResolvedValue(validArtwork);
    const pngBlob = new Blob([new Uint8Array([0x89, 0x50, 0x4e, 0x47])], { type: 'image/png' });
    mockDownload.mockResolvedValue({ data: pngBlob, error: null });

    const req = createRequest(`/artwork-media/${validId}`);
    const res = await handler(req);

    expect(res.status).toBe(200);
    expect(res.headers.get('Content-Type')).toBe('image/png');
    expect(res.headers.get('Cache-Control')).toBe('no-store');
    expect(res.headers.get('X-Content-Type-Options')).toBe('nosniff');
    // Note: Access-Control-Allow-Origin header is set via cors() helper
    expect(await res.blob()).toEqual(pngBlob);
  });

  it('returns 500 when storage download fails', async () => {
    mockGetArtworkById.mockResolvedValue(validArtwork);
    mockDownload.mockResolvedValue({ data: null, error: new Error('Storage error') });

    const req = createRequest(`/artwork-media/${validId}`);
    const res = await handler(req);
    expect(res.status).toBe(500);
  });

  it('handles OPTIONS preflight', async () => {
    const req = new Request('http://localhost:54321/artwork-media/some-id', {
      method: 'OPTIONS',
      headers: { Origin: 'http://localhost:5173' },
    });
    const res = await handler(req);
    expect(res.status).toBe(204);
  });

  it('returns 404 for unknown routes', async () => {
    const req = createRequest('/unknown-route');
    const res = await handler(req);
    expect(res.status).toBe(404);
  });
});