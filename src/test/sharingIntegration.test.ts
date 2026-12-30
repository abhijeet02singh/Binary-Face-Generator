/**
 * Integration tests for Phase 2: Supabase Local Storage + Artwork API
 *
 * These tests require a running local Supabase instance (supabase start).
 * They test the complete Edge Function flow against real DB + Storage.
 *
 * Run with: npx vitest run src/test/sharingIntegration.test.ts
 */

import { describe, it, expect, beforeAll, afterAll } from 'vitest';

// ── Test configuration ────────────────────────────────────────────────────────

const SUPABASE_URL = 'http://localhost:54321';
const SUPABASE_ANON_KEY = 'eyJhbGciOiJIUzI1NiIsInR5cCI6IkpXVCJ9.eyJpc3MiOiJzdXBhYmFzZS1kZW1vIiwicm9sZSI6ImFub24iLCJleHAiOjE5ODM4MTI5OTZ9.CRXP1A7WOeoJeXxjNni43kdQwgnWNReilDMblYTn_I0';
const SUPABASE_SERVICE_ROLE_KEY = 'eyJhbGciOiJIUzI1NiIsInR5cCI6IkpXVCJ9.eyJpc3MiOiJzdXBhYmFzZS1kZW1vIiwicm9sZSI6InNlcnZpY2Vfcm9sZSIsImV4cCI6MTk4MzgxMjk5Nn0.EGIM96RAZx35lJzdJsyH-qQwv8Hdp7fsn3W0YpN81IU';

const API_BASE = `${SUPABASE_URL}/functions/v1/artworks`;

// Supabase client for direct DB/Storage interaction in tests
let supabase: any = null;
let supabaseAdmin: any = null;

// Helper to dynamically import supabase-js
async function getClients() {
  const { createClient } = await import('@supabase/supabase-js');
  if (!supabase) {
    supabase = createClient(SUPABASE_URL, SUPABASE_ANON_KEY);
    supabaseAdmin = createClient(SUPABASE_URL, SUPABASE_SERVICE_ROLE_KEY);
  }
  return { supabase, supabaseAdmin };
}

// PNG helpers
function createTestPng(width: number, height: number): Blob {
  // Minimal valid PNG: signature + IHDR + IDAT (empty) + IEND
  const signature = new Uint8Array([0x89, 0x50, 0x4E, 0x47, 0x0D, 0x0A, 0x1A, 0x0A]);
  
  // IHDR chunk
  const ihdrData = new Uint8Array(13);
  new DataView(ihdrData.buffer).setUint32(0, width);
  new DataView(ihdrData.buffer).setUint32(4, height);
  ihdrData[8] = 8; // bit depth
  ihdrData[9] = 2; // color type (truecolor)
  ihdrData[10] = 0; // compression
  ihdrData[11] = 0; // filter
  ihdrData[12] = 0; // interlace
  
  const ihdrLen = new Uint8Array([0, 0, 0, 13]);
  const ihdrType = new TextEncoder().encode('IHDR');
  const ihdrCrc = crc32(new Uint8Array([...ihdrType, ...ihdrData]));
  
  // IDAT chunk (empty compressed data)
  const idatData = new Uint8Array([0x78, 0x9c, 0x63, 0x00, 0x00, 0x00, 0x00, 0x00]); // zlib + empty data
  const idatLen = new Uint8Array([0, 0, 0, 8]);
  const idatType = new TextEncoder().encode('IDAT');
  const idatCrc = crc32(new Uint8Array([...idatType, ...idatData]));
  
  // IEND chunk
  const iendLen = new Uint8Array([0, 0, 0, 0]);
  const iendType = new TextEncoder().encode('IEND');
  const iendCrc = crc32(iendType);
  
  const totalLen = signature.length + 
    4 + 4 + 13 + 4 + // IHDR
    4 + 4 + 8 + 4 + // IDAT
    4 + 4 + 4; // IEND
  
  const result = new Uint8Array(totalLen);
  let offset = 0;
  result.set(signature, offset); offset += signature.length;
  result.set(ihdrLen, offset); offset += 4;
  result.set(ihdrType, offset); offset += 4;
  result.set(ihdrData, offset); offset += 13;
  result.set(ihdrCrc, offset); offset += 4;
  result.set(idatLen, offset); offset += 4;
  result.set(idatType, offset); offset += 4;
  result.set(idatData, offset); offset += 8;
  result.set(idatCrc, offset); offset += 4;
  result.set(iendLen, offset); offset += 4;
  result.set(iendType, offset); offset += 4;
  result.set(iendCrc, offset);
  
  return new Blob([result], { type: 'image/png' });
}

