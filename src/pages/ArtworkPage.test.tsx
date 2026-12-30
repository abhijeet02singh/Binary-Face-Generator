/**
 * ArtworkPage Component Tests
 */

import { describe, it, expect, vi, beforeEach } from 'vitest';
import { render, screen, waitFor } from '@testing-library/react';
import { ArtworkPage } from './ArtworkPage';
import { getArtwork } from '../services/artworkApi';

vi.mock('../services/artworkApi', async (importOriginal) => {
  const actual = await importOriginal<typeof import('../services/artworkApi')>();
  return {
    ...actual,
    getArtwork: vi.fn(),
  };
});

const mockArtwork = {
  id: 'abcdefg7hijklmnopqrstuv2',
  title: 'Test Artwork',
  description: 'A test description',
  mode: 'binary' as const,
  visibility: 'unlisted' as const,
  mimeType: 'image/png' as const,
  width: 800,
  height: 600,
  settingsVersion: 1,
  settings: { density: 'high' },
  createdAt: '2026-01-15T10:30:00Z',
  updatedAt: '2026-01-15T10:30:00Z',
  artworkUrl: '/artwork/abcdefg7hijklmnopqrstuv2',
  embedUrl: '/embed/abcdefg7hijklmnopqrstuv2',
  imageUrl: '/functions/v1/artwork-media/abcdefg7hijklmnopqrstuv2',
};

beforeEach(() => {
  vi.clearAllMocks();
});

describe('ArtworkPage rendering', () => {
  it('shows loading state initially', () => {
    vi.mocked(getArtwork).mockImplementation(() => new Promise(() => {}));
    render(<ArtworkPage id={mockArtwork.id} />);
    expect(screen.getByText('Loading artwork…')).toBeTruthy();
  });

  it('renders metadata, image, download link, and Create Your Own CTA', async () => {
    vi.mocked(getArtwork).mockResolvedValue(mockArtwork);
    render(<ArtworkPage id={mockArtwork.id} />);

    await waitFor(() => {
      expect(screen.getByText('Test Artwork')).toBeTruthy();
    });

    expect(screen.getByText('A test description')).toBeTruthy();
    expect(screen.getByText('800 × 600 px')).toBeTruthy();

    const img = screen.getByAltText('Test Artwork') as HTMLImageElement;
    expect(img.getAttribute('src')).toContain('/functions/v1/artwork-media/abcdefg7hijklmnopqrstuv2');

    const downloadLink = screen.getByText('Download PNG').closest('a');
    expect(downloadLink?.getAttribute('download')).toBe('Test Artwork.png');

    const ctaLink = screen.getByText('Create Your Own').closest('a');
    expect(ctaLink?.getAttribute('href')).toBe('/');
  });

  it('shows Artwork Not Found for 404/410 responses', async () => {
    const err = Object.assign(new Error('Gone'), { status: 410 });
    vi.mocked(getArtwork).mockRejectedValue(err);
    render(<ArtworkPage id={mockArtwork.id} />);

    await waitFor(() => {
      expect(screen.getByText('Artwork Not Found')).toBeTruthy();
    });
    expect(screen.getByText('Artwork not found or has been revoked.')).toBeTruthy();
  });
});

describe('ID Validation Regex', () => {
  const ID_REGEX = /^[a-z2-7]{8,32}$/;

  it('accepts valid base32 URL-safe IDs including 7', () => {
    expect(ID_REGEX.test('abcdefghijklmnopqrstuvwx')).toBe(true);
    expect(ID_REGEX.test('abc23457')).toBe(true); // 8 chars, a-z and 2-7
    expect(ID_REGEX.test('a')).toBe(false); // too short
    expect(ID_REGEX.test('abcdeabcdeabcdeabcde')).toBe(true);
  });

  it('rejects invalid characters', () => {
    expect(ID_REGEX.test('INVALID89')).toBe(false);
    expect(ID_REGEX.test('abc-12345')).toBe(false);
    expect(ID_REGEX.test('abc12345')).toBe(false); // '1' is not in base32 alphabet
  });
});
