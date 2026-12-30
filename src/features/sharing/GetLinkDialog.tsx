/**
 * Get Link Dialog for the Share & Embed feature (Phase 3).
 *
 * Single implementation of the share-creation dialog — used by both the
 * Binary Portrait ExportPanel and the Color ASCII export bar. No Radix
 * dependency: accessible modal via native React + CSS (Escape to close,
 * backdrop dismissal, focus management, aria attributes).
 *
 * Contract (Phase 3 / Phase 4 remediation):
 * - Uploads ONLY the final generated PNG (via `getPngBlob` callback provided
 *   by the owning studio) — never the original source photo.
 * - Validates the captured Blob client-side (signature + IHDR dimensions)
 *   before upload; the Edge Function re-validates server-side.
 * - Builds FormData with `buildCreateArtworkForm` using the backend
 *   allowlisted settings snapshot.
 * - Management secret: received from the creation response, shown ONCE in
 *   the success panel for the owner to save, kept in component memory only.
 *   Never persisted to localStorage/sessionStorage/URLs/QR/iframe HTML/logs.
 * - Clipboard: native `navigator.clipboard.writeText()` with honest
 *   success/failure feedback (no success message when copying fails).
 * - QR code: zero-dependency encoder (`src/utils/qr.ts`), encodes ONLY the
 *   canonical artwork page URL.
 */
import React, { useState, useCallback, useEffect, useRef } from 'react';
import { Check, Loader2, AlertTriangle, Copy, X } from 'lucide-react';
import { createArtwork, buildCreateArtworkForm, resolveMediaUrl } from '../../services/artworkApi';
import {
  validateMode,
  validateTitle,
  validateDescription,
  validateVisibility,
  type ShareableMode,
} from './utils/validation';
import { validateClientPng } from './utils/pngValidation';
import { buildSettingsSnapshot, SETTINGS_VERSION } from './utils/settingsSnapshot';
import { encodeQr, qrToSvg } from '../../utils/qr';
import type { PortraitOptions } from '../../types';
import type { ColorAsciiSettings } from '../../types/colorAscii';

export type ShareVisibilityChoice = 'unlisted' | 'public';

interface GetLinkDialogProps {
  isOpen: boolean;
  onClose: () => void;
  /** Shareable mode for the current studio. */
  artworkMode: ShareableMode;
  /** Whether an image is loaded (Get Link is pointless otherwise). */
  hasSourceImage: boolean;
  /**
   * Produces the PNG Blob of the FINAL rendered artwork at current settings.
   * Provided by the owning studio (owns the render pipeline). Must never
   * return the original source image.
   */
  getPngBlob: () => Promise<Blob | null>;
  /** Current renderer settings for the settings snapshot. */
  renderSettings: PortraitOptions | ColorAsciiSettings;
}

type CopyField = 'artwork' | 'image' | 'embed' | 'iframe' | 'secret';

interface ShareLinks {
  id: string;
  artworkUrl: string;
  imageUrl: string;
  embedUrl: string;
}

const COPY_FEEDBACK_MS = 1600;

