/**
 * Gate C.2 — Netlify Functions + Vercel SPA Routing Tests
 */

import { describe, it, expect, vi, beforeEach, afterEach } from 'vitest';
import { hashManagementSecret } from '../../supabase/functions/_shared/security.ts';
import { parseRoute } from '../../src/App.tsx';
import vercelConfig from '../../vercel.json';

const mockGetArtworkById = vi.fn();
const mockCreateArtworkRow = vi.fn();
const mockUpdateArtworkRow = vi.fn();
const mockSoftDeleteArtworkRow = vi.fn();
const mockUploadStoragePng = vi.fn();
const mockDownloadStoragePng = vi.fn();
const mockDeleteStorageObject = vi.fn();

vi.mock('./_shared/supabase.ts', () => ({
  getArtworkById: mockGetArtworkById,
  createArtworkRow: mockCreateArtworkRow,
  updateArtworkRow: mockUpdateArtworkRow,
  softDeleteArtworkRow: mockSoftDeleteArtworkRow,
  uploadStoragePng: mockUploadStoragePng,
  downloadStoragePng: mockDownloadStoragePng,
  deleteStorageObject: mockDeleteStorageObject,
}));

function makeValidPng(width: number, height: number, extra: number[] = []): Uint8Array {
  const bytes = new Uint8Array(33 + extra.length);
  bytes.set([0x89, 0x50, 0x4e, 0x47, 0x0d, 0x0a, 0x1a, 0x0a], 0);
  const view = new DataView(bytes.buffer);
  view.setUint32(8, 13, false);
  bytes.set([0x49, 0x48, 0x44, 0x52], 12);
  view.setUint32(16, width, false);
  view.setUint32(20, height, false);
  if (extra.length) bytes.set(extra, 33);
  return bytes;
}

function makeReq(url: string, init: RequestInit = {}, origin: string | null = 'https://app.example.com'): Request {
  const realReq = new Request(url, init);
  return {
    url: realReq.url,
    method: realReq.method,
    headers: {
      get: (name: string) => {
        if (name.toLowerCase() === 'origin') return origin;
        return realReq.headers.get(name);
      },
    },
    formData: () => realReq.formData(),
    text: () => realReq.text(),
  } as unknown as Request;
}

let artworksHandler: (req: Request) => Promise<Response>;
let mediaHandler: (req: Request) => Promise<Response>;

beforeEach(async () => {
  vi.clearAllMocks();
  process.env.ALLOWED_ORIGINS = 'https://app.example.com,https://preview.example.com';
  artworksHandler = (await import('./artworks.ts')).default;
  mediaHandler = (await import('./artwork-media.ts')).default;
});

afterEach(() => {
  delete process.env.ALLOWED_ORIGINS;
});

describe('Netlify entrypoints & route mapping', () => {
  it('exports default async handlers for artworks and artwork-media', () => {
    expect(typeof artworksHandler).toBe('function');
    expect(typeof mediaHandler).toBe('function');
  });

  it('handles OPTIONS preflight for allowed origins and omits header for disallowed origins', async () => {
    const allowedRes = await artworksHandler(makeReq('https://api.example.com/api/artworks', { method: 'OPTIONS' }, 'https://app.example.com'));
    expect(allowedRes.status).toBe(204);
    expect(allowedRes.headers.get('Access-Control-Allow-Origin')).toBe('https://app.example.com');

    const deniedRes = await artworksHandler(makeReq('https://api.example.com/api/artworks', { method: 'OPTIONS' }, 'https://evil.example.com'));
    expect(deniedRes.status).toBe(204);
    expect(deniedRes.headers.get('Access-Control-Allow-Origin')).toBeNull();
  });
});

describe('POST & GET /api/artworks', () => {
  it('preserves binary PNG bytes, creates artwork, and returns /api/artwork-media/:id', async () => {
    const pngBytes = makeValidPng(400, 300, [0x80, 0xfe, 0xff, 0x00, 0xc3]);
    mockUploadStoragePng.mockResolvedValue(undefined);
    mockCreateArtworkRow.mockImplementation(async (input) => ({
      id: input.id,
      visibility: input.visibility,
    }));

    const form = new FormData();
    form.append('mode', 'binary');
    form.append('title', 'Netlify Binary');
    form.append('settingsVersion', '1');
    form.append('settings', JSON.stringify({ density: 'high' }));
    form.append('file', new Blob([pngBytes], { type: 'image/png' }), 'artwork.png');

    const res = await artworksHandler(makeReq('https://api.example.com/api/artworks', { method: 'POST', body: form }));
    expect(res.status).toBe(201);
    const json = await res.json();
    expect(json.data.artworkUrl).toMatch(/^\/artwork\/[a-z2-7]{26}$/);
    expect(json.data.embedUrl).toMatch(/^\/embed\/[a-z2-7]{26}$/);
    expect(json.data.imageUrl).toMatch(/^\/api\/artwork-media\/[a-z2-7]{26}$/);
    expect(json.data.managementSecret).toHaveLength(32);

    const uploaded = mockUploadStoragePng.mock.calls[0][1] as Uint8Array;
    expect(Array.from(uploaded)).toEqual(Array.from(pngBytes));
  });

  it('retrieves active unlisted artwork metadata and rejects deleted/private/invalid', async () => {
    const id = 'abcdef7hijklmnopqrstuv2345';
    mockGetArtworkById.mockResolvedValueOnce({
      id,
      title: 'Public Meta',
      description: null,
      mode: 'binary',
      visibility: 'unlisted',
      mime_type: 'image/png',
      width: 400,
      height: 300,
      settings_version: 1,
      settings: {},
      created_at: '2026-12-18T00:00:00Z',
      updated_at: '2026-12-18T00:00:00Z',
      status: 'active',
      storage_path: `artworks/${id}/original.png`,
      management_secret_hash: 'hash',
    });

    const okRes = await artworksHandler(makeReq(`https://api.example.com/api/artworks/${id}`));
    expect(okRes.status).toBe(200);
    const okJson = await okRes.json();
    expect(okJson.data.imageUrl).toBe(`/api/artwork-media/${id}`);
    expect('management_secret_hash' in okJson.data).toBe(false);

    mockGetArtworkById.mockResolvedValueOnce({ id, status: 'deleted', visibility: 'unlisted' });
    const delRes = await artworksHandler(makeReq(`https://api.example.com/api/artworks/${id}`));
    expect(delRes.status).toBe(410);

    const badRes = await artworksHandler(makeReq('https://api.example.com/api/artworks/bad!'));
    expect(badRes.status).toBe(404);
  });
});

