/**
 * QR code encoding (model 2, error-correction level L/M) with a zero
 * dependency implementation, plus a tiny SVG renderer.
 *
 * Scope: byte mode, versions 1-10, mask selection by penalty score.
 * Enough for URL payloads (artwork pages contain no secrets by design).
 * The encoder is verified by a decoder round-trip test in
 * `src/test/qrCode.test.ts` (QR-decode implemented in the test file).
 */

// ── Galois field arithmetic for Reed-Solomon ────────────────────────────────

const GF_EXP = new Uint8Array(512);
const GF_LOG = new Uint8Array(256);
(function initTables() {
  let x = 1;
  for (let i = 0; i < 255; i++) {
    GF_EXP[i] = x;
    GF_LOG[x] = i;
    x <<= 1;
    if (x & 0x100) x ^= 0x11d;
  }
  for (let i = 255; i < 512; i++) GF_EXP[i] = GF_EXP[i - 255];
})();

function gfMul(a: number, b: number): number {
  if (a === 0 || b === 0) return 0;
  return GF_EXP[GF_LOG[a] + GF_LOG[b]];
}

function gfPow(a: number, n: number): number {
  let r = 1;
  for (let i = 0; i < n; i++) r = gfMul(r, a);
  return r;
}

/** Generator polynomial coefficients for n error-correction codewords. */
function rsGeneratorPoly(n: number): number[] {
  let poly = [1];
  for (let i = 0; i < n; i++) {
    const next = new Array<number>(poly.length + 1).fill(0);
    for (let j = 0; j < poly.length; j++) {
      next[j] ^= gfMul(poly[j], gfPow(2, i));
      next[j + 1] ^= poly[j];
    }
    poly = next;
  }
  return poly;
}

/** Reed-Solomon encode: returns n ecc codewords for the given data. */
function rsEncode(data: number[], eccCount: number): number[] {
  const gen = rsGeneratorPoly(eccCount);
  const buf = data.concat(new Array(eccCount).fill(0));
  for (let i = 0; i < data.length; i++) {
    const factor = buf[i];
    if (factor === 0) continue;
    for (let j = 0; j < gen.length; j++) {
      buf[i + j] ^= gfMul(gen[j], factor);
    }
  }
  return buf.slice(data.length);
}

// ── Version metadata ─────────────────────────────────────────────────────────

interface VersionInfo {
  version: number;
  /** Total codewords (data + ecc). */
  totalCodewords: number;
  /** ECC codewords per block. */
  eccPerBlock: number;
  /** Block groups: [count, dataCodewordsPerBlock]. */
  blocks: Array<[number, number]>;
}

/** Byte-mode capacities at ECC level L (from the QR spec tables). */
const L_CAPACITY_BYTES = [
  17, 32, 53, 78, 106, 134, 154, 192, 216, 242, // versions 1-10
];

const VERSION_TABLE: Record<number, VersionInfo> = {
  // version: [totalCodewords, eccPerBlock, [[group1Count, dataPerBlock], [group2Count, dataPerBlock]]]
  1: { version: 1, totalCodewords: 26, eccPerBlock: 7, blocks: [[1, 19]] },
  2: { version: 2, totalCodewords: 44, eccPerBlock: 10, blocks: [[1, 34]] },
  3: { version: 3, totalCodewords: 70, eccPerBlock: 15, blocks: [[1, 55]] },
  4: { version: 4, totalCodewords: 100, eccPerBlock: 20, blocks: [[1, 80]] },
  5: { version: 5, totalCodewords: 134, eccPerBlock: 26, blocks: [[1, 108]] },
  6: { version: 6, totalCodewords: 172, eccPerBlock: 18, blocks: [[2, 68]] },
  7: { version: 7, totalCodewords: 196, eccPerBlock: 20, blocks: [[2, 78]] },
  8: { version: 8, totalCodewords: 242, eccPerBlock: 24, blocks: [[2, 97]] },
  9: { version: 9, totalCodewords: 292, eccPerBlock: 30, blocks: [[2, 116]] },
  10: { version: 10, totalCodewords: 346, eccPerBlock: 18, blocks: [[2, 68], [2, 69]] },
};

