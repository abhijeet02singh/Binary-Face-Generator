/// <reference types="vitest/globals" />
import { describe, it, expect } from 'vitest';
import {
  validateMode,
  validateVisibility,
  validateTitle,
  validateDescription,
  validateSettingsVersion,
  validateSettingsJson,
  validateCreateArtworkFields,
  validateUpdateArtworkFields,
  sanitizeArtworkMetadata,
} from '../../supabase/functions/_shared/validation';

import {
  generateArtworkId,
  generateManagementSecret,
  hashManagementSecret,
  verifyManagementSecret,
  timingSafeEqual,
  extractManagementSecret,
  ARTWORK_ID_LENGTH,
  MANAGEMENT_SECRET_LENGTH,
} from '../../supabase/functions/_shared/security';

import type { SUPPORTED_SETTINGS_VERSIONS } from '../../supabase/functions/_shared/types';

describe('validation - primitives', () => {
  describe('validateMode', () => {
    it('accepts binary', () => {
      expect(validateMode('binary').ok).toBe(true);
    });
    it('accepts color-ascii', () => {
      expect(validateMode('color-ascii').ok).toBe(true);
    });
    it('rejects unknown', () => {
      expect(validateMode('unknown').ok).toBe(false);
    });
    it('rejects non-string', () => {
      expect(validateMode(123).ok).toBe(false);
    });
  });

  describe('validateVisibility', () => {
    it('accepts unlisted', () => {
      expect(validateVisibility('unlisted').ok).toBe(true);
    });
    it('accepts public', () => {
      expect(validateVisibility('public').ok).toBe(true);
    });
    it('accepts private', () => {
      expect(validateVisibility('private').ok).toBe(true);
    });
    it('rejects unknown', () => {
      expect(validateVisibility('secret').ok).toBe(false);
    });
  });

  describe('validateTitle', () => {
    it('accepts non-empty string', () => {
      expect(validateTitle('My Artwork').ok).toBe(true);
    });
    it('trims whitespace', () => {
      const r = validateTitle('  trimmed  ');
      expect(r.ok).toBe(true);
      if (r.ok) expect(r.value).toBe('trimmed');
    });
    it('rejects empty after trim', () => {
      expect(validateTitle('   ').ok).toBe(false);
    });
    it('rejects too long', () => {
      expect(validateTitle('a'.repeat(121)).ok).toBe(false);
    });
    it('rejects non-string', () => {
      expect(validateTitle(123).ok).toBe(false);
    });
  });

  describe('validateDescription', () => {
    it('accepts string', () => {
      expect(validateDescription('A nice portrait').ok).toBe(true);
    });
    it('accepts null', () => {
      const r = validateDescription(null);
      expect(r.ok).toBe(true);
      if (r.ok) expect(r.value).toBe(null);
    });
    it('accepts undefined', () => {
      const r = validateDescription(undefined);
      expect(r.ok).toBe(true);
      if (r.ok) expect(r.value).toBe(null);
    });
    it('trims and accepts empty as null', () => {
      const r = validateDescription('   ');
      expect(r.ok).toBe(true);
      if (r.ok) expect(r.value).toBe(null);
    });
    it('rejects too long', () => {
      expect(validateDescription('a'.repeat(1001)).ok).toBe(false);
    });
  });

  describe('validateSettingsVersion', () => {
    const supported: typeof SUPPORTED_SETTINGS_VERSIONS = {
      binary: [1, 2],
      'color-ascii': [1],
      'uniform-character': [1],
    };
    it('accepts integer in list', () => {
      expect(validateSettingsVersion(1, 'binary', supported).ok).toBe(true);
    });
    it('accepts numeric string', () => {
      expect(validateSettingsVersion('2', 'binary', supported).ok).toBe(true);
    });
    it('rejects unsupported version', () => {
      expect(validateSettingsVersion(3, 'binary', supported).ok).toBe(false);
    });
    it('rejects negative', () => {
      expect(validateSettingsVersion(-1, 'binary', supported).ok).toBe(false);
    });
    it('rejects float', () => {
      expect(validateSettingsVersion(1.5, 'binary', supported).ok).toBe(false);
    });
    it('rejects non-numeric', () => {
      expect(validateSettingsVersion('abc', 'binary', supported).ok).toBe(false);
    });
  });

  describe('validateSettingsJson', () => {
    it('accepts valid binary settings', () => {
      const result = validateSettingsJson(
        { density: 'high', charSize: 10, contrast: 20 },
        'binary',
      );
      expect(result.ok).toBe(true);
    });
    it('accepts valid color-ascii settings', () => {
      const result = validateSettingsJson(
        { density: 'high', quality: 'high', shadowLift: 15 },
        'color-ascii',
      );
      expect(result.ok).toBe(true);
    });
    it('rejects array', () => {
      expect(validateSettingsJson([1, 2], 'binary').ok).toBe(false);
    });
    it('rejects null', () => {
      expect(validateSettingsJson(null, 'binary').ok).toBe(false);
    });
    it('rejects unknown key', () => {
      expect(validateSettingsJson({ unknownKey: 1 }, 'binary').ok).toBe(false);
    });
    it('rejects cross-mode key', () => {
      expect(validateSettingsJson({ gamma: 1 }, 'binary').ok).toBe(false);
    });
    it('accepts arrays of scalars', () => {
      expect(validateSettingsJson({ customChars: ['a', 'b', 'c'] }, 'binary').ok).toBe(true);
    });
    it('rejects array of objects', () => {
      expect(validateSettingsJson({ customChars: [{ a: 1 }] }, 'binary').ok).toBe(false);
    });
    it('rejects oversized JSON', () => {
      const big = { customChars: 'x'.repeat(9000) };
      expect(validateSettingsJson(big, 'binary').ok).toBe(false);
    });
  });

  describe('validateCreateArtworkFields', () => {
    const supported: typeof SUPPORTED_SETTINGS_VERSIONS = {
      binary: [1],
      'color-ascii': [1],
      'uniform-character': [1],
    };
    const makeFile = (size: number) => ({ size, type: 'image/png' }) as Blob;

    it('accepts valid fields', () => {
      const r = validateCreateArtworkFields({
        file: makeFile(1000),
        mode: 'binary',
        title: 'Test',
        description: 'Desc',
        settings: { density: 'high' },
        settingsVersion: 1,
      }, supported);
      expect(r.ok).toBe(true);
    });
    it('rejects missing file', () => {
      const r = validateCreateArtworkFields({
        mode: 'binary',
        title: 'Test',
        settings: {},
        settingsVersion: 1,
      } as Parameters<typeof validateCreateArtworkFields>[0], supported);
      expect(r.ok).toBe(false);
    });
  });

  describe('validateUpdateArtworkFields', () => {
    it('accepts single field', () => {
      const r = validateUpdateArtworkFields({ title: 'New' });
      expect(r.ok).toBe(true);
      if (r.ok) expect(r.value.title).toBe('New');
    });
    it('accepts all fields', () => {
      const r = validateUpdateArtworkFields({
        title: 'New',
        description: 'Desc',
        visibility: 'public',
      });
      expect(r.ok).toBe(true);
    });
    it('rejects empty body', () => {
      expect(validateUpdateArtworkFields({}).ok).toBe(false);
    });
    it('rejects unknown field', () => {
      expect(validateUpdateArtworkFields({ unknown: 1 }).ok).toBe(false);
    });
    it('rejects invalid visibility', () => {
      expect(validateUpdateArtworkFields({ visibility: 'secret' }).ok).toBe(false);
    });
    it('accepts null description to clear', () => {
      const r = validateUpdateArtworkFields({ description: null });
      expect(r.ok).toBe(true);
      if (r.ok) expect(r.value.description).toBe(null);
    });
  });

  describe('sanitizeArtworkMetadata', () => {
    it('returns allowlisted fields only', () => {
      const row = {
        id: 'abc123xy',
        title: 'Test',
        description: 'Desc',
        mode: 'color-ascii',
        visibility: 'unlisted',
        mime_type: 'image/png',
        width: 100,
        height: 200,
        settings_version: 1,
        settings: { density: 'high' },
        created_at: '2026-01-01T00:00:00Z',
        updated_at: '2026-01-01T00:00:00Z',
        management_secret_hash: 'should-not-appear',
        storage_path: 'should-not-appear',
        status: 'active',
        deleted_at: null,
      };
      const out = sanitizeArtworkMetadata(row);
      expect(out.id).toBe('abc123xy');
      expect(out.title).toBe('Test');
      expect(out.mode).toBe('color-ascii');
      expect(out.visibility).toBe('unlisted');
      expect(out.mimeType).toBe('image/png');
      expect(out.settingsVersion).toBe(1);
      // Sensitive fields must not appear
      expect('management_secret_hash' in out).toBe(false);
      expect('storage_path' in out).toBe(false);
      expect('status' in out).toBe(false);
      expect('deleted_at' in out).toBe(false);
    });
  });
});

