-- =============================================================================
-- Migration: create_storage_buckets
-- BinaryFace Studio — Share & Embed (Phase 2)
--
-- Creates the private `artworks` Storage bucket for PNG files, with restrictive
-- policies so anonymous/authenticated access is impossible. All reads are
-- mediated by Edge Functions (`artwork-media/:id`) for visibility control.
--
-- Privacy principle: the bucket is deliberately unconfigured for public access.
-- No `SELECT` policies for anon/authenticated roles exist. The bucket is a
-- fail-closed read store.
--
-- Storage path: artworks/{artwork_id}/original.png (server-generated, unique per ID)
-- =============================================================================

-- -----------------------------------------------------------------------------
-- 1. Private `artworks` bucket (no public access)
-- -----------------------------------------------------------------------------

insert into storage.buckets (id, name, public, file_size_limit)
values (
  'artworks',
  'artworks',
  false,  -- Private: anonymous/authenticated cannot read directly
  52428800  -- 50 MiB in bytes (Phase 1 validated max in Edge Function)
)
on conflict (id) do nothing;

-- -----------------------------------------------------------------------------
-- 2. Storage policies (fail-closed by default)
-- -----------------------------------------------------------------------------

-- Only service role (used by Edge Functions) has INSERT/UPDATE/DELETE.
-- No other roles can directly manipulate this bucket. This is intentional:
-- all content delivery goes through the Edge Function API.

-- Insert policy: service-role only
create policy "Service role may upload artwork PNGs"
on storage.objects for insert
to service_role
with check (
  bucket_id = 'artworks' and
  (storage.foldername(name))[1] = 'artworks'
);

-- Select policy: service-role only (NOT anon/authenticated)
create policy "Service role may read artwork PNGs"
on storage.objects for select
to service_role
using (
  bucket_id = 'artworks'
);

-- Update policy: service-role only
create policy "Service role may update artwork metadata"
on storage.objects for update
to service_role
using (
  bucket_id = 'artworks' and
  (storage.foldername(name))[1] = 'artworks'
)
with check (
  bucket_id = 'artworks' and
  (storage.foldername(name))[1] = 'artworks'
);

-- Delete policy: service-role only
create policy "Service role may delete artwork PNGs"
on storage.objects for delete
to service_role
using (
  bucket_id = 'artworks' and
  (storage.foldername(name))[1] = 'artworks'
);

-- Rationale: Public listings are out of scope for V1 (gallery is Phase 3). Even
-- if we wanted a public bucket, we'd create a `gallery` bucket. This
-- `artworks` bucket is private and serves artworkMedias, never a gallery.