/** Choose the smallest version whose byte-mode level-L capacity fits `n`. */
function pickVersion(n: number): VersionInfo | null {
  for (let v = 1; v <= L_CAPACITY_BYTES.length; v++) {
    if (n <= L_CAPACITY_BYTES[v - 1]) return VERSION_TABLE[v];
  }
  return null;
}

// ── Bit stream construction ──────────────────────────────────────────────────

class BitBuffer {
  bits: number[] = [];

  push(value: number, length: number): void {
    for (let i = length - 1; i >= 0; i--) {
      this.bits.push((value >>> i) & 1);
    }
  }
}

// Alignment pattern center coordinates per version.
const ALIGNMENT_COORDS: Record<number, number[]> = {
  1: [],
  2: [6, 18],
  3: [6, 22],
  4: [6, 26],
  5: [6, 30],
  6: [6, 34],
  7: [6, 22, 38],
  8: [6, 24, 42],
  9: [6, 26, 46],
  10: [6, 28, 50],
};

/** Format-info BCH payload for (eccLevelBits, maskId); precomputed for L(01)/M(00). */
function formatBits(ecc: 'L' | 'M', mask: number): number {
  const eccBits = ecc === 'L' ? 0b01 : 0b00;
  const data = (eccBits << 3) | mask;
  // BCH(15,5) with generator 0x537 and final XOR mask 0x5412.
  let rem = data << 10;
  const g = 0x537;
  for (let i = 14; i >= 10; i--) {
    if ((rem >>> i) & 1) rem ^= g << (i - 10);
  }
  return ((data << 10) | rem) ^ 0x5412;
}

/** Version-info BCH payload (only needed for versions >= 7). */
function versionBits(version: number): number {
  let rem = version << 12;
  const g = 0x1f25;
  for (let i = 17; i >= 12; i--) {
    if ((rem >>> i) & 1) rem ^= g << (i - 12);
  }
  return (version << 12) | rem;
}

interface PlacedModules {
  size: number;
  modules: Array<Array<boolean | null>>; // null = unset (data region)
  reserved: Array<Array<boolean>>; // true = function pattern / format area
}