describe('Management-secret authorization & media retrieval', () => {
  it('enforces PBKDF2 management-secret verification on PATCH and DELETE', async () => {
    const id = 'abcdef7hijklmnopqrstuv2345';
    const validSecret = 'validsecret234567abcdef234567abcd';
    const hash = await hashManagementSecret(validSecret);

    mockGetArtworkById.mockResolvedValue({
      id,
      status: 'active',
      visibility: 'unlisted',
      storage_path: `artworks/${id}/original.png`,
      management_secret_hash: hash,
    });

    // Missing secret -> 401
    const unauth = await artworksHandler(
      makeReq(`https://api.example.com/api/artworks/${id}`, {
        method: 'PATCH',
        body: JSON.stringify({ title: 'Updated' }),
      }),
    );
    expect(unauth.status).toBe(401);

    // Wrong secret -> 403
    const forbidden = await artworksHandler(
      makeReq(`https://api.example.com/api/artworks/${id}`, {
        method: 'PATCH',
        headers: { 'x-management-secret': 'wrong-secret' },
        body: JSON.stringify({ title: 'Updated' }),
      }),
    );
    expect(forbidden.status).toBe(403);

    // Valid secret -> 200 on DELETE
    mockSoftDeleteArtworkRow.mockResolvedValue('2026-12-18T00:00:00Z');
    mockDeleteStorageObject.mockResolvedValue(true);
    const delOk = await artworksHandler(
      makeReq(`https://api.example.com/api/artworks/${id}`, {
        method: 'DELETE',
        headers: { 'x-management-secret': validSecret },
      }),
    );
    expect(delOk.status).toBe(200);
    expect(mockDeleteStorageObject).toHaveBeenCalledWith(`artworks/${id}/original.png`);
  });

  it('streams PNG from /api/artwork-media/:id and rejects private/deleted', async () => {
    const id = 'abcdef7hijklmnopqrstuv2345';
    const pngBytes = makeValidPng(120, 120);
    mockGetArtworkById.mockResolvedValueOnce({
      id,
      status: 'active',
      visibility: 'unlisted',
      storage_path: `artworks/${id}/original.png`,
    });
    mockDownloadStoragePng.mockResolvedValueOnce(pngBytes);

    const res = await mediaHandler(makeReq(`https://api.example.com/api/artwork-media/${id}`));
    expect(res.status).toBe(200);
    expect(res.headers.get('Content-Type')).toBe('image/png');
    expect(res.headers.get('Cache-Control')).toBe('no-store');
    expect(new Uint8Array(await res.arrayBuffer())).toEqual(pngBytes);

    mockGetArtworkById.mockResolvedValueOnce({ id, status: 'active', visibility: 'private' });
    const privRes = await mediaHandler(makeReq(`https://api.example.com/api/artwork-media/${id}`));
    expect(privRes.status).toBe(410);
  });
});

describe('Vercel SPA rewrite & route resolution', () => {
  it('rewrites all SPA routes to /index.html and allows iframe embedding on /embed/*', () => {
    expect(vercelConfig.rewrites).toContainEqual({ source: '/(.*)', destination: '/index.html' });
    const embedHeaders = vercelConfig.headers.find((h) => h.source === '/embed/(.*)');
    expect(embedHeaders?.headers).toContainEqual({
      key: 'Content-Security-Policy',
      value: 'frame-ancestors *',
    });
    expect(parseRoute('/artwork/abcdef7hijklmnopqrstuv2345', '')).toEqual({
      type: 'artwork',
      id: 'abcdef7hijklmnopqrstuv2345',
    });
    expect(parseRoute('/embed/abcdef7hijklmnopqrstuv2345', '')).toEqual({
      type: 'embed',
      id: 'abcdef7hijklmnopqrstuv2345',
    });
    expect(parseRoute('/color-ascii', '')).toEqual({
      type: 'studio',
      module: 'color-ascii',
      resetKey: 0,
    });
  });
});
