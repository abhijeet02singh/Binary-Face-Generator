/**
 * Embed Page — /embed/:id
 *
 * Minimal read-only embed view for iframes.
 * No header, no navigation, no metadata — just the artwork image.
 * Designed for seamless embedding in external sites.
 */

import React, { useEffect, useState } from 'react';
import { getArtwork, resolveMediaUrl } from '../services/artworkApi';
import type { ArtworkPublicMetadata } from '../features/sharing/types/sharing';

interface EmbedPageProps {
  id: string;
}

export const EmbedPage: React.FC<EmbedPageProps> = ({ id }) => {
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
          if ('status' in err && ((err as any).status === 404 || (err as any).status === 410)) {
            setError('Artwork not found or has been revoked.');
          } else {
            setError('Failed to load artwork.');
          }
        } else {
          setError('Failed to load artwork.');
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

  if (loading) {
    return (
      <div className="min-h-screen flex items-center justify-center bg-[#0a0b0e]">
        <div className="animate-pulse bg-[#161922] rounded-lg" style={{ width: '300px', height: '300px' }} />
      </div>
    );
  }

  if (error || !artwork) {
    return (
      <div className="min-h-screen flex items-center justify-center bg-[#0a0b0e] text-zinc-200 px-4">
        <div className="text-center text-zinc-500">
          <p className="text-sm">Artwork not available</p>
          <p className="text-[11px] mt-1">{error || 'This artwork does not exist or has been revoked.'}</p>
        </div>
      </div>
    );
  }

  const imageUrl = getImageUrl(artwork);

  return (
    <div className="min-h-screen bg-[#0a0b0e]">
      <div className="flex min-h-screen items-center justify-center px-4 py-8">
        {imageError ? (
          <div className="flex items-center justify-center bg-[#0c0e13] rounded-lg" style={{ width: artwork.width, height: artwork.height }}>
            <div className="text-center text-zinc-500 px-4">
              <p className="text-sm">Failed to load artwork</p>
              <p className="text-[11px] mt-1">{artwork.title}</p>
            </div>
          </div>
        ) : (
          <div className="relative flex items-center justify-center">
            {!imageLoaded && (
              <div className="absolute inset-0 flex items-center justify-center bg-[#0c0e13] rounded-lg">
                <div className="animate-pulse w-full h-full" />
              </div>
            )}
            <img
              src={imageUrl}
              alt={artwork.title}
              className={`max-w-full max-h-[90vh] rounded-lg transition-opacity duration-300 ${imageLoaded ? 'opacity-100' : 'opacity-0'}`}
              onLoad={() => setImageLoaded(true)}
              onError={() => {
                setImageError(true);
                setImageLoaded(true);
              }}
              width={artwork.width}
              height={artwork.height}
              style={{ maxWidth: '100%', maxHeight: '90vh', width: 'auto', height: 'auto' }}
            />
          </div>
        )}
      </div>
    </div>
  );
};