function buildMatrix(version: number, eccLevel: 'L' | 'M', dataCodewords: number[]): PlacedModules {
  const size = 17 + 4 * version;
  const modules: Array<Array<boolean | null>> = [];
  const reserved: Array<Array<boolean>> = [];
  for (let r = 0; r < size; r++) {
    modules.push(new Array<boolean | null>(size).fill(null));
    reserved.push(new Array<boolean>(size).fill(false));
  }

  const setFinder = (row: number, col: number) => {
    for (let dr = -1; dr <= 7; dr++) {
      for (let dc = -1; dc <= 7; dc++) {
        const r = row + dr;
        const c = col + dc;
        if (r < 0 || r >= size || c < 0 || c >= size) continue;
        const inRing =
          (dr >= 0 && dr <= 6 && (dc === 0 || dc === 6)) ||
          (dc >= 0 && dc <= 6 && (dr === 0 || dr === 6));
        const inCore = dr >= 2 && dr <= 4 && dc >= 2 && dc <= 4;
        modules[r][c] = inRing || inCore;
        reserved[r][c] = true;
      }
    }
  };
  setFinder(0, 0);
  setFinder(0, size - 7);
  setFinder(size - 7, 0);

  // Timing patterns (row 6 and column 6).
  for (let i = 8; i < size - 8; i++) {
    const dark = i % 2 === 0;
    modules[6][i] = dark;
    reserved[6][i] = true;
    modules[i][6] = dark;
    reserved[i][6] = true;
  }

  // Alignment patterns (skip those overlapping finder patterns).
  const coords = ALIGNMENT_COORDS[version] ?? [];
  for (const r of coords) {
    for (const c of coords) {
      if (reserved[r][c]) continue;
      for (let dr = -2; dr <= 2; dr++) {
        for (let dc = -2; dc <= 2; dc++) {
          const dist = Math.max(Math.abs(dr), Math.abs(dc));
          modules[r + dr][c + dc] = dist !== 1;
          reserved[r + dr][c + dc] = true;
        }
      }
    }
  }

  // Dark module + reserved format areas.
  modules[size - 8][8] = true;
  reserved[size - 8][8] = true;
  for (let i = 0; i <= 8; i++) {
    if (!reserved[8][i]) reserved[8][i] = true;
    if (!reserved[i][8]) reserved[i][8] = true;
  }
  for (let i = 0; i < 8; i++) {
    reserved[8][size - 1 - i] = true;
    reserved[size - 1 - i][8] = true;
  }

  // Version info blocks (versions >= 7).
  if (version >= 7) {
    const bits = versionBits(version);
    for (let i = 0; i < 18; i++) {
      const bit = ((bits >>> i) & 1) === 1;
      const a = Math.floor(i / 3);
      const b = (i % 3) + size - 11;
      modules[b][a] = bit;
      reserved[b][a] = true;
      modules[a][b] = bit;
      reserved[a][b] = true;
    }
  }

  // ── Interleaved data placement ────────────────────────────────────────────
  const info = VERSION_TABLE[version];
  const eccCodewords: number[][] = [];
  const dataBlocks: number[][] = [];
  let offset = 0;
  for (const [count, dataPerBlock] of info.blocks) {
    for (let b = 0; b < count; b++) {
      const block = dataCodewords.slice(offset, offset + dataPerBlock);
      offset += dataPerBlock;
      dataBlocks.push(block);
      eccCodewords.push(rsEncode(block, info.eccPerBlock));
    }
  }
  const maxData = Math.max(...info.blocks.map(([, n]) => n));
  const interleaved: number[] = [];
  for (let i = 0; i < maxData; i++) {
    for (const block of dataBlocks) {
      if (i < block.length) interleaved.push(block[i]);
    }
  }
  for (let i = 0; i < info.eccPerBlock; i++) {
    for (const ecc of eccCodewords) interleaved.push(ecc[i]);
  }

  // Convert codewords to a bit stream.
  const bitStream: boolean[] = [];
  for (const byte of interleaved) {
    for (let i = 7; i >= 0; i--) bitStream.push(((byte >>> i) & 1) === 1);
  }

  // Place bits in the standard two-module-wide column zigzag.
  let bitIndex = 0;
  const totalBits = bitStream.length;
  let upward = true;
  for (let col = size - 1; col > 0; col -= 2) {
    if (col === 6) col--; // skip timing column
    for (let step = 0; step < size; step++) {
      const row = upward ? size - 1 - step : step;
      for (const c of [col, col - 1]) {
        if (reserved[row][c]) continue;
        if (bitIndex < totalBits) {
          modules[row][c] = bitStream[bitIndex++];
        } else {
          modules[row][c] = false;
        }
      }
    }
    upward = !upward;
  }
  if (bitIndex < totalBits) {
    throw new Error(`QR data overflow: placed ${bitIndex}/${totalBits}`);
  }

  // Apply masks and score.
  // Data modules only; function patterns stay unmasked.
  let best: { mask: number; modules: Array<Array<boolean | null>> } | null = null;
  let bestPenalty = Infinity;
  for (let mask = 0; mask < 8; mask++) {
    const masked = maskModules(modules, reserved, mask);
    applyFormat(masked, size, eccLevel, mask);
    const penalty = penaltyScore(masked);
    if (penalty < bestPenalty) {
      bestPenalty = penalty;
      best = { mask, modules: masked };
    }
  }
  return { size, modules: best!.modules, reserved };
}