describe('security - ID & secret generation', () => {
  it('generateArtworkId returns 26 lowercase base32 chars', () => {
    const id = generateArtworkId();
    expect(id.length).toBe(ARTWORK_ID_LENGTH);
    expect(id).toMatch(/^[a-z2-7]+$/);
  });
  it('generateArtworkId is not predictable (different on each call)', () => {
    const ids = new Set<string>();
    for (let i = 0; i < 100; i++) ids.add(generateArtworkId());
    expect(ids.size).toBe(100);
  });

  it('generateManagementSecret returns 32 lowercase base32 chars', () => {
    const secret = generateManagementSecret();
    expect(secret.length).toBe(MANAGEMENT_SECRET_LENGTH);
    expect(secret).toMatch(/^[a-z2-7]+$/);
  });
});

describe('security - hash & verify', () => {
  it('hashManagementSecret produces self-describing format', async () => {
    const secret = generateManagementSecret();
    const hash = await hashManagementSecret(secret);
    expect(hash).toMatch(/^pbkdf2\$\d+\$[A-Za-z0-9_-]+\$[A-Za-z0-9_-]+$/);
  });

  it('verifyManagementSecret returns true for correct secret', async () => {
    const secret = generateManagementSecret();
    const hash = await hashManagementSecret(secret);
    const ok = await verifyManagementSecret(secret, hash);
    expect(ok).toBe(true);
  });

  it('verifyManagementSecret returns false for wrong secret', async () => {
    const secret = generateManagementSecret();
    const hash = await hashManagementSecret(secret);
    const ok = await verifyManagementSecret('wrong' + secret, hash);
    expect(ok).toBe(false);
  });

  it('verifyManagementSecret rejects malformed hash', async () => {
    const ok = await verifyManagementSecret('secret', 'not-a-hash');
    expect(ok).toBe(false);
  });

  it('verifyManagementSecret rejects wrong algorithm', async () => {
    const ok = await verifyManagementSecret('secret', 'scrypt$salt$hash');
    expect(ok).toBe(false);
  });
});

