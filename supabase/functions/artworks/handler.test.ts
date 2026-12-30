/**
 * Regression tests for Deno-compatible PNG validation & POST /artworks handler.
 */

import { describe, it, expect, vi, beforeEach } from 'vitest';
import {
  extractPngDimensionsFromBytes,
  validatePngSignature,
  validateArtworkFile,
  MAX_PNG_DIMENSION,
} from '../_shared/pngValidation.ts';

function makeValidPngBytes(width: number, height: number, extraData: number[] = []): Uint8Array {
  const bytes = new Uint8Array(33 + extraData.length);
  // PNG signature
  bytes.set([0x89, 0x50, 0x4e, 0x47, 0x0d, 0x0a, 0x1a, 0x0a], 0);
  const view = new DataView(bytes.buffer);
  view.setUint32(8, 13, false); // IHDR length
  bytes.set([0x49, 0x48, 0x44, 0x52], 12); // "IHDR"
  view.setUint32(16, width, false);
  view.setUint32(20, height, false);
  bytes[24] = 8; // bit depth
  bytes[25] = 2; // color type
  if (extraData.length > 0) {
    bytes.set(extraData, 33);
  }
  return bytes;
}

const mockUpload = vi.fn();
const mockCreateArtworkRow = vi.fn();

vi.mock('./db.ts', () => ({
  getArtworkById: vi.fn(),
  createArtworkRow: mockCreateArtworkRow,
  updateArtworkRow: vi.fn(),
  deleteArtworkRow: vi.fn(),
}));

vi.mock('./storage.ts', () => ({
  getSupabaseStorageClient: vi.fn(() => ({
    from: vi.fn(() => ({
      upload: mockUpload,
    })),
  })),
  deleteStorageObject: vi.fn(),
}));

let handler: (req: Request) => Promise<Response>;

beforeEach(async () => {
  vi.clearAllMocks();
  const mod = await import('./handler.ts');
  handler = mod.handler;
});

describe('Deno-compatible PNG validation', () => {
  it('extracts valid PNG IHDR dimensions', async () => {
    const png = makeValidPngBytes(1024, 768);
    expect(extractPngDimensionsFromBytes(png)).toEqual({ width: 1024, height: 768 });
    expect(validatePngSignature(png)).toBe(true);

    const res = await validateArtworkFile(new Blob([png], { type: 'image/png' }));
    expect(res.valid).toBe(true);
    expect(res.width).toBe(1024);
    expect(res.height).toBe(768);
    expect(res.mimeType).toBe('image/png');
  });

  it('rejects invalid PNG signature', async () => {
    const bad = new Uint8Array([0xff, 0xd8, 0xff, 0xe0, ...new Array(30).fill(0)]);
    expect(extractPngDimensionsFromBytes(bad)).toBeNull();
    expect(validatePngSignature(bad)).toBe(false);

    const res = await validateArtworkFile(new Blob([bad], { type: 'image/png' }));
    expect(res.valid).toBe(false);
  });

  it('rejects truncated PNG headers', async () => {
    const truncated = makeValidPngBytes(100, 100).slice(0, 20);
    expect(extractPngDimensionsFromBytes(truncated)).toBeNull();

    const res = await validateArtworkFile(new Blob([truncated], { type: 'image/png' }));
    expect(res.valid).toBe(false);
  });

  it('rejects zero and oversized dimensions', async () => {
    const zeroWidth = makeValidPngBytes(0, 100);
    expect(extractPngDimensionsFromBytes(zeroWidth)).toBeNull();
    expect((await validateArtworkFile(new Blob([zeroWidth]))).valid).toBe(false);

    const oversized = makeValidPngBytes(MAX_PNG_DIMENSION + 1, 100);
    expect(extractPngDimensionsFromBytes(oversized)).toBeNull();
    expect((await validateArtworkFile(new Blob([oversized]))).valid).toBe(false);
  });
});

describe('POST /artworks multipart & settings handling', () => {
  function buildMultipartRequest(entries: Array<[string, string | Blob]>): Request {
    const form = new FormData();
    for (const [k, v] of entries) {
      if (v instanceof Blob) {
        form.append(k, v, 'artwork.png');
      } else {
        form.append(k, v);
      }
    }
    return new Request('http://localhost:54321/artworks', {
      method: 'POST',
      body: form,
    });
  }

  it('preserves exact binary PNG bytes and parses valid settings JSON', async () => {
    const highBytes = [0x80, 0x9f, 0xfe, 0xff, 0x00, 0xc3, 0x28];
    const pngBytes = makeValidPngBytes(320, 240, highBytes);
    mockUpload.mockResolvedValue({ error: null });
    mockCreateArtworkRow.mockImplementation(async (input) => ({
      id: input.id,
      visibility: input.visibility,
    }));

    const req = buildMultipartRequest([
      ['mode', 'binary'],
      ['title', 'Binary Portrait'],
      ['settingsVersion', '1'],
      ['settings', JSON.stringify({ density: 'high', isInverted: false })],
      ['file', new Blob([pngBytes], { type: 'image/png' })],
    ]);

    const res = await handler(req);
    expect(res.status).toBe(201);

    // Exact byte-for-byte preservation in storage upload
    expect(mockUpload).toHaveBeenCalledTimes(1);
    const uploadedBytes = mockUpload.mock.calls[0][1] as Uint8Array;
    expect(uploadedBytes).toBeInstanceOf(Uint8Array);
    expect(Array.from(uploadedBytes)).toEqual(Array.from(pngBytes));

    // Parsed settings object passed to DB
    expect(mockCreateArtworkRow).toHaveBeenCalledWith(
      expect.objectContaining({
        mode: 'binary',
        title: 'Binary Portrait',
        width: 320,
        height: 240,
        settings: { density: 'high', isInverted: false },
      }),
    );
  });

  it('rejects missing file with 400', async () => {
    const req = buildMultipartRequest([
      ['mode', 'binary'],
      ['title', 'No File'],
      ['settingsVersion', '1'],
      ['settings', '{}'],
    ]);
    const res = await handler(req);
    expect(res.status).toBe(400);
  });

  it('rejects missing required title with 400', async () => {
    const pngBytes = makeValidPngBytes(100, 100);
    const req = buildMultipartRequest([
      ['mode', 'binary'],
      ['settingsVersion', '1'],
      ['settings', '{}'],
      ['file', new Blob([pngBytes], { type: 'image/png' })],
    ]);
    const res = await handler(req);
    expect(res.status).toBe(400);
  });

  it('rejects invalid settings JSON with 400', async () => {
    const pngBytes = makeValidPngBytes(100, 100);
    const req = buildMultipartRequest([
      ['mode', 'binary'],
      ['title', 'Bad Settings'],
      ['settingsVersion', '1'],
      ['settings', '{invalid-json'],
      ['file', new Blob([pngBytes], { type: 'image/png' })],
    ]);
    const res = await handler(req);
    expect(res.status).toBe(400);
    const body = await res.json();
    expect(body.error.code).toBe('VALIDATION_ERROR');
  });

  it('exports Deno-compatible handler entrypoint', async () => {
    const artworksEntry = await import('./index.ts');
    const mediaEntry = await import('../artwork-media/index.ts');
    expect(typeof artworksEntry.default).toBe('function');
    expect(typeof mediaEntry.default).toBe('function');
  });
});
