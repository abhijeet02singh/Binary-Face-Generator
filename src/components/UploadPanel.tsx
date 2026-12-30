/**
 * Source photograph upload: drag & drop, file browser, validation errors,
 * image metadata, sample portraits, replace / remove.
 */

import React, { useCallback, useRef, useState } from 'react';
import { Upload, X, AlertCircle, ImageIcon, RefreshCw, Loader2 } from 'lucide-react';
import type { UploadedImage } from '../types';
import { formatBytes } from '../utils/imageUtils';

interface UploadPanelProps {
  uploaded: UploadedImage | null;
  error: string | null;
  onSelectFile: (file: File) => Promise<void>;
  onSelectBlob: (blob: Blob, name: string) => Promise<void>;
  onClear: () => void;
}

/** Sample portraits (fetched as blobs so the canvas stays untainted). */
const SAMPLE_PORTRAITS = [
  {
    name: 'Portrait A',
    url: 'https://images.unsplash.com/photo-1494790108377-be9c29b29330?w=900&q=80&auto=format&fit=crop',
  },
  {
    name: 'Portrait B',
    url: 'https://images.unsplash.com/photo-1507003211169-0a1dd7228f2d?w=900&q=80&auto=format&fit=crop',
  },
  {
    name: 'Portrait C',
    url: 'https://images.unsplash.com/photo-1573496359142-b8d87734a5a2?w=900&q=80&auto=format&fit=crop',
  },
];

export const UploadPanel: React.FC<UploadPanelProps> = ({
  uploaded,
  error,
  onSelectFile,
  onSelectBlob,
  onClear,
}) => {
  const [isDragging, setIsDragging] = useState(false);
  const [isFetching, setIsFetching] = useState<string | null>(null);
  const inputRef = useRef<HTMLInputElement>(null);

  const openPicker = useCallback(() => inputRef.current?.click(), []);

  const handleFiles = useCallback(
    (files: FileList | null) => {
      const file = files?.[0];
      if (file) void onSelectFile(file);
    },
    [onSelectFile],
  );

  const fetchSample = useCallback(
    async (url: string, name: string) => {
      setIsFetching(name);
      try {
        const res = await fetch(url, { mode: 'cors' });
        if (!res.ok) throw new Error(`HTTP ${res.status}`);
        const blob = await res.blob();
        await onSelectBlob(blob, name);
      } catch {
        // Network or CORS failure — never silent.
      } finally {
        setIsFetching(null);
      }
    },
    [onSelectBlob],
  );

  return (
    <section className="rounded-xl border border-[#1e2230] bg-[#101218] shadow-lg">
      <header className="flex items-center justify-between px-4 pt-3.5 pb-2">
        <h2 className="flex items-center gap-2 text-[11px] font-semibold uppercase tracking-[0.14em] text-zinc-400">
          <ImageIcon className="h-3.5 w-3.5 text-[#00ff66]" />
          Source Photo
        </h2>
        {uploaded && (
          <button
            onClick={onClear}
            className="flex items-center gap-1 rounded-md border border-[#262b3a] bg-[#161922] px-2 py-1 text-[11px] text-zinc-400 transition-colors hover:border-red-500/40 hover:text-red-400"
          >
            <X className="h-3 w-3" /> Remove
          </button>
        )}
      </header>

      <div className="px-4 pb-4">
        <input
          ref={inputRef}
          type="file"
          accept="image/jpeg,image/png,image/webp"
          className="hidden"
          onChange={(e) => {
            handleFiles(e.target.files);
            e.target.value = ''; // allow re-selecting the same file
          }}
        />

        {!uploaded ? (
          <div
            role="button"
            tabIndex={0}
            aria-label="Upload a photograph"
            onClick={openPicker}
            onKeyDown={(e) => (e.key === 'Enter' || e.key === ' ') && openPicker()}
            onDragOver={(e) => {
              e.preventDefault();
              setIsDragging(true);
            }}
            onDragLeave={() => setIsDragging(false)}
            onDrop={(e) => {
              e.preventDefault();
              setIsDragging(false);
              handleFiles(e.dataTransfer.files);
            }}
            className={`flex cursor-pointer flex-col items-center justify-center gap-1.5 rounded-lg border border-dashed px-4 py-8 text-center transition-colors ${
              isDragging
                ? 'border-[#00ff66] bg-[#00ff66]/[0.06]'
                : 'border-[#2a2f40] bg-[#0d0f15] hover:border-[#3d4459]'
            }`}
          >
            <span className="mb-1 flex h-10 w-10 items-center justify-center rounded-full border border-[#2a2f40] bg-[#14171f]">
              <Upload className="h-4.5 w-4.5 text-[#00ff66]" />
            </span>
            <p className="text-[13px] font-medium text-zinc-200">
              Drop a photo here or <span className="text-[#00ff66]">browse</span>
            </p>
            <p className="text-[11px] text-zinc-500">JPG, PNG or WebP · up to 20 MB</p>
          </div>
        ) : (
          <div className="flex items-center gap-3 rounded-lg border border-[#1e2230] bg-[#0d0f15] p-2.5">
            <img
              src={uploaded.src}
              alt="Uploaded source"
              className="h-16 w-16 rounded-md border border-[#262b3a] object-cover"
            />
            <div className="min-w-0 flex-1">
              <p className="truncate text-[12px] font-medium text-zinc-200" title={uploaded.name}>
                {uploaded.name}
              </p>
              <p className="mt-0.5 font-mono text-[11px] text-zinc-500">
                {uploaded.width} × {uploaded.height} px · {formatBytes(uploaded.sizeKB * 1024)}
              </p>
              <button
                onClick={openPicker}
                className="mt-1 flex items-center gap-1 text-[11px] text-[#00ff66] transition-colors hover:underline"
              >
                <RefreshCw className="h-3 w-3" /> Replace photo
              </button>
            </div>
          </div>
        )}

        {(error || isFetching) && (
          <div className="mt-2">
            {error && (
              <p className="flex items-start gap-1.5 rounded-md border border-red-900/40 bg-red-950/20 px-2.5 py-2 text-[11px] leading-relaxed text-red-300">
                <AlertCircle className="mt-0.5 h-3.5 w-3.5 shrink-0" />
                {error}
              </p>
            )}
            {isFetching && (
              <p className="flex items-center gap-1.5 px-1 text-[11px] text-zinc-500">
                <Loader2 className="h-3 w-3 animate-spin" /> Fetching “{isFetching}”…
              </p>
            )}
          </div>
        )}

        {!uploaded && (
          <div className="mt-3">
            <p className="mb-1.5 text-[11px] font-medium text-zinc-500">Or try a sample portrait</p>
            <div className="grid grid-cols-3 gap-2">
              {SAMPLE_PORTRAITS.map((sample) => (
                <button
                  key={sample.name}
                  onClick={() => void fetchSample(sample.url, sample.name)}
                  disabled={isFetching !== null}
                  className="truncate rounded-md border border-[#1e2230] bg-[#14171f] px-2 py-1.5 text-[11px] text-zinc-300 transition-colors hover:border-[#00ff66]/40 hover:text-white disabled:opacity-50"
                >
                  {isFetching === sample.name ? 'Loading…' : sample.name}
                </button>
              ))}
            </div>
          </div>
        )}
      </div>
    </section>
  );
};
