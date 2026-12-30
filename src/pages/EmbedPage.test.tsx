/**
 * EmbedPage Component Tests
 */

import { describe, it, expect, vi, beforeEach } from 'vitest';
import { render, screen, waitFor } from '@testing-library/react';
import { EmbedPage } from './EmbedPage';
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
  title: 'Embed Artwork',
  description: null,
  mode: 'binary' as const,
  visibility: 'unlisted' as const,
  mimeType: 'image/png' as const,
  width: 600,
  height: 600,
  settingsVersion: 1,
  settings: {},
  createdAt: '2026-01-15T10:30:00Z',
  updatedAt: '2026-01-15T10:30:00Z',
  artworkUrl: '/artwork/abcdefg7hijklmnopqrstuv2',
  embedUrl: '/embed/abcdefg7hijklmnopqrstuv2',
  imageUrl: '/functions/v1/artwork-media/abcdefg7hijklmnopqrstuv2',
};

beforeEach(() => {
  vi.clearAllMocks();
});

describe('EmbedPage rendering', () => {
  it('renders only the artwork image without studio navigation', async () => {
    vi.mocked(getArtwork).mockResolvedValue(mockArtwork);
    render(<EmbedPage id={mockArtwork.id} />);

    await waitFor(() => {
      const img = screen.getByAltText('Embed Artwork') as HTMLImageElement;
      expect(img.getAttribute('src')).toContain('/functions/v1/artwork-media/abcdefg7hijklmnopqrstuv2');
      expect(img.style.maxWidth).toBe('100%');
      expect(img.style.maxHeight).toBe('90vh');
    });

    expect(screen.queryByText('BinaryFace Studio')).toBeNull();
    expect(screen.queryByText('Download PNG')).toBeNull();
  });

  it('shows unavailable message on 410/404', async () => {
    const err = Object.assign(new Error('Gone'), { status: 410 });
    vi.mocked(getArtwork).mockRejectedValue(err);
    render(<EmbedPage id={mockArtwork.id} />);

    await waitFor(() => {
      expect(screen.getByText('Artwork not available')).toBeTruthy();
    });
    expect(screen.getByText('Artwork not found or has been revoked.')).toBeTruthy();
  });
});
