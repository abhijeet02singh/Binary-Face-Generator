/// <reference types="vitest/globals" />
import { describe, it, expect } from 'vitest';
import {
  validateImageFile,
  ImageValidationError,
  formatBytes,
  sanitizeFileName,
} from '../utils/imageUtils';
import { downloadCanvasAsPng } from '../utils/exportUtils';
import { applyTonalCurve } from '../utils/brightnessMapping';

/* ── shadow lift curve ─────────────────────────────────────────────── */

describe('applyTonalCurve', () => {
  it('returns input unchanged when shadowLift is 0', () => {
    expect(applyTonalCurve(100, 1, 0, 1)).toBe(100);
    expect(applyTonalCurve(0, 1, 0, 1)).toBe(0);
    expect(applyTonalCurve(255, 1, 0, 1)).toBe(255);
  });

  it('preserves pure black when lift is 0', () => {
    expect(applyTonalCurve(0, 1, 15, 1)).toBe(0);
  });

  it('lifts dark shadows significantly', () => {
    const lift = 15;
    const lowLift = applyTonalCurve(30, 1, lift, 1) - applyTonalCurve(30, 1, 0, 1);
    const highLift = applyTonalCurve(255, 1, lift, 1) - applyTonalCurve(255, 1, 0, 1);
    // Dark shadows get meaningful lift, pure white gets none
    expect(lowLift).toBeGreaterThan(2);
    expect(highLift).toBe(0); // pure highlights get no lift
  });

  it('never clips highlights above 255', () => {
    const lift = 100;
    expect(applyTonalCurve(255, 1, lift, 1)).toBe(255);
    expect(applyTonalCurve(200, 1, lift, 1)).toBeLessThanOrEqual(255);
  });

  it('increases monotonically with shadowLift', () => {
    const y = 30;
    const r0 = applyTonalCurve(y, 1, 0, 1);
    const r25 = applyTonalCurve(y, 1, 25, 1);
    const r50 = applyTonalCurve(y, 1, 50, 1);
    const r75 = applyTonalCurve(y, 1, 75, 1);
    const r100 = applyTonalCurve(y, 1, 100, 1);
    expect(r25).toBeGreaterThan(r0);
    expect(r50).toBeGreaterThan(r25);
    expect(r75).toBeGreaterThan(r50);
    expect(r100).toBeGreaterThan(r75);
  });
});

/* ── validation ────────────────────────────────────────────────────── */

describe('image validation', () => {
  const makeFile = (type: string, size: number, name = 'photo.dat'): File => {
    const blob = new Blob([new Uint8Array(size)], { type });
    Object.defineProperty(blob, 'name', { value: name });
    return blob as unknown as File;
  };

  it('accepts supported image types', () => {
    expect(() => validateImageFile(makeFile('image/jpeg', 1024, 'a.jpg'))).not.toThrow();
    expect(() => validateImageFile(makeFile('image/png', 1024, 'b.png'))).not.toThrow();
    expect(() => validateImageFile(makeFile('image/webp', 1024, 'c.webp'))).not.toThrow();
  });

  it('rejects unsupported types with a clear message', () => {
    try {
      validateImageFile(makeFile('application/pdf', 1024, 'doc.pdf'));
      expect.unreachable('should have thrown');
    } catch (err) {
      expect(err).toBeInstanceOf(ImageValidationError);
      expect((err as Error).message).toContain('JPG, PNG or WebP');
    }
  });

  it('rejects empty files', () => {
    expect(() => validateImageFile(makeFile('image/png', 0, 'empty.png'))).toThrow(/empty/i);
  });

  it('rejects files above the size limit', () => {
    const big = makeFile('image/jpeg', 21 * 1024 * 1024, 'huge.jpg');
    expect(() => validateImageFile(big)).toThrow(/20 MB/);
  });
});

/* ── helpers ───────────────────────────────────────────────────────── */

describe('formatBytes', () => {
  it('formats bytes into readable units', () => {
    expect(formatBytes(500)).toBe('500 B');
    expect(formatBytes(2048)).toBe('2 KB');
    expect(formatBytes(2 * 1024 * 1024)).toBe('2.0 MB');
  });
});

describe('sanitizeFileName', () => {
  it('strips extensions and unsafe characters', () => {
    expect(sanitizeFileName('My Portrait!.jpg')).toBe('My-Portrait');
    expect(sanitizeFileName('face/photo final.png')).toBe('face-photo-final');
  });

  it('falls back to "portrait" for empty names', () => {
    expect(sanitizeFileName('')).toBe('portrait');
  });
});

/* ── export ────────────────────────────────────────────────────────── */

describe('export utils', () => {
  it('builds a meaningful png file name with suffix', () => {
    const canvas = document.createElement('canvas');
    canvas.width = 10;
    canvas.height = 10;
    const result = downloadCanvasAsPng(canvas, 'annas-photo', '-binary');
    expect(result.fileName).toBe('annas-photo-binary.png');
    expect(result.width).toBe(10);
    expect(result.height).toBe(10);
  });
});