describe('security - timingSafeEqual', () => {
  it('returns true for equal arrays', () => {
    const a = new Uint8Array([1, 2, 3]);
    const b = new Uint8Array([1, 2, 3]);
    expect(timingSafeEqual(a, b)).toBe(true);
  });
  it('returns false for different arrays', () => {
    const a = new Uint8Array([1, 2, 3]);
    const b = new Uint8Array([1, 2, 4]);
    expect(timingSafeEqual(a, b)).toBe(false);
  });
  it('returns false for different lengths', () => {
    const a = new Uint8Array([1, 2]);
    const b = new Uint8Array([1, 2, 3]);
    expect(timingSafeEqual(a, b)).toBe(false);
  });
});

describe('security - extractManagementSecret', () => {
  it('extracts header when present', () => {
    const req = { headers: { get: (n: string) => n === 'x-management-secret' ? 'abc123' : null } };
    expect(extractManagementSecret(req)).toBe('abc123');
  });
  it('returns null when missing', () => {
    const req = { headers: { get: () => null } };
    expect(extractManagementSecret(req)).toBeNull();
  });
  it('returns null when empty', () => {
    const req = { headers: { get: (n: string) => n === 'x-management-secret' ? '' : null } };
    expect(extractManagementSecret(req)).toBeNull();
  });
  it('trims whitespace', () => {
    const req = { headers: { get: (n: string) => n === 'x-management-secret' ? '  secret  ' : null } };
    expect(extractManagementSecret(req)).toBe('secret');
  });
});