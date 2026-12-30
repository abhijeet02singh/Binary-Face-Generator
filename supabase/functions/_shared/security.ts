/**
 * Cryptographic security primitives for the artwork API.
 *
 * - IDs: 128+ bits of CSPRNG entropy, URL-safe base32, unguessable.
 * - Management secret: 160+ bits of CSPRNG entropy, returned exactly once,
 *   stored only as a salted hash.
 * - Verification uses constant-time comparison to avoid timing oracles.
 *
 * Web Crypto only (`crypto.getRandomValues`, `crypto.subtle`) — available in
 * Deno (Edge Functions) and modern browsers/Node (tests).
 */

/** URL-safe base32 alphabet (RFC 4648, lowercased, no padding). */
const BASE32_ALPHABET = 'abcdefghijklmnopqrstuvwxyz234567' as const;

/** Entropy for artwork IDs: 16 bytes = 128 bits. */
const ID_RANDOM_BYTES = 16;
/** Encoded length of a 16-byte ID in base32 (ceil(16*8/5) = 26 chars). */
export const ARTWORK_ID_LENGTH = 26;

/** Entropy for management secrets: 20 bytes = 160 bits. */
const SECRET_RANDOM_BYTES = 20;
/** Encoded length of a 20-byte secret in base32 (ceil(20*8/5) = 32 chars). */
export const MANAGEMENT_SECRET_LENGTH = 32;

/**
 * Encode raw bytes to URL-safe base32 (RFC 4648, lowercase, no padding).
 * Processes the input as a bitstream, emitting 5-bit groups.
 */
function encodeBase32(bytes: Uint8Array): string {
  let bits = 0;
  let bitCount = 0;
  let out = '';
  for (const byte of bytes) {
    bits = (bits << 8) | byte;
    bitCount += 8;
    while (bitCount >= 5) {
      bitCount -= 5;
      const index = (bits >> bitCount) & 0x1f;
      out += BASE32_ALPHABET[index];
    }
  }
  // Final partial group: if any remaining bits, pad with zeros to 5 bits
  if (bitCount > 0) {
    const index = (bits << (5 - bitCount)) & 0x1f;
    out += BASE32_ALPHABET[index];
  }
  return out;
}

function randomBase32(byteCount: number, targetLength: number): string {
  const bytes = new Uint8Array(byteCount);
  crypto.getRandomValues(bytes);
  const encoded = encodeBase32(bytes);
  // The encoded string may be slightly longer than targetLength due to
  // the final partial group; slice to exact length.
  return encoded.slice(0, targetLength);
}

/** Generate an opaque artwork ID: 26 URL-safe chars, 128 bits of entropy. */
export function generateArtworkId(): string {
  return randomBase32(ID_RANDOM_BYTES, ARTWORK_ID_LENGTH);
}

/**
 * Generate a one-time management secret: 32 URL-safe chars, 160 bits.
 * The caller must return it to the creator exactly once and persist only the
 * salted hash produced by `hashManagementSecret`.
 */
export function generateManagementSecret(): string {
  return randomBase32(SECRET_RANDOM_BYTES, MANAGEMENT_SECRET_LENGTH);
}

/** URL-safe base64 (RFC 4648 §5, no padding). */
function toBase64Url(bytes: Uint8Array): string {
  let binary = '';
  for (const b of bytes) binary += String.fromCharCode(b);
  return btoa(binary).replace(/\+/g, '-').replace(/\//g, '_').replace(/=+$/, '');
}

function fromBase64Url(value: string): Uint8Array {
  const padded = value.replace(/-/g, '+').replace(/_/g, '/');
  const binary = atob(padded + '='.repeat((4 - (padded.length % 4)) % 4));
  const bytes = new Uint8Array(binary.length);
  for (let i = 0; i < binary.length; i++) bytes[i] = binary.charCodeAt(i);
  return bytes;
}

export function toHex(bytes: Uint8Array): string {
  return Array.from(bytes, (b) => b.toString(16).padStart(2, '0')).join('');
}

const SCRYPT_SALT_BYTES = 16;
const PBKDF2_ITERATIONS = 210_000; // OWASP 2024 recommendation for SHA-256
const HASH_BYTES = 32;

/**
 * Hash a management secret with a random 128-bit salt using PBKDF2-SHA256
 * (210k iterations — the strongest KDF available in the shared Web Crypto
 * baseline; scrypt/argon2 are not exposed there).
 *
 * Storage format: `pbkdf2$<iterations>$<salt_b64url>$<hash_b64url>`
 * — self-describing so parameters can be upgraded later without a migration.
 */
export async function hashManagementSecret(secret: string): Promise<string> {
  const salt = new Uint8Array(SCRYPT_SALT_BYTES);
  crypto.getRandomValues(salt);
  const keyMaterial = await crypto.subtle.importKey(
    'raw',
    new TextEncoder().encode(secret),
    'PBKDF2',
    false,
    ['deriveBits'],
  );
  const bits = await crypto.subtle.deriveBits(
    { name: 'PBKDF2', salt: salt as BufferSource, iterations: PBKDF2_ITERATIONS, hash: 'SHA-256' },
    keyMaterial,
    HASH_BYTES * 8,
  );
  return `pbkdf2$${PBKDF2_ITERATIONS}$${toBase64Url(salt)}$${toBase64Url(new Uint8Array(bits))}`;
}

/**
 * Verify a management secret against a stored hash in constant time over the
 * derived digest. Never throws on mismatch — returns false.
 */
export async function verifyManagementSecret(
  secret: string,
  storedHash: string,
): Promise<boolean> {
  const parts = storedHash.split('$');
  if (parts.length !== 4 || parts[0] !== 'pbkdf2') return false;
  const iterations = Number(parts[1]);
  if (!Number.isInteger(iterations) || iterations < 1 || iterations > 10_000_000) return false;

  try {
    const salt = fromBase64Url(parts[2]);
    const expected = fromBase64Url(parts[3]);
    const keyMaterial = await crypto.subtle.importKey(
      'raw',
      new TextEncoder().encode(secret),
      'PBKDF2',
      false,
      ['deriveBits'],
    );
    const bits = new Uint8Array(
      await crypto.subtle.deriveBits(
        { name: 'PBKDF2', salt: salt as BufferSource, iterations, hash: 'SHA-256' },
        keyMaterial,
        expected.byteLength * 8,
      ),
    );
    return timingSafeEqual(bits, expected);
  } catch {
    return false;
  }
}

/**
 * Constant-time byte comparison. Returns false immediately only when lengths
 * differ (length is not secret); otherwise the runtime is independent of
 * where the first differing byte occurs.
 */
export function timingSafeEqual(a: Uint8Array, b: Uint8Array): boolean {
  if (a.byteLength !== b.byteLength) return false;
  let diff = 0;
  for (let i = 0; i < a.byteLength; i++) {
    diff |= a[i]! ^ b[i]!;
  }
  return diff === 0;
}

/**
 * Parse + validate the owner-management credential of a request.
 * Returns the raw secret, or null when the header is absent/empty.
 * (Correctness is checked later against the stored hash.)
 */
export function extractManagementSecret(request: {
  headers: { get(name: string): string | null };
}): string | null {
  const value = request.headers.get('x-management-secret');
  if (!value) return null;
  const trimmed = value.trim();
  return trimmed.length > 0 ? trimmed : null;
}