export const GetLinkDialog: React.FC<GetLinkDialogProps> = ({
  isOpen,
  onClose,
  artworkMode,
  hasSourceImage,
  getPngBlob,
  renderSettings,
}) => {
  const [title, setTitle] = useState('');
  const [description, setDescription] = useState('');
  const [visibility, setVisibility] = useState<ShareVisibilityChoice>('unlisted');

  const [submitState, setSubmitState] = useState<'idle' | 'submitting' | 'success' | 'error'>('idle');
  const [submitError, setSubmitError] = useState<string | null>(null);
  const [links, setLinks] = useState<ShareLinks | null>(null);
  /** Management secret — component memory only, never persisted. */
  const [managementSecret, setManagementSecret] = useState<string | null>(null);
  const [qrSvg, setQrSvg] = useState<string | null>(null);
  const [copyState, setCopyState] = useState<Record<CopyField, 'idle' | 'success' | 'error'>>({
    artwork: 'idle',
    image: 'idle',
    embed: 'idle',
    iframe: 'idle',
    secret: 'idle',
  });

  const dialogRef = useRef<HTMLDivElement>(null);
  const titleInputRef = useRef<HTMLInputElement>(null);
  const appOrigin = typeof window !== 'undefined' ? window.location.origin : 'http://localhost:5173';

  const modeCheck = validateMode(artworkMode);
  const modeRestricted = !modeCheck.ok;

  // Reset transient state whenever the dialog opens.
  useEffect(() => {
    if (isOpen) {
      setSubmitState('idle');
      setSubmitError(null);
      const t = window.setTimeout(() => titleInputRef.current?.focus(), 30);
      return () => window.clearTimeout(t);
    }
    return undefined;
  }, [isOpen]);

  const handleClose = useCallback(() => {
    if (submitState === 'submitting') return;
    onClose();
  }, [onClose, submitState]);

  // Escape closes (except mid-submission so state is not lost mid-flight).
  useEffect(() => {
    if (!isOpen) return undefined;
    const onKey = (e: KeyboardEvent) => {
      if (e.key === 'Escape') {
        e.preventDefault();
        handleClose();
      }
    };
    document.addEventListener('keydown', onKey);
    return () => document.removeEventListener('keydown', onKey);
  }, [isOpen, handleClose]);

  // Generate the QR code for the canonical artwork URL after success.
  useEffect(() => {
    if (!links) {
      setQrSvg(null);
      return;
    }
    try {
      setQrSvg(qrToSvg(encodeQr(links.artworkUrl), 4, 4));
    } catch {
      setQrSvg(null); // QR unavailable — links remain usable.
    }
  }, [links]);

  const handleBackdropClick = (e: React.MouseEvent<HTMLDivElement>) => {
    if (e.target === e.currentTarget) handleClose();
  };

  /** Native clipboard write with honest per-field feedback. */
  const copyText = useCallback(async (text: string, field: CopyField) => {
    if (!text) return;
    try {
      if (!navigator.clipboard || typeof navigator.clipboard.writeText !== 'function') {
        throw new Error('Clipboard API unavailable');
      }
      await navigator.clipboard.writeText(text);
      setCopyState((prev) => ({ ...prev, [field]: 'success' }));
    } catch {
      // Copy failed (permissions, focus, insecure context): say so honestly.
      setCopyState((prev) => ({ ...prev, [field]: 'error' }));
    }
    window.setTimeout(() => {
      setCopyState((prev) => ({ ...prev, [field]: 'idle' }));
    }, COPY_FEEDBACK_MS);
  }, []);

  const handleSubmit = useCallback(
    async (e: React.FormEvent) => {
      e.preventDefault();
      if (submitState === 'submitting') return;

      // 1. Validate mode (uniform-character can never be shared).
      const modeResult = validateMode(artworkMode);
      if (!modeResult.ok) {
        setSubmitError(modeResult.error ?? 'Unsupported artwork mode.');
        setSubmitState('error');
        return;
      }

      // 2. Validate form fields against the backend contract.
      const titleResult = validateTitle(title);
      if (!titleResult.ok) {
        setSubmitError(titleResult.error ?? 'Invalid title.');
        setSubmitState('error');
        return;
      }
      const descriptionResult = validateDescription(description);
      if (!descriptionResult.ok) {
        setSubmitError(descriptionResult.error ?? 'Invalid description.');
        setSubmitState('error');
        return;
      }
      const visibilityResult = validateVisibility(visibility);
      if (!visibilityResult.ok) {
        setSubmitError(visibilityResult.error ?? 'Invalid visibility.');
        setSubmitState('error');
        return;
      }
      if (!hasSourceImage) {
        setSubmitError('Load a photo before creating a share link.');
        setSubmitState('error');
        return;
      }

      setSubmitState('submitting');
      setSubmitError(null);

      try {
        // 3. Capture the FINAL generated artwork as a PNG Blob.
        const pngBlob = await getPngBlob();
        const pngCheck = await validateClientPng(pngBlob as Blob);
        if (!pngBlob || !pngCheck.ok) {
          setSubmitError(pngCheck.error ?? 'Failed to capture the rendered artwork.');
          setSubmitState('error');
          return;
        }

        // 4. Build the allowlisted settings snapshot.
        const settings = buildSettingsSnapshot(artworkMode, renderSettings);

        // 5. Build FormData (file + mode + title + description + settings).
        const formData = buildCreateArtworkForm(
          pngBlob,
          artworkMode,
          title.trim(),
          description.trim() || null,
          settings,
          SETTINGS_VERSION,
        );

        // 6. Submit via the existing API client.
        const response = await createArtwork(formData);

        // 7. Resolve returned relative routes against the app / media origin.
        setLinks({
          id: response.id,
          artworkUrl: `${appOrigin}${response.artworkUrl}`,
          imageUrl: resolveMediaUrl(response.imageUrl),
          embedUrl: `${appOrigin}${response.embedUrl}`,
        });
        // Management secret: memory only (see header comment).
        setManagementSecret(response.managementSecret);
        setSubmitState('success');
      } catch (err) {
        setSubmitError(
          err instanceof Error && err.message
            ? `Could not create link: ${err.message}`
            : 'Could not create link. Please try again.',
        );
        setSubmitState('error');
      }
    },
    [submitState, artworkMode, title, description, visibility, hasSourceImage, getPngBlob, renderSettings, appOrigin],
  );

  if (!isOpen) return null;

  const iframeHtml = links
    ? `<iframe src="${links.embedUrl}" width="600" height="600" loading="lazy" style="border:0;max-width:100%;" title="${title.trim() || 'BinaryFace artwork'}"></iframe>`
    : null;

  const copyButton = (field: CopyField, text: string | null, label: string) => (
    <button
      type="button"
      onClick={() => void copyText(text ?? '', field)}
      disabled={!text}
      className="inline-flex items-center gap-1 rounded-md border border-[#2a2f40] bg-[#161922] px-2 py-1 text-[11px] font-medium text-zinc-300 transition-colors hover:border-[#00ff66]/50 hover:bg-[#1a1e29] disabled:cursor-not-allowed disabled:opacity-40"
      aria-label={`Copy ${label}`}
    >
      {copyState[field] === 'success' ? (
        <Check className="h-3 w-3 text-[#00ff66]" />
      ) : copyState[field] === 'error' ? (
        <X className="h-3 w-3 text-red-400" />
      ) : (
        <Copy className="h-3 w-3" />
      )}
      {copyState[field] === 'success' ? 'Copied' : copyState[field] === 'error' ? 'Copy failed' : 'Copy'}
    </button>
  );

  const linkRow = (label: string, url: string | null, field: CopyField) => (
    <div className="flex flex-col gap-1">
      <div className="flex items-center justify-between gap-2">
        <span className="text-[11px] font-medium uppercase tracking-wide text-zinc-500">{label}</span>
        {copyButton(field, url, label)}
      </div>
      <input
        readOnly
        value={url ?? ''}
        onFocus={(e) => e.currentTarget.select()}
        className="w-full rounded-md border border-[#2a2f40] bg-[#0c0e13] px-2.5 py-1.5 font-mono text-[11px] text-zinc-300 focus:outline-none focus:ring-1 focus:ring-[#00ff66]/40"
      />
    </div>
  );

  return (
    <div
      className="fixed inset-0 z-50 flex items-center justify-center bg-black/70 p-3 backdrop-blur-sm sm:p-6"
      onMouseDown={handleBackdropClick}
    >
      <div
        ref={dialogRef}
        role="dialog"
        aria-modal="true"
        aria-labelledby="get-link-dialog-title"
        tabIndex={-1}
        className="max-h-[92vh] w-full max-w-lg overflow-y-auto rounded-xl border border-[#1e2230] bg-[#101218] p-5 shadow-2xl focus:outline-none sm:p-6"
      >
        <div className="mb-4 flex items-start justify-between gap-3">
          <div>
            <h2 id="get-link-dialog-title" className="text-base font-semibold text-zinc-100">
              Get share link
            </h2>
            <p className="mt-1 text-[12px] leading-relaxed text-zinc-400">
              Creates a shareable link for the rendered artwork. Default visibility is
              unlisted — accessible via the link, not discoverable anywhere.
            </p>
          </div>
          <button
            type="button"
            onClick={handleClose}
            className="rounded-md p-1.5 text-zinc-500 transition-colors hover:bg-[#1a1e29] hover:text-zinc-200"
            aria-label="Close dialog"
          >
            <X className="h-4 w-4" />
          </button>
        </div>

        {modeRestricted ? (
          <div className="rounded-lg border border-red-500/20 bg-red-500/10 p-4">
            <p className="flex items-start gap-2 text-[12px] leading-relaxed text-red-300">
              <AlertTriangle className="mt-0.5 h-3.5 w-3.5 shrink-0" />
              Get Link is disabled for Uniform Character mode — the backend only
              supports binary and color-ascii artwork. Switch modes to share.
            </p>
          </div>
        ) : submitState === 'success' && links ? (
          /* ── Success panel ─────────────────────────────────────────────── */
          <div className="flex flex-col gap-4">
            <p className="flex items-center gap-2 rounded-lg border border-[#00ff66]/30 bg-[#00ff66]/10 px-3 py-2 text-[12px] font-medium text-[#00ff66]">
              <Check className="h-3.5 w-3.5" /> Link created — your artwork is shareable.
            </p>

            {linkRow('Artwork link', links.artworkUrl, 'artwork')}
            {linkRow('Direct image link', links.imageUrl, 'image')}
            {linkRow('Embed link', links.embedUrl, 'embed')}

            {iframeHtml && (
              <div className="flex flex-col gap-1">
                <div className="flex items-center justify-between gap-2">
                  <span className="text-[11px] font-medium uppercase tracking-wide text-zinc-500">
                    Iframe HTML
                  </span>
                  {copyButton('iframe', iframeHtml, 'iframe HTML')}
                </div>
                <textarea
                  readOnly
                  value={iframeHtml}
                  rows={3}
                  onFocus={(e) => e.currentTarget.select()}
                  className="w-full resize-none rounded-md border border-[#2a2f40] bg-[#0c0e13] px-2.5 py-1.5 font-mono text-[11px] text-zinc-400 focus:outline-none focus:ring-1 focus:ring-[#00ff66]/40"
                />
              </div>
            )}

            <div className="flex items-start gap-4 rounded-lg border border-[#1e2230] bg-[#0c0e13] p-3">
              {qrSvg ? (
                <div
                  className="h-28 w-28 shrink-0 rounded-md bg-white p-1.5"
                  /* QR contains only the canonical artwork URL — never the secret. */
                  dangerouslySetInnerHTML={{ __html: qrSvg }}
                  aria-label="QR code linking to the artwork page"
                  role="img"
                />
              ) : (
                <div className="flex h-28 w-28 shrink-0 items-center justify-center rounded-md border border-[#1e2230] text-[10px] text-zinc-600">
                  QR unavailable
                </div>
              )}
              <p className="text-[11px] leading-relaxed text-zinc-500">
                Scan to open the artwork page. The QR code contains only the public
                artwork URL.
              </p>
            </div>

            {managementSecret && (
              <div className="flex flex-col gap-1 rounded-lg border border-amber-500/25 bg-amber-500/5 p-3">
                <div className="flex items-center justify-between gap-2">
                  <span className="text-[11px] font-medium uppercase tracking-wide text-amber-400/90">
                    Management secret — save it now
                  </span>
                  {copyButton('secret', managementSecret, 'management secret')}
                </div>
                <input
                  readOnly
                  value={managementSecret}
                  onFocus={(e) => e.currentTarget.select()}
                  className="w-full rounded-md border border-amber-500/20 bg-[#0c0e13] px-2.5 py-1.5 font-mono text-[11px] text-amber-200/90 focus:outline-none"
                />
                <p className="text-[10px] leading-relaxed text-amber-200/60">
                  Required to update or revoke this artwork. Shown once, kept only in
                  this tab's memory — it cannot be recovered after the dialog closes.
                </p>
              </div>
            )}

            <button
              type="button"
              onClick={handleClose}
              className="inline-flex items-center justify-center rounded-lg bg-[#00ff66] px-3 py-2 text-[12px] font-bold text-black shadow-[0_0_20px_rgba(0,255,102,0.18)] transition-colors hover:bg-[#00e65c]"
            >
              Done
            </button>
          </div>
        ) : (
          /* ── Creation form ─────────────────────────────────────────────── */
          <form onSubmit={handleSubmit} className="flex flex-col gap-4">
            <div>
              <label htmlFor="share-title" className="mb-1 block text-[12px] font-medium text-zinc-300">
                Artwork title
              </label>
              <input
                ref={titleInputRef}
                id="share-title"
                name="title"
                type="text"
                value={title}
                onChange={(e) => setTitle(e.target.value)}
                placeholder="My artwork"
                required
                maxLength={120}
                className="w-full rounded-lg border border-[#2a2f40] bg-[#0c0e13] px-3 py-2 text-[13px] text-zinc-200 placeholder-zinc-600 focus:outline-none focus:ring-2 focus:ring-[#00ff66]/40"
              />
            </div>

            <div>
              <label htmlFor="share-description" className="mb-1 block text-[12px] font-medium text-zinc-300">
                Description <span className="text-zinc-600">(optional)</span>
              </label>
              <textarea
                id="share-description"
                name="description"
                value={description}
                onChange={(e) => setDescription(e.target.value)}
                placeholder="A creative portrait…"
                rows={2}
                maxLength={1000}
                className="w-full resize-none rounded-lg border border-[#2a2f40] bg-[#0c0e13] px-3 py-2 text-[13px] text-zinc-200 placeholder-zinc-600 focus:outline-none focus:ring-2 focus:ring-[#00ff66]/40"
              />
            </div>

            <div>
              <span className="mb-1 block text-[12px] font-medium text-zinc-300">Visibility</span>
              <div className="grid grid-cols-3 gap-2" role="radiogroup" aria-label="Visibility">
                {(['unlisted', 'public'] as const).map((v) => (
                  <button
                    key={v}
                    type="button"
                    role="radio"
                    aria-checked={visibility === v}
                    onClick={() => setVisibility(v)}
                    className={`rounded-lg border px-3 py-1.5 text-[12px] font-medium capitalize transition-colors ${
                      visibility === v
                        ? 'border-[#00ff66]/60 bg-[#00ff66]/10 text-[#00ff66]'
                        : 'border-[#2a2f40] bg-[#161922] text-zinc-300 hover:border-[#00ff66]/40'
                    }`}
                  >
                    {v}
                  </button>
                ))}
                <button
                  type="button"
                  disabled
                  aria-disabled="true"
                  title="Private artwork cannot be viewed anonymously; unsupported for sharing."
                  className="cursor-not-allowed rounded-lg border border-[#2a2f40] bg-[#161922] px-3 py-1.5 text-[12px] font-medium text-zinc-600 opacity-50"
                >
                  private
                </button>
              </div>
              <p className="mt-1 text-[10px] leading-relaxed text-zinc-500">
                Default: unlisted — link-accessible, not confidential.
              </p>
            </div>

            {submitState === 'error' && submitError && (
              <p className="flex items-start gap-1.5 rounded-md border border-red-900/40 bg-red-950/20 px-2.5 py-2 text-[11px] leading-relaxed text-red-300">
                <AlertTriangle className="mt-0.5 h-3.5 w-3.5 shrink-0" /> {submitError}
              </p>
            )}

            <div className="flex gap-2.5">
              <button
                type="submit"
                disabled={submitState === 'submitting'}
                className="inline-flex flex-1 items-center justify-center gap-1.5 rounded-lg bg-[#00ff66] px-3 py-2.5 text-[12px] font-bold text-black shadow-[0_0_20px_rgba(0,255,102,0.18)] transition-colors hover:bg-[#00e65c] disabled:cursor-not-allowed disabled:opacity-40"
              >
                {submitState === 'submitting' && <Loader2 className="h-3.5 w-3.5 animate-spin" />}
                {submitState === 'submitting' ? 'Creating link…' : 'Create link'}
              </button>
              <button
                type="button"
                onClick={handleClose}
                className="inline-flex flex-1 items-center justify-center rounded-lg border border-[#2a2f40] bg-[#161922] px-3 py-2.5 text-[12px] font-medium text-zinc-200 transition-colors hover:border-[#00ff66]/50 hover:bg-[#1a1e29]"
              >
                Cancel
              </button>
            </div>
          </form>
        )}
      </div>
    </div>
  );
};