function crc32(data: Uint8Array): Uint8Array {
  const table: number[] = [];
  for (let i = 0; i < 256; i++) {
    let c = i;
    for (let j = 0; j < 8; j++) {
      c = (c & 1) ? (0xEDB88320 ^ (c >>> 1)) : (c >>> 1);
    }
    table[i] = c;
  }
  
  let crc = 0xFFFFFFFF;
  for (const byte of data) {
    crc = table[(crc ^ byte) & 0xFF] ^ (crc >>> 8);
  }
  crc = crc ^ 0xFFFFFFFF;
  
  return new Uint8Array([
    (crc >>> 24) & 0xFF,
    (crc >>> 16) & 0xFF,
    (crc >>> 8) & 0xFF,
    crc & 0xFF,
  ]);
}

// ── Test setup ────────────────────────────────────────────────────────────────

let skipIntegration = false;

async function checkSupabaseAvailable(): Promise<boolean> {
  try {
    const res = await fetch(`${SUPABASE_URL}/rest/v1/`, {
      headers: { apikey: SUPABASE_ANON_KEY },
    });
    return res.ok;
  } catch {
    return false;
  }
}

beforeAll(async () => {
  const available = await checkSupabaseAvailable();
  if (!available) {
    console.log('⚠️ Local Supabase not running — skipping integration tests');
    console.log('   Run `supabase start` to enable them');
    skipIntegration = true;
    return;
  }
  
  const { supabaseAdmin } = await getClients();
  
  // Clean up test bucket
  await supabaseAdmin.storage.from('artworks').remove(['test/']);
}, 30000);

afterAll(async () => {
  if (skipIntegration) return;
  const { supabaseAdmin } = await getClients();
  // Cleanup
  await supabaseAdmin.storage.from('artworks').remove(['test/']);
});

// ── Test helpers ──────────────────────────────────────────────────────────────

async function createArtworkApi(formData: FormData): Promise<Response> {
  return fetch(API_BASE, {
    method: 'POST',
    body: formData,
  });
}

async function getArtworkApi(id: string): Promise<Response> {
  return fetch(`${API_BASE}/${encodeURIComponent(id)}`, {
    method: 'GET',
    headers: { Accept: 'application/json' },
  });
}

async function patchArtworkApi(id: string, body: object, managementSecret: string): Promise<Response> {
  return fetch(`${API_BASE}/${encodeURIComponent(id)}`, {
    method: 'PATCH',
    headers: {
      'Content-Type': 'application/json',
      'x-management-secret': managementSecret,
    },
    body: JSON.stringify(body),
  });
}

async function deleteArtworkApi(id: string, managementSecret: string): Promise<Response> {
  return fetch(`${API_BASE}/${encodeURIComponent(id)}`, {
    method: 'DELETE',
    headers: {
      'x-management-secret': managementSecret,
    },
  });
}

async function getArtworkMediaApi(id: string): Promise<Response> {
  return fetch(`${SUPABASE_URL}/functions/v1/artwork-media/${encodeURIComponent(id)}`, {
    method: 'GET',
  });
}

// ── Integration Tests ────────────────────────────────────────────────────────

