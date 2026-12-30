/**
 * Artwork Detail Page — /artwork/:id
 *
 * Read-only presentation of a shared artwork.
 * Fetches metadata and image via the existing API contract.
 * No management secret exposure, no original photo, no editing.
 */

import React, { useEffect, useState } from 'react';
import { Loader2, AlertTriangle, ExternalLink, Download, Image as ImageIcon } from 'lucide-react';
import { getArtwork, resolveAppUrl, resolveMediaUrl } from '../services/artworkApi';
import type { ArtworkPublicMetadata } from '../features/sharing/types/sharing';

interface ArtworkPageProps {
  id: string;
}

export const ArtworkPage: React.FC<ArtworkPageProps> = ({ id }) => {
  const [artwork, setArtwork] = useState<ArtworkPublicMetadata | null>(null);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState<string | null>(null);
  const [imageLoaded, setImageLoaded] = useState(false);
  const [imageError, setImageError] = useState(false);

  useEffect(() => {
    const fetchArtwork = async () => {
      try {
        setLoading(true);
        const data = await getArtwork(id);
        setArtwork(data);
        setError(null);
      } catch (err) {
        if (err instanceof Error) {
          // Check for 404/410 responses from API
          if ('status' in err && ((err as { status?: number }).status === 404 || (err as { status?: number }).status === 410)) {
            setError('Artwork not found or has been revoked.');
          } else {
            setError('Failed to load artwork. Please try again.');
          }
        } else {
          setError('Failed to load artwork. Please try again.');
        }
        setArtwork(null);
      } finally {
        setLoading(false);
      }
    };

    if (id) {
      fetchArtwork();
    }
  }, [id]);

  const getImageUrl = (item: ArtworkPublicMetadata): string =>
    resolveMediaUrl(item.imageUrl || `/functions/v1/artwork-media/${item.id}`);

  const getArtworkUrl = (item: ArtworkPublicMetadata): string =>
    resolveAppUrl(item.artworkUrl || `/artwork/${item.id}`);

  const formatDate = (isoString: string): string => {
    const date = new Date(isoString);
    return date.toLocaleDateString('en-US', {
      year: 'numeric',
      month: 'long',
      day: 'numeric',
    });
  };

  if (loading) {
    return (
      <div className="flex min-h-screen flex-col items-center justify-center bg-[#0a0b0e] text-zinc-200 px-4">
        <div className="flex flex-col items-center gap-4 max-w-md w-full text-center">
          <Loader2 className="h-8 w-8 animate-spin text-[#00ff66]" />
          <p className="text-zinc-400">Loading artwork…</p>
        </div>
      </div>
    );
  }

  if (error || !artwork) {
    return (
      <div className="flex min-h-screen flex-col items-center justify-center bg-[#0a0b0e] text-zinc-200 px-4">
        <div className="flex flex-col items-center gap-4 max-w-md w-full text-center">
          <AlertTriangle className="h-10 w-10 text-red-400" />
          <h1 className="text-xl font-semibold text-zinc-100">Artwork Not Found</h1>
          <p className="text-zinc-400 leading-relaxed">
            {error || 'This artwork does not exist or has been revoked.'}
          </p>
          <p className="text-[12px] text-zinc-600">
            The link may be expired, the artwork may have been deleted, or it may be private.
          </p>
        </div>
      </div>
    );
  }

  const imageUrl = getImageUrl(artwork);
  const pageUrl = getArtworkUrl(artwork);

  return (
    <div className="min-h-screen bg-[#0a0b0e] text-zinc-200">
      {/* Header with back link */}
      <header className="border-b border-[#1e2230] bg-[#101218]/80 backdrop-blur-sm sticky top-0 z-40">
        <div className="max-w-4xl mx-auto px-4 py-3 flex items-center justify-between">
          <a
            href="/"
            className="flex items-center gap-2 text-zinc-400 hover:text-[#00ff66] transition-colors"
            aria-label="Back to BinaryFace Studio"
          >
            <ImageIcon className="h-5 w-5" />
            <span className="text-sm font-medium">BinaryFace Studio</span>
          </a>
          <div className="flex items-center gap-2">
            <a
              href={pageUrl}
              target="_blank"
              rel="noopener noreferrer"
              className="flex items-center gap-1.5 rounded-lg border border-[#2a2f40] bg-[#161922] px-3 py-1.5 text-[12px] font-medium text-zinc-300 transition-colors hover:border-[#00ff66]/50 hover:bg-[#1a1e29]"
              aria-label="Open artwork page in new tab"
            >
              <ExternalLink className="h-3.5 w-3.5" /> View Page
            </a>
          </div>
        </div>
      </header>

      <main className="max-w-4xl mx-auto px-4 py-8">
        {/* Artwork Image */}
        <section className="mb-8">
          <div className="relative rounded-xl border border-[#1e2230] bg-[#101218] overflow-hidden">
            {imageError ? (
              <div className="flex h-96 items-center justify-center bg-[#0c0e13]">
                <div className="flex flex-col items-center gap-2 text-zinc-500">
                  <AlertTriangle className="h-8 w-8" />
                  <p>Failed to load artwork image</p>
                </div>
              </div>
            ) : (
              <>
                {!imageLoaded && (
                  <div className="absolute inset-0 flex items-center justify-center bg-[#0c0e13] z-10">
                    <Loader2 className="h-8 w-8 animate-spin text-[#00ff66]" />
                  </div>
                )}
                <img
                  src={imageUrl}
                  alt={artwork.title}
                  className={`w-full h-auto transition-opacity duration-300 ${imageLoaded ? 'opacity-100' : 'opacity-0'}`}
                  onLoad={() => setImageLoaded(true)}
                  onError={() => {
                    setImageError(true);
                    setImageLoaded(true);
                  }}
                  width={artwork.width}
                  height={artwork.height}
                />
              </>
            )}
          </div>
        </section>

        {/* Artwork Metadata */}
        <section className="grid gap-6 md:grid-cols-3">
          <div className="md:col-span-2 space-y-6">
            <div>
              <h1 className="text-2xl font-bold text-zinc-100 mb-2">{artwork.title}</h1>
              {artwork.description && (
                <p className="text-zinc-400 leading-relaxed">{artwork.description}</p>
              )}
            </div>

            <dl className="grid grid-cols-2 gap-4 text-sm border-t border-[#1e2230] pt-4">
              <div>
                <dt className="text-zinc-500">Mode</dt>
                <dd className="font-mono text-zinc-300 capitalize">{artwork.mode.replace('-', ' ')}</dd>
              </div>
              <div>
                <dt className="text-zinc-500">Visibility</dt>
                <dd className="font-mono text-zinc-300 capitalize">{artwork.visibility}</dd>
              </div>
              <div>
                <dt className="text-zinc-500">Dimensions</dt>
                <dd className="font-mono text-zinc-300">{artwork.width} × {artwork.height} px</dd>
              </div>
              <div>
                <dt className="text-zinc-500">Created</dt>
                <dd className="font-mono text-zinc-300">{formatDate(artwork.createdAt)}</dd>
              </div>
              <div className="md:col-span-2">
                <dt className="text-zinc-500">Settings Version</dt>
                <dd className="font-mono text-zinc-300">{artwork.settingsVersion}</dd>
              </div>
            </dl>
          </div>

          {/* Sidebar Actions */}
          <aside className="space-y-3">
            <a
              href={imageUrl}
              download={`${artwork.title}.png`}
              className="flex items-center justify-center gap-2 w-full rounded-lg bg-[#00ff66] px-4 py-2.5 text-sm font-bold text-black shadow-[0_0_20px_rgba(0,255,102,0.18)] transition-colors hover:bg-[#00e65c]"
            >
              <Download className="h-4 w-4" /> Download PNG
            </a>

            <button
              onClick={async () => {
                try {
                  await navigator.clipboard.writeText(pageUrl);
                } catch {
                  // Silently fail — user can manually copy
                }
              }}
              className="flex items-center justify-center gap-2 w-full rounded-lg border border-[#2a2f40] bg-[#161922] px-4 py-2.5 text-sm font-medium text-zinc-200 transition-colors hover:border-[#00ff66]/50 hover:bg-[#1a1e29]"
            >
              <ExternalLink className="h-4 w-4" /> Copy Page Link
            </button>

            <a
              href="/"
              className="flex items-center justify-center gap-2 w-full rounded-lg border border-[#2a2f40] bg-[#101218] px-4 py-2.5 text-sm font-medium text-zinc-300 transition-colors hover:border-[#00ff66]/50 hover:text-[#00ff66]"
            >
              <ImageIcon className="h-4 w-4" /> Create Your Own
            </a>

            <details className="border border-[#1e2230] rounded-lg p-3 bg-[#101218]">
              <summary className="cursor-pointer font-mono text-[11px] text-zinc-500 select-none">
                View Settings JSON
              </summary>
              <pre className="mt-3 overflow-x-auto rounded-md bg-[#0c0e13] p-3 text-[10px] text-zinc-400">
                {JSON.stringify(artwork.settings, null, 2)}
              </pre>
            </details>
          </aside>
        </section>
      </main>

      <footer className="border-t border-[#1e2230] bg-[#101218] py-4">
        <div className="max-w-4xl mx-auto px-4 text-center text-[11px] text-zinc-600">
          Shared via BinaryFace Studio
        </div>
      </footer>
    </div>
  );
};