function maskModules(
  modules: Array<Array<boolean | null>>,
  reserved: Array<Array<boolean>>,
  mask: number,
): Array<Array<boolean | null>> {
  const size = modules.length;
  const out = modules.map((row) => row.slice());
  for (let r = 0; r < size; r++) {
    for (let c = 0; c < size; c++) {
      if (out[r][c] === null || reserved[r][c]) continue;
      let invert: boolean;
      switch (mask) {
        case 0: invert = (r + c) % 2 === 0; break;
        case 1: invert = r % 2 === 0; break;
        case 2: invert = c % 3 === 0; break;
        case 3: invert = (r + c) % 3 === 0; break;
        case 4: invert = (Math.floor(r / 2) + Math.floor(c / 3)) % 2 === 0; break;
        case 5: invert = ((r * c) % 2) + ((r * c) % 3) === 0; break;
        case 6: invert = (((r * c) % 2) + ((r * c) % 3)) % 2 === 0; break;
        default: invert = (((r + c) % 2) + ((r * c) % 3)) % 2 === 0; break;
      }
      if (invert) out[r][c] = !(out[r][c] as boolean);
    }
  }
  return out;
}

function applyFormat(
  modules: Array<Array<boolean | null>>,
  size: number,
  ecc: 'L' | 'M',
  mask: number,
): void {
  const bits = formatBits(ecc, mask);
  // Standard order (spec section 8.9): format bit 14 lands at (8,0)...
  const place = (list: Array<[number, number]>) => {
    for (let i = 14; i >= 0; i--) {
      const [r, c] = list[14 - i];
      modules[r][c] = ((bits >>> i) & 1) === 1;
    }
  };
  const first: Array<[number, number]> = [
    [8, 0], [8, 1], [8, 2], [8, 3], [8, 4], [8, 5], [8, 7],
    [8, 8], [7, 8], [5, 8], [4, 8], [3, 8], [2, 8], [1, 8], [0, 8],
  ];
  const second: Array<[number, number]> = [];
  for (let i = 0; i <= 6; i++) second.push([size - 1 - i, 8]);
  for (let i = 0; i <= 7; i++) second.push([8, size - 8 + i]);
  place(first);
  place(second);
}

/** Penalty score per spec section 8.8.2 (rules 1-4). */
function penaltyScore(m: Array<Array<boolean | null>>): number {
  const size = m.length;
  const get = (r: number, c: number) => (m[r][c] as boolean) ? 1 : 0;
  let score = 0;

  // Rule 1: runs of 5+ same color.
  for (let r = 0; r < size; r++) {
    let run = 1;
    for (let c = 1; c < size; c++) {
      if (get(r, c) === get(r, c - 1)) {
        run++;
        if (run === 5) score += 3;
        else if (run > 5) score += 1;
      } else run = 1;
    }
  }
  for (let c = 0; c < size; c++) {
    let run = 1;
    for (let r = 1; r < size; r++) {
      if (get(r, c) === get(r - 1, c)) {
        run++;
        if (run === 5) score += 3;
        else if (run > 5) score += 1;
      } else run = 1;
    }
  }

  // Rule 2: 2x2 blocks of same color.
  for (let r = 0; r < size - 1; r++) {
    for (let c = 0; c < size - 1; c++) {
      const v = get(r, c);
      if (v === get(r, c + 1) && v === get(r + 1, c) && v === get(r + 1, c + 1)) {
        score += 3;
      }
    }
  }

  // Rule 3: finder-like patterns (1011101 with 4 light modules on a side).
  const pattern1 = [true, false, true, true, true, false, true];
  const matches = (getFixed: (i: number) => boolean, len: number) => {
    let count = 0;
    for (let start = 0; start + 7 <= len; start++) {
      let ok = true;
      for (let k = 0; k < 7; k++) {
        if (getFixed(start + k) !== pattern1[k]) { ok = false; break; }
      }
      if (!ok) continue;
      const lightBefore = start >= 4 && !getFixed(start - 1) && !getFixed(start - 2) && !getFixed(start - 3) && !getFixed(start - 4);
      const lightAfter = start + 10 < len && !getFixed(start + 7) && !getFixed(start + 8) && !getFixed(start + 9) && !getFixed(start + 10);
      if (lightBefore || lightAfter) count++;
    }
    return count;
  };
  for (let r = 0; r < size; r++) score += 40 * matches(
      (i) => get(r, i) === 1,
      size,
    );
  for (let c = 0; c < size; c++) score += 40 * matches(
      (i) => get(i, c) === 1,
      size,
    );

  // Rule 4: dark module proportion.
  let dark = 0;
  for (let r = 0; r < size; r++) for (let c = 0; c < size; c++) dark += get(r, c);
  const pct = (dark * 100) / (size * size);
  score += 10 * Math.floor(Math.abs(pct - 50) / 5);

  return score;
}