describe('Phase 2: Supabase Storage + Artwork API (Integration)', () => {
  
  const testPng = createTestPng(100, 100);
  
  function createTestFormData(overrides: Record<string, any> = {}) {
    const form = new FormData();
    form.append('file', testPng, 'artwork.png');
    form.append('mode', overrides.mode || 'color-ascii');
    form.append('title', overrides.title || 'Test Artwork');
    form.append('description', overrides.description || 'Integration test');
    form.append('settings', JSON.stringify(overrides.settings || { density: 'high', charSize: 10 }));
    form.append('settingsVersion', String(overrides.settingsVersion || 1));
    return form;
  }

  describe('POST /artworks', () => {
    it('should create an artwork with valid PNG and return management secret', async () => {
      if (skipIntegration) { console.log('skip'); return; }
      
      const form = createTestFormData({ title: 'Valid PNG Test' });
      const res = await createArtworkApi(form);
      
      expect(res.status).toBe(201);
      
      const data = await res.json();
      expect(data.data.id).toMatch(/^[a-z2-6]{26}$/);
      expect(data.data.visibility).toBe('unlisted');
      expect(data.data.managementSecret).toMatch(/^[a-z2-6]{32}$/);
      expect(data.data.artworkUrl).toContain('/storage/v1/object/public/artworks/');
      expect(data.data.imageUrl).toContain('/storage/v1/object/public/artworks/');
      expect(data.data.embedUrl).toContain('/artworks/');
    });

    it('should reject non-PNG files (wrong signature)', async () => {
      if (skipIntegration) { console.log('skip'); return; }
      
      const fakePng = new Blob([new Uint8Array([0xFF, 0xD8, 0xFF])], { type: 'image/jpeg' });
      const form = new FormData();
      form.append('file', fakePng, 'artwork.jpg');
      form.append('mode', 'color-ascii');
      form.append('title', 'Invalid File');
      form.append('settings', JSON.stringify({}));
      form.append('settingsVersion', '1');
      
      const res = await createArtworkApi(form);
      expect(res.status).toBe(400);
      
      const data = await res.json();
      expect(data.error.code).toBe('VALIDATION_ERROR');
      expect(data.error.message).toContain('PNG');
    });

    it('should reject files exceeding size limit', async () => {
      if (skipIntegration) { console.log('skip'); return; }
      
      const largeFile = new Blob([new Uint8Array(51 * 1024 * 1024)], { type: 'image/png' });
      const form = new FormData();
      form.append('file', largeFile, 'large.png');
      form.append('mode', 'color-ascii');
      form.append('title', 'Large File');
      form.append('settings', JSON.stringify({}));
      form.append('settingsVersion', '1');
      
      const res = await createArtworkApi(form);
      expect(res.status).toBe(400);
      
      const data = await res.json();
      expect(data.error.code).toBe('VALIDATION_ERROR');
      expect(data.error.message).toContain('size');
    });

    it('should reject unsupported mode', async () => {
      if (skipIntegration) { console.log('skip'); return; }
      
      const form = createTestFormData({ mode: 'invalid-mode' });
      const res = await createArtworkApi(form);
      expect(res.status).toBe(400);
      
      const data = await res.json();
      expect(data.error.code).toBe('VALIDATION_ERROR');
      expect(data.error.message).toContain('mode');
    });

    it('should reject unsupported settingsVersion', async () => {
      if (skipIntegration) { console.log('skip'); return; }
      
      const form = createTestFormData({ settingsVersion: 999 });
      const res = await createArtworkApi(form);
      expect(res.status).toBe(400);
      
      const data = await res.json();
      expect(data.error.code).toBe('VALIDATION_ERROR');
      expect(data.error.message).toContain('settingsVersion');
    });

    it('should reject empty title', async () => {
      if (skipIntegration) { console.log('skip'); return; }
      
      const form = createTestFormData({ title: '   ' });
      const res = await createArtworkApi(form);
      expect(res.status).toBe(400);
      
      const data = await res.json();
      expect(data.error.code).toBe('VALIDATION_ERROR');
      expect(data.error.message).toContain('title');
    });

    it('should reject missing multipart boundary', async () => {
      if (skipIntegration) { console.log('skip'); return; }
      
      const res = await fetch(API_BASE, {
        method: 'POST',
        headers: { 'Content-Type': 'multipart/form-data' }, // No boundary
        body: 'invalid',
      });
      expect(res.status).toBe(400);
      
      const data = await res.json();
      expect(data.error.code).toBe('VALIDATION_ERROR');
      expect(data.error.message).toContain('boundary');
    });
  });

  describe('GET /artworks/:id', () => {
    let createdId: string;
    let managementSecret: string;

    beforeAll(async () => {
      if (skipIntegration) { console.log('skip'); return; }
      
      const form = createTestFormData({ title: 'GET Test Artwork' });
      const res = await createArtworkApi(form);
      const data = await res.json();
      createdId = data.data.id;
      managementSecret = data.data.managementSecret;
    });

    it('should return public metadata for unlisted artwork', async () => {
      if (skipIntegration) { console.log('skip'); return; }
      
      const res = await getArtworkApi(createdId);
      expect(res.status).toBe(200);
      
      const data = await res.json();
      expect(data.data.id).toBe(createdId);
      expect(data.data.title).toBe('GET Test Artwork');
      expect(data.data.mode).toBe('color-ascii');
      expect(data.data.visibility).toBe('unlisted');
      expect(data.data.width).toBe(100);
      expect(data.data.height).toBe(100);
      expect(data.data.mimeType).toBe('image/png');
      
      // Sensitive fields MUST NOT be present
      expect(data.data).not.toHaveProperty('managementSecret');
      expect(data.data).not.toHaveProperty('management_secret_hash');
      expect(data.data).not.toHaveProperty('storage_path');
      expect(data.data).not.toHaveProperty('status');
      expect(data.data).not.toHaveProperty('deleted_at');
    });

    it('should return 404 for invalid ID format', async () => {
      if (skipIntegration) { console.log('skip'); return; }
      
      const res = await getArtworkApi('invalid-id-format');
      expect(res.status).toBe(404);
    });

    it('should return 410 for deleted artwork', async () => {
      if (skipIntegration) { console.log('skip'); return; }
      
      // Create another artwork and delete it
      const form = createTestFormData({ title: 'To Delete' });
      const createRes = await createArtworkApi(form);
      const createData = await createRes.json();
      
      await deleteArtworkApi(createData.data.id, createData.data.managementSecret);
      
      const res = await getArtworkApi(createData.data.id);
      expect(res.status).toBe(410);
    });
  });

  describe('PATCH /artworks/:id', () => {
    let createdId: string;
    let managementSecret: string;

    beforeAll(async () => {
      if (skipIntegration) { console.log('skip'); return; }
      
      const form = createTestFormData({ title: 'Original Title' });
      const res = await createArtworkApi(form);
      const data = await res.json();
      createdId = data.data.id;
      managementSecret = data.data.managementSecret;
    });

    it('should update title with valid management secret', async () => {
      if (skipIntegration) { console.log('skip'); return; }
      
      const res = await patchArtworkApi(createdId, { title: 'Updated Title' }, managementSecret);
      expect(res.status).toBe(200);
      
      const data = await res.json();
      expect(data.title).toBe('Updated Title');
      expect(data.id).toBe(createdId);
      expect(data.updatedAt).toBeDefined();
    });

    it('should update description', async () => {
      if (skipIntegration) { console.log('skip'); return; }
      
      const res = await patchArtworkApi(createdId, { description: 'New description' }, managementSecret);
      expect(res.status).toBe(200);
      
      const data = await res.json();
      expect(data.description).toBe('New description');
    });

    it('should update visibility to public', async () => {
      if (skipIntegration) { console.log('skip'); return; }
      
      const res = await patchArtworkApi(createdId, { visibility: 'public' }, managementSecret);
      expect(res.status).toBe(200);
      
      const data = await res.json();
      expect(data.visibility).toBe('public');
    });

    it('should reject missing management secret', async () => {
      if (skipIntegration) { console.log('skip'); return; }
      
      const res = await patchArtworkApi(createdId, { title: 'No Secret' }, '');
      expect(res.status).toBe(401);
      
      const data = await res.json();
      expect(data.error.code).toBe('UNAUTHORIZED');
    });

    it('should reject invalid management secret', async () => {
      if (skipIntegration) { console.log('skip'); return; }
      
      const res = await patchArtworkApi(createdId, { title: 'Wrong Secret' }, 'aaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaa');
      expect(res.status).toBe(403);
      
      const data = await res.json();
      expect(data.error.code).toBe('FORBIDDEN');
    });

    it('should reject empty body', async () => {
      if (skipIntegration) { console.log('skip'); return; }
      
      const res = await fetch(`${API_BASE}/${encodeURIComponent(createdId)}`, {
        method: 'PATCH',
        headers: {
          'Content-Type': 'application/json',
          'x-management-secret': managementSecret,
        },
        body: '{}',
      });
      expect(res.status).toBe(400);
      
      const data = await res.json();
      expect(data.error.code).toBe('VALIDATION_ERROR');
    });

    it('should reject unknown fields', async () => {
      if (skipIntegration) { console.log('skip'); return; }
      
      const res = await patchArtworkApi(createdId, { unknownField: 'value' }, managementSecret);
      expect(res.status).toBe(400);
      
      const data = await res.json();
      expect(data.error.code).toBe('VALIDATION_ERROR');
      expect(data.error.message).toContain('unknown');
    });

    it('should reject mode change (immutable)', async () => {
      if (skipIntegration) { console.log('skip'); return; }
      
      const res = await patchArtworkApi(createdId, { mode: 'binary' } as any, managementSecret);
      expect(res.status).toBe(400);
    });
  });

  describe('DELETE /artworks/:id', () => {
    let managementSecret: string;

    it('should soft-delete artwork and remove storage object', async () => {
      if (skipIntegration) { console.log('skip'); return; }
      
      const form = createTestFormData({ title: 'To Be Deleted' });
      const createRes = await createArtworkApi(form);
      const createData = await createRes.json();
      
      managementSecret = createData.data.managementSecret;
      
      const res = await deleteArtworkApi(createData.data.id, managementSecret);
      expect(res.status).toBe(200);
      
      const data = await res.json();
      expect(data.id).toBe(createData.data.id);
      expect(data.status).toBe('deleted');
      expect(data.deletedAt).toBeDefined();
    });

    it('should return 410 for deleted artwork (idempotent)', async () => {
      if (skipIntegration) { console.log('skip'); return; }
      
      // Try to delete again
      const form = createTestFormData({ title: 'Another Delete' });
      const createRes = await createArtworkApi(form);
      const createData = await createRes.json();
      
      await deleteArtworkApi(createData.data.id, createData.data.managementSecret);
      
      const res = await deleteArtworkApi(createData.data.id, createData.data.managementSecret);
      expect(res.status).toBe(410);
    });

    it('should reject missing management secret', async () => {
      if (skipIntegration) { console.log('skip'); return; }
      
      const form = createTestFormData({ title: 'Delete No Secret' });
      const createRes = await createArtworkApi(form);
      const createData = await createRes.json();
      
      const res = await deleteArtworkApi(createData.data.id, '');
      expect(res.status).toBe(401);
    });

    it('should reject invalid management secret', async () => {
      if (skipIntegration) { console.log('skip'); return; }
      
      const form = createTestFormData({ title: 'Delete Wrong Secret' });
      const createRes = await createArtworkApi(form);
      const createData = await createRes.json();
      
      const res = await deleteArtworkApi(createData.data.id, 'aaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaa');
      expect(res.status).toBe(403);
    });
  });

  describe('GET /artwork-media/:id (Controlled Image Delivery)', () => {
    let publicId: string;
    let unlistedId: string;
    let privateId: string;

    beforeAll(async () => {
      if (skipIntegration) { console.log('skip'); return; }
      
      // Create three artworks with different visibilities
      const form1 = createTestFormData({ title: 'Public Media' });
      const res1 = await createArtworkApi(form1);
      const data1 = await res1.json();
      publicId = data1.data.id;
      await patchArtworkApi(publicId, { visibility: 'public' }, data1.data.managementSecret);
      
      const form2 = createTestFormData({ title: 'Unlisted Media' });
      const res2 = await createArtworkApi(form2);
      const data2 = await res2.json();
      unlistedId = data2.data.id;
      
      const form3 = createTestFormData({ title: 'Private Media' });
      const res3 = await createArtworkApi(form3);
      const data3 = await res3.json();
      privateId = data3.data.id;
      await patchArtworkApi(privateId, { visibility: 'private' }, data3.data.managementSecret);
    });

    it('should serve PNG for public artwork', async () => {
      if (skipIntegration) { console.log('skip'); return; }
      
      const res = await getArtworkMediaApi(publicId);
      expect(res.status).toBe(200);
      expect(res.headers.get('Content-Type')).toBe('image/png');
      expect(res.headers.get('Cache-Control')).toContain('no-store');
      
      const buffer = await res.arrayBuffer();
      expect(buffer.byteLength).toBeGreaterThan(100);
      
      // Verify PNG signature
      const bytes = new Uint8Array(buffer.slice(0, 8));
      expect(bytes[0]).toBe(0x89);
      expect(bytes[1]).toBe(0x50);
      expect(bytes[2]).toBe(0x4E);
      expect(bytes[3]).toBe(0x47);
    });

    it('should serve PNG for unlisted artwork', async () => {
      if (skipIntegration) { console.log('skip'); return; }
      
      const res = await getArtworkMediaApi(unlistedId);
      expect(res.status).toBe(200);
      expect(res.headers.get('Content-Type')).toBe('image/png');
    });

    it('should return 404 for private artwork', async () => {
      if (skipIntegration) { console.log('skip'); return; }
      
      const res = await getArtworkMediaApi(privateId);
      expect(res.status).toBe(404);
    });

    it('should return 404 for deleted artwork', async () => {
      if (skipIntegration) { console.log('skip'); return; }
      
      const form = createTestFormData({ title: 'Delete Media' });
      const createRes = await createArtworkApi(form);
      const createData = await createRes.json();
      
      await deleteArtworkApi(createData.data.id, createData.data.managementSecret);
      
      const res = await getArtworkMediaApi(createData.data.id);
      expect(res.status).toBe(404);
    });

    it('should return 404 for non-existent ID', async () => {
      if (skipIntegration) { console.log('skip'); return; }
      
      const res = await getArtworkMediaApi('aaaaaaaaaaaaaaaaaaaaaaaaaa');
      expect(res.status).toBe(404);
    });
  });

  describe('CORS', () => {
    it('should include CORS headers in responses', async () => {
      if (skipIntegration) { console.log('skip'); return; }
      
      const form = createTestFormData({ title: 'CORS Test' });
      const res = await createArtworkApi(form);
      
      expect(res.headers.get('Access-Control-Allow-Origin')).toBeTruthy();
      expect(res.headers.get('Access-Control-Allow-Methods')).toContain('POST');
    });

    it('should handle OPTIONS preflight', async () => {
      if (skipIntegration) { console.log('skip'); return; }
      
      const res = await fetch(API_BASE, {
        method: 'OPTIONS',
        headers: {
          'Origin': 'http://localhost:5173',
          'Access-Control-Request-Method': 'POST',
        },
      });
      
      expect(res.status).toBe(204);
      expect(res.headers.get('Access-Control-Allow-Methods')).toContain('POST');
    });
  });
});

// Run with: npx vitest run src/test/sharingIntegration.test.ts
