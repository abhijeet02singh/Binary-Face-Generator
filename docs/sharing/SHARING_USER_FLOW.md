# Sharing User Flow

## Overview

This document describes the complete user flow for the Share & Embed feature in BinaryFace Studio.

## Getting Started

1. User creates an artwork using Binary Portrait or Color ASCII studio
2. User clicks the "Get Link" action in the ExportPanel
3. Share Link dialog opens

## Get Link Flow

### Step 1: Dialog Opening

- ExportPanel "Get Link" button triggers dialog
- Dialog captures current canvas state
- Mode detected from active studio (binary or color-ascii)
- Uniform character mode: Get Link disabled with explanation

### Step 2: Form Collection

The dialog collects:

| Field | Source | Validation |
|-------|--------|------------|
| Title | User input | Required, 1-120 chars |
| Description | User input | Optional, max 1000 chars |
| Mode | Active studio | binary or color-ascii only |
| Settings | Current renderer settings | Mode-appropriate schema |
| Visibility | Default | `unlisted` |
| PNG | Current canvas render | Must be valid PNG |

### Step 3: Submission

- Click "Create Link" button
- Shows loading state
- Calls `createArtwork()` with FormData
- On success: shows share links and QR code
- On error: shows error feedback

### Step 4: Success State

After successful creation, user sees:

```
┌─────────────────────────────────────┐
│   Artwork Created!                   │
├─────────────────────────────────────┤
│  Artwork link:    /artwork/abc123   │
│  Image link:      /functions/v1/... │
│  Embed link:      /embed/abc123    │
│  QR code:         [QR image]        │
├─────────────────────────────────────┤
│  [Copy Artwork] [Copy Image] [Copy  │
│   Embed] [Close]                       │
└─────────────────────────────────────┘
```

## Artwork Page Flow (`/artwork/:id`)

### Step 1: Page Load

- Fetches artwork metadata via `getArtwork(id)`
- Shows loading spinner while fetching
- On success: displays artwork details

### Step 2: Display

Shows:

- Artwork title
- Rendering mode badge
- Visibility indicator
- Artwork image (via controlled media endpoint)
- Download button (for unlisted/public)
- Share/copy link functionality

### Step 3: Interaction

- Copy link to clipboard
- Download artwork PNG
- If private/owner: management secret operations

## Embed Page Flow (`/embed/:id`)

### Step 1: Page Load

- Fetches allowed artwork metadata
- Loads controlled image endpoint
- Minimal responsive layout

### Step 2: Display

- Artwork image only
- No editor navigation
- No unrelated UI elements

### Step 3: Iframe Usage

Developers use:

```html
<iframe src="https://your-app-domain/embed/ARTWORK_ID"
        width="600" height="600"
        loading="lazy"
        style="border:0;max-width:100%;"
        title="BinaryFace artwork"></iframe>
```

## Visibility Management Flow

### Changing Visibility

1. User opens share dialog for existing artwork
2. Changes visibility setting
3. Calls `updateArtwork(id, {visibility}, managementSecret)`
4. UI refreshes to reflect new state

### States

| Visibility | Behavior |
|------------|----------|
| `unlisted` | Link-accessible, not in gallery |
| `public` | Discoverable, may be indexed |
| `private` | Not functional without secret; shown as disabled option |

## Revoke/Delete Flow

### Step 1: Confirmation

- User clicks "Revoke Sharing" in artwork page
- Confirmation dialog appears
- Requires management secret entry

### Step 2: Revocation

- Calls `deleteArtwork(id, managementSecret)`
- Artwork status changes to `deleted`
- All links become invalid

### Step 3: Aftermath

- UI shows "Sharing revoked" message
- Prevents further sharing actions
- Note: Does not delete downloaded copies

## Management Secret Security

### Rules Enforced

- ✅ Received from create response
- ✅ Kept in component memory only
- ✅ Never in localStorage/sessionStorage
- ✅ Never in URLs
- ✅ Never in QR codes
- ✅ Never in iframe HTML
- ✅ Never logged
- ✅ Sent via `x-management-secret` header

### Loss Scenario

If user closes dialog or loses secret:

> "Owner management cannot be recovered through the current anonymous ownership mechanism. The management secret is one-time only and must be stored securely during creation."

## Mode Restrictions

### Supported Modes for Sharing

| Mode | Get Link | Artwork Page | Embed |
|------|----------|-------------|-------|
| `binary` | ✅ Yes | ✅ Yes | ✅ Yes |
| `color-ascii` | ✅ Yes | ✅ Yes | ✅ Yes |
| `uniform-character` | ❌ No | ⚠️ Limited | ⚠️ Limited |

### Uniform Character Explanation

> "Get Link is disabled for Uniform Character mode. Backend database only supports binary and color-ascii modes. Please use one of those modes to create shareable links."

## URL Construction

All URLs are relative routes resolved at runtime:

```
const base = window.location.origin || 'http://localhost:5173';

artworkUrl = `${base}/artwork/${id}`;
embedUrl   = `${base}/embed/${id}`;
imageUrl   = `${base}/functions/v1/artwork-media/${id}`;
```

**Never hardcode** `localhost` or production domain in application code.

## Mobile Considerations

- Dialog responsive: collapses to single column on < 640px
- Buttons touch-friendly: min 44px height
- QR code scannable at typical mobile distances
- Clipboard copy works on mobile via native API