// ── Public API ───────────────────────────────────────────────────────────────

export interface QrMatrix {
  size: number;
  /** true = dark module, false = light module. */
  get: (row: number, col: number) => boolean;
}

/**
 * Encode a UTF-8 string into a QR code matrix (model 2, ECC level L by
 * default; falls back to nothing on overflow — callers must keep payloads
 * short, e.g. URLs).
 */
export function encodeQr(text: string, ecc: 'L' | 'M' = 'L'): QrMatrix {
  const bytes = new TextEncoder().encode(text);
  if (bytes.length > 2956) {
    throw new Error('QR payload too long for supported versions.');
  }
  const info = pickVersion(bytes.length);
  if (!info) throw new Error('QR payload too long for supported versions.');

  const buf = new BitBuffer();
  buf.push(0b0100, 4); // byte mode
  buf.push(bytes.length, info.version <= 9 ? 8 : 16);
  for (const b of bytes) buf.push(b, 8);

  const capacityBits = info.blocks.reduce((sum, [count, per]) => sum + count * per, 0) * 8;
  // Terminator + pad to byte boundary + alternating pad bytes.
  const terminator = Math.min(4, capacityBits - buf.bits.length);
  buf.push(0, terminator);
  while (buf.bits.length % 8 !== 0) buf.bits.push(0);
  const padBytes = [0xec, 0x11];
  let padIdx = 0;
  while (buf.bits.length < capacityBits) {
    buf.push(padBytes[padIdx++ % 2], 8);
  }

  // Group bits into codewords.
  const dataCodewords: number[] = [];
  for (let i = 0; i < buf.bits.length; i += 8) {
    let byte = 0;
    for (let j = 0; j < 8; j++) byte = (byte << 1) | buf.bits[i + j];
    dataCodewords.push(byte);
  }

  const placed = buildMatrix(info.version, ecc, dataCodewords);
  return {
    size: placed.size,
    get: (row: number, col: number) => {
      const v = placed.modules[row][col];
      return v === true;
    },
  };
}

/** Render a QR matrix as a standalone SVG string (crisp squares, quiet zone). */
export function qrToSvg(matrix: QrMatrix, scale = 4, quiet = 4): string {
  const dim = (matrix.size + quiet * 2) * scale;
  const parts: string[] = [];
  parts.push(
    `<svg xmlns="http://www.w3.org/2000/svg" width="${dim}" height="${dim}" viewBox="0 0 ${dim} ${dim}" role="img" aria-label="QR code">`,
  );
  parts.push(`<rect width="${dim}" height="${dim}" fill="#ffffff"/>`);
  parts.push(`<g fill="#000000">`);
  for (let r = 0; r < matrix.size; r++) {
    for (let c = 0; c < matrix.size; c++) {
      if (matrix.get(r, c)) {
        parts.push(
          `<rect x="${(c + quiet) * scale}" y="${(r + quiet) * scale}" width="${scale}" height="${scale}"/>`,
        );
      }
    }
  }
  parts.push(`</g></svg>`);
  return parts.join('');
}
