/**
 * App Routing Tests
 */

import { describe, it, expect, vi, beforeEach } from 'vitest';
import { render, screen, waitFor } from '@testing-library/react';
import App, { parseRoute } from './App';
import { getArtwork } from './services/artworkApi';

vi.mock('./services/artworkApi', async (importOriginal) => {
  const actual = await importOriginal<typeof import('./services/artworkApi')>();
  return {
    ...actual,
    getArtwork: vi.fn(),
  };
});

const mockArtwork = {
  id: 'abcdefg7hijklmnopqrstuv2',
  title: 'Routed Artwork',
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
  window.history.replaceState({}, '', '/');
});

describe('parseRoute', () => {
  it('defaults to binary studio for /', () => {
    expect(parseRoute('/', '')).toEqual({ type: 'studio', module: 'binary', resetKey: 0 });
  });

  it('routes /color-ascii to Color ASCII studio', () => {
    expect(parseRoute('/color-ascii', '')).toEqual({ type: 'studio', module: 'color-ascii', resetKey: 0 });
  });

  it('routes /artwork/:id to ArtworkPage', () => {
    expect(parseRoute('/artwork/abcdefg7hijklmnopqrstuv2', '')).toEqual({
      type: 'artwork',
      id: 'abcdefg7hijklmnopqrstuv2',
    });
  });

  it('routes /embed/:id to EmbedPage', () => {
    expect(parseRoute('/embed/abcdefg7hijklmnopqrstuv2', '')).toEqual({
      type: 'embed',
      id: 'abcdefg7hijklmnopqrstuv2',
    });
  });

  it('supports legacy hash fallback for #/artwork/:id', () => {
    expect(parseRoute('/', '#/artwork/abcdefg7hijklmnopqrstuv2')).toEqual({
      type: 'artwork',
      id: 'abcdefg7hijklmnopqrstuv2',
    });
  });
});

describe('App route rendering', () => {
  it('renders Binary Studio at /', () => {
    window.history.replaceState({}, '', '/');
    render(<App />);
    expect(screen.getAllByText('Binary Portrait').length).toBeGreaterThan(0);
    expect(screen.getAllByText('Color ASCII').length).toBeGreaterThan(0);
  });

  it('renders ArtworkPage at /artwork/:id', async () => {
    vi.mocked(getArtwork).mockResolvedValue(mockArtwork);
    window.history.replaceState({}, '', `/artwork/${mockArtwork.id}`);
    render(<App />);

    await waitFor(() => {
      expect(screen.getByText('Routed Artwork')).toBeTruthy();
    });
  });

  it('renders EmbedPage at /embed/:id without studio header', async () => {
    vi.mocked(getArtwork).mockResolvedValue(mockArtwork);
    window.history.replaceState({}, '', `/embed/${mockArtwork.id}`);
    render(<App />);

    await waitFor(() => {
      expect(screen.getByAltText('Routed Artwork')).toBeTruthy();
    });
    expect(screen.queryByText('Binary Portrait')).toBeNull();
  });
});
