# Backblaze B2 & Staging Media Setup Guide

This guide walks through setting up **Backblaze B2** (MP3 sermon audio) and **Cloudinary** (images) for staging testing of the **NaFFS Phase 6 Media Hub**, along with preparing test media assets and running an end-to-end verification pass.

---

## 1. How NaFFS Media Storage Works

The Media Hub intentionally splits binary media across two free-tier-friendly providers so Render (API) and MongoDB Atlas M0 never store or proxy large binaries:

| Media Type | Staging / Production Provider | How Uploads Work | How Delivery Works |
| :--- | :--- | :--- | :--- |
| **Sermon MP3 Audio** (up to 80 MB) | **Backblaze B2** (S3-compatible API) via `MEDIA_STORAGE_DRIVER=s3` | Browser calls `POST /api/v1/admin/media/audio/sign-upload` → receives a 10-minute presigned `PUT` URL → streams `.mp3` directly from browser to B2 (`sermons/YYYY-MM/<slug>-<hex>.mp3`) | `GET /api/v1/public/media/sermons/:slug/stream` returns `302` to a 15-minute presigned GET URL (private bucket) or public base URL; browser sends `Range: bytes=...` directly to B2 for instant seeking. Downloads return a 10-minute presigned `attachment` URL. |
| **Images** (Sermon covers, Gallery albums/photos, Highlights, Hero, Events) | **Cloudinary CDN** | Browser calls `POST /api/v1/admin/media/sign-upload` → uploads directly to Cloudinary under `naffs/<folder>` | Delivered via `https://res.cloudinary.com/<cloud>/image/upload/f_auto,q_auto/...` (`res.cloudinary.com` is allowlisted in `apps/web/next.config.ts`). |

> **Staging Warning (Ephemeral Disk):** If Cloudinary env vars are left blank, the API falls back to local disk (`local-images`). On Render (or any containerized staging host), local disk files are wiped on every restart or redeploy. Always configure **both Backblaze B2 and Cloudinary** for staging.

---

## 2. Set Up Backblaze B2 for MP3 Sermon Audio

Backblaze B2 includes **10 GB of free storage** and **daily free egress** without requiring a credit card, making it ideal for staging and early production.

### Step 2.1 — Create a Staging Bucket

1. Sign in to the [Backblaze B2 Console](https://secure.backblaze.com/b2_buckets.htm) and click **Create a Bucket**.
2. Configure the bucket:
   - **Bucket Unique Name:** Use lowercase letters, numbers, and hyphens only — **do not include dots (`.`)** (e.g., `naffs-media-staging`).
     - *Why no dots?* With the default `MEDIA_S3_FORCE_PATH_STYLE=false`, presigned URLs use virtual-hosted style (`https://<bucket>.s3.<region>.backblazeb2.com/...`). Dots in the bucket name break Backblaze's wildcard TLS certificate (`*.s3.<region>.backblazeb2.com`).
   - **Files in Bucket are:** **Private** *(recommended)*.
     - The NaFFS API automatically generates 15-minute presigned `GET` URLs for streaming and 10-minute presigned `attachment` URLs for downloads, so private buckets work out of the box with zero extra CDN setup.
     - *(Optional)* Choose **Public** only if you plan to set `MEDIA_S3_PUBLIC_BASE_URL` (e.g., fronting B2 with Cloudflare via the Bandwidth Alliance).
   - **Default Encryption:** Enable (SSE-B2 works transparently with presigned URLs).
   - **Object Lock:** **Disable** (required so the API can delete old MP3 objects when an admin replaces or deletes a sermon).
3. Click **Create a Bucket**.
4. On the newly created bucket card, copy the **Endpoint** value — for example:
   - `s3.us-west-004.backblazeb2.com`
   - `s3.us-east-005.backblazeb2.com`
   - `s3.eu-central-003.backblazeb2.com`
5. Extract your **Region** directly from that endpoint:
   - If your endpoint is `s3.us-west-004.backblazeb2.com`, your region is **`us-west-004`**.
   - **Important:** Do **not** leave `MEDIA_S3_REGION=auto`. `auto` only works for Cloudflare R2; Backblaze B2 requires the exact region for AWS Signature V4 validation.

### Step 2.2 — Set Bucket Lifecycle Rules (Avoid Hidden Version Bloat)

By default, Backblaze B2 keeps previous versions of deleted/replaced files forever as "hidden" files, which silently consumes your 10 GB free tier during staging tests.

1. On your `naffs-media-staging` bucket card, click **Lifecycle Settings**.
2. Select **Keep only the last version of the file** (or custom rule: delete hidden files after `1` day).
3. Save changes.

### Step 2.3 — Create a Scoped Application Key

Never put your Master Application Key in staging or production environment variables. Create a bucket-scoped key instead:

1. Go to **Account → Application Keys → Add a New Application Key**.
2. Configure:
   - **Name of Key:** `naffs-staging-media-api`
   - **Allow access to Bucket(s):** Select **`naffs-media-staging`** only
   - **Type of Access:** **Read and Write**
   - **File name prefix (optional):** Leave blank (or `sermons/` — every MP3 uploaded by NaFFS uses keys under `sermons/YYYY-MM/...`)
   - **Duration:** Leave blank (or set an expiry if desired)
3. Click **Create New Key** and **immediately save both values** (the secret is shown only once):
   - `keyID` → **`MEDIA_S3_ACCESS_KEY_ID`**
   - `applicationKey` → **`MEDIA_S3_SECRET_ACCESS_KEY`**

### Step 2.4 — Configure Bucket CORS Rules (Required for Browser Uploads)

When an admin uploads an MP3 in `/admin/media`, the browser sends a cross-origin `OPTIONS` preflight followed by a direct `PUT` with `Content-Type: audio/mpeg` to Backblaze B2 (`apps/web/src/components/admin/AdminMediaManager.tsx`). Without S3-compatible CORS rules allowing `PUT`, uploads fail with:

> `Network error during audio upload. Check CORS/connectivity and retry.`

Choose **one** of the options below based on how many frontend origins you test from:

#### Option A — Single Staging Origin (Fastest, via Backblaze Web Console)

Best when testing strictly from one deployed staging URL (e.g., `https://naffs-staging.vercel.app`):

1. In the Backblaze Console, open **Buckets → `naffs-media-staging` → CORS Rules**.
2. Select **Share everything in this bucket with this one origin** and enter your exact staging origin (no trailing slash), e.g.:
   `https://naffs-staging.vercel.app`
   *(For quick throwaway testing across multiple preview URLs, you may temporarily choose "Share everything in this bucket with every HTTPS origin", then lock it down before production.)*
3. Under **API**, select **S3 Compatible API** (or **Both**).
4. Click **Update CORS Rules**.

#### Option B — Multiple Origins (`localhost:3000` + Staging Vercel URL) via Node.js

The Backblaze Web Console only supports one specific origin or wildcards. To allow **both** `http://localhost:3000` and your staging Vercel domain cleanly, use the `@aws-sdk/client-s3` package already installed in `apps/api`.

> **Note:** Setting bucket CORS via the S3 API requires a key with `writeBuckets` permission (such as your **Master Application Key**). Run this once from your local terminal — do **not** save the Master Key in `.env` or Render. Also note that API-managed CORS rules do not display in the B2 Web Console UI, and clicking Save in the Web Console later will overwrite them.

Run from the repository root (PowerShell):

```powershell
$env:B2_ENDPOINT = "https://s3.us-west-004.backblazeb2.com"
$env:B2_REGION   = "us-west-004"
$env:B2_BUCKET   = "naffs-media-staging"
$env:B2_KEY_ID   = "<master-or-writeBuckets-keyID>"
$env:B2_APP_KEY  = "<master-or-writeBuckets-applicationKey>"

Push-Location apps/api
node --input-type=module -e "
import { PutBucketCorsCommand, GetBucketCorsCommand, S3Client } from '@aws-sdk/client-s3';
const client = new S3Client({
  endpoint: process.env.B2_ENDPOINT,
  region: process.env.B2_REGION,
  credentials: {
    accessKeyId: process.env.B2_KEY_ID,
    secretAccessKey: process.env.B2_APP_KEY,
  },
});
await client.send(new PutBucketCorsCommand({
  Bucket: process.env.B2_BUCKET,
  CORSConfiguration: {
    CORSRules: [
      {
        ID: 'naffs-staging-media-uploads-and-stream',
        AllowedOrigins: [
          'http://localhost:3000',
          'https://your-staging-app.vercel.app',
        ],
        AllowedMethods: ['GET', 'HEAD', 'PUT'],
        AllowedHeaders: ['content-type', 'range', 'if-none-match', 'if-modified-since'],
        ExposeHeaders: ['ETag', 'Content-Range', 'Content-Length', 'Accept-Ranges'],
        MaxAgeSeconds: 3600,
      },
    ],
  },
}));
const res = await client.send(new GetBucketCorsCommand({ Bucket: process.env.B2_BUCKET }));
console.log(JSON.stringify(res.CORSRules, null, 2));
"
Pop-Location
```

#### Option C — Multiple Origins via Backblaze B2 CLI

If you prefer the official `b2` CLI, save `b2-cors.json`:

```json
[
  {
    "corsRuleName": "naffs-staging-s3-media",
    "allowedOrigins": [
      "http://localhost:3000",
      "https://your-staging-app.vercel.app"
    ],
    "allowedHeaders": [
      "content-type",
      "range",
      "if-none-match",
      "if-modified-since"
    ],
    "allowedOperations": [
      "s3_put",
      "s3_get",
      "s3_head"
    ],
    "exposeHeaders": [
      "ETag",
      "Content-Range",
      "Content-Length",
      "Accept-Ranges"
    ],
    "maxAgeSeconds": 3600
  }
]
```

Then authorize and apply (B2 CLI v4+):

```bash
b2 account authorize <masterKeyId> <masterApplicationKey>
b2 bucket update --cors-rules "$(cat b2-cors.json)" naffs-media-staging allPrivate
```

*(On B2 CLI v3, use `b2 update-bucket --corsRules ... naffs-media-staging allPrivate`.)*

---

## 3. Set Up Cloudinary for Staging Images

1. Create or sign in to a free [Cloudinary](https://cloudinary.com/) account (25 credits/month free tier).
2. Open **Programmable Media → Dashboard** (or **Settings → API Keys**).
3. Copy:
   - **Cloud Name** → `CLOUDINARY_CLOUD_NAME` *(API)* **and** `NEXT_PUBLIC_CLOUDINARY_CLOUD_NAME` *(Web)*
   - **API Key** → `CLOUDINARY_API_KEY` *(API)*
   - **API Secret** → `CLOUDINARY_API_SECRET` *(API)*
4. **No upload preset is required** — NaFFS uses server-signed SHA-1 uploads (`POST /api/v1/admin/media/sign-upload`) scoped to `naffs/{hero,events,gallery,journal,sermons,fellowships,cms,receipts}`.
5. **Do not forget `NEXT_PUBLIC_CLOUDINARY_CLOUD_NAME` on `apps/web`:** Next.js inlines `NEXT_PUBLIC_*` variables at build time, so after setting it in Vercel, trigger a redeploy.

---

## 4. Environment Variables Configuration

### 4.1 API (`apps/api/.env` locally or Render Environment Variables)

```env
# Runtime & Core
NODE_ENV=production
PORT=4000
MONGO_URI=mongodb+srv://<user>:<pass>@<cluster>.mongodb.net/naffs_staging?retryWrites=true&w=majority
CORS_ORIGINS=https://your-staging-app.vercel.app,http://localhost:3000

# Security & Signing (required when NODE_ENV=production)
JWT_ACCESS_SECRET=<random-64-char-hex>
JWT_REFRESH_SECRET=<random-64-char-hex>
ED25519_KEY_ID=naffs-k1
ED25519_PRIVATE_KEY=<from pnpm codegen:keys>
ED25519_PUBLIC_KEY=<from pnpm codegen:keys>

# Cloudinary (Images)
CLOUDINARY_CLOUD_NAME=<your-cloud-name>
CLOUDINARY_API_KEY=<your-api-key>
CLOUDINARY_API_SECRET=<your-api-secret>

# Backblaze B2 (MP3 Sermon Audio via S3-compatible driver)
MEDIA_STORAGE_DRIVER=s3
MEDIA_AUDIO_MAX_BYTES=83886080
MEDIA_S3_ENDPOINT=https://s3.<your-region>.backblazeb2.com
MEDIA_S3_REGION=<your-region>
MEDIA_S3_BUCKET=naffs-media-staging
MEDIA_S3_ACCESS_KEY_ID=<scoped-keyID>
MEDIA_S3_SECRET_ACCESS_KEY=<scoped-applicationKey>
MEDIA_S3_PUBLIC_BASE_URL=
MEDIA_S3_FORCE_PATH_STYLE=false
```

**Notes on specific variables:**
- `MEDIA_S3_ENDPOINT` **must** include `https://` (`apps/api/src/config/env.ts` validates it as a URL).
- Leave `MEDIA_S3_PUBLIC_BASE_URL` blank for private B2 buckets (the API automatically switches to 15-minute presigned GET redirects). Only populate it if you have a public bucket or Cloudflare custom CDN domain pointing at the bucket (e.g., `https://media.naffs.org.ng`).
- Keep `MEDIA_S3_FORCE_PATH_STYLE=false` unless your bucket name contains dots or a proxy requires path-style URLs (`https://s3.<region>.backblazeb2.com/<bucket>/<key>`).
- **Testing B2 from local dev first:** You can set `NODE_ENV=development` and plug the exact B2 + Cloudinary values into `apps/api/.env` (and `NEXT_PUBLIC_CLOUDINARY_CLOUD_NAME` into `apps/web/.env.local`) to test the real B2 flow from `http://localhost:3000` before deploying to Render/Vercel.

### 4.2 Web (`apps/web/.env.local` locally or Vercel Environment Variables)

```env
NEXT_PUBLIC_APP_URL=https://your-staging-app.vercel.app
API_INTERNAL_URL=https://your-staging-api.onrender.com
NEXT_PUBLIC_ED25519_KEY_ID=naffs-k1
NEXT_PUBLIC_ED25519_PUBLIC_KEY=<matching-public-key>
NEXT_PUBLIC_CLOUDINARY_CLOUD_NAME=<your-cloud-name>
```

> All `/api/v1/*` requests and `/api/revalidate` calls proxy through `API_INTERNAL_URL` so `__Host-` admin cookies remain first-party across `*.vercel.app` and `*.onrender.com`.

---

## 5. Prepare Media & Accounts for Staging Testing

### 5.1 Ensure Admin Test Accounts Exist

Seed the database (if fresh staging DB) and make sure you have an admin account with media publishing rights (`national_super_admin` or `content_editor`):

```bash
pnpm --filter @naffs/api seed:states
pnpm --filter @naffs/api seed:admin
```

For RBAC verification, optionally create a second test user with role **`event_manager`** (which has `media:write` to upload and save drafts, but **not** `media:publish`).

### 5.2 Prepare Sample MP3 Audio Files

NaFFS standardizes sermon audio as **MP3 (`audio/mpeg`)** with a default limit of **80 MB** (`MEDIA_AUDIO_MAX_BYTES=83886080`). Speech encoded at **64–96 kbps mono** keeps a 1-hour sermon between ~29 MB and ~43 MB.

If you have `ffmpeg` installed, generate or transcode clean staging test files:

```bash
# 1. Convert an existing sermon recording to recommended NaFFS standard (64 kbps mono MP3)
ffmpeg -i raw-sermon.wav -vn -ac 1 -ar 44100 -b:a 64k -write_xing 1 staging-sermon-64k.mp3

# 2. Generate a quick 3-minute synthetic MP3 (~1.4 MB) for fast upload/seek testing
ffmpeg -f lavfi -i "sine=frequency=440:duration=180" -ac 1 -b:a 64k staging-test-3min.mp3
```

Prepare four test files for a thorough staging run:
1. **Small valid MP3 (1–5 MB, 2–5 min):** Fast iteration for upload, play, seek, download, and delete.
2. **Realistic sermon MP3 (25–45 MB, 45–60 min):** Verifies XHR progress bar, large direct-to-B2 upload, and mid-track Range seeking over slower connections.
3. **Oversized file (> 80 MB `.mp3`):** Verifies client/API `413 AUDIO_FILE_TOO_LARGE` rejection.
4. **Non-MP3 file (e.g., `.wav` or `.txt`):** Verifies client-side MP3 format rejection.

### 5.3 Prepare Sample Gallery & Cover Images

- You can reuse existing web-ready images already in this repo under `apps/web/public/images/` (`hero/`, `gallery/`, `sermon/`).
- Also include 2–3 **large DSLR/phone originals (> 3.5 MB or > 2200 px wide)** to verify that the **Bulk Album Photo Manager** automatically downscales them in the browser to ≤ 2000 px WebP/JPEG before uploading to Cloudinary.

---

## 6. End-to-End Staging Verification Checklist

Work through each step in order after deploying (or restarting local servers with the staging `.env`).

### Step 1 — Verify Active Storage Drivers

1. Sign in to `/admin/login` and open **`/admin/media`**.
2. Inspect the **Storage Drivers Strip** at the top of the page:
   - **Audio Storage:** `S3 / R2 / B2 Cloud (Presigned PUT)` · `Max MP3: 80 MB`
   - **Images:** `Cloudinary CDN (f_auto,q_auto)`
3. *(Optional API check)* With your admin session cookie, `GET /api/v1/admin/media/storage-status` should return:
   ```json
   {
     "audioDriver": "s3",
     "audioMaxBytes": 83886080,
     "s3PublicBaseConfigured": false,
     "cloudinaryConfigured": true,
     "localImageFallbackEnabled": false
   }
   ```

### Step 2 — Upload & Publish a Sermon (B2 + Cloudinary)

1. In `/admin/media` → **Sermons & Audio** tab:
   - Enter Title, Speaker, Date, Event Label (e.g., `GSC 2026`), Series, Summary, and Tags.
   - Upload a **Cover Image** — confirm the `Public URL` field populates with `naffs/sermons/...` (a Cloudinary public ID, not `/api/v1/public/media/local-images/...`).
   - Upload your test **MP3** — confirm:
     - Progress bar smoothly advances to 100%.
     - Duration auto-populates from browser metadata.
     - Success banner reads `... via S3/R2 Cloud. Save the sermon to publish.`
   - Check **Allow Download** and **Featured**, set Status to **Published**, and click **Save**.
2. Open the **Backblaze B2 Console → Browse Files → `naffs-media-staging`** and verify the object exists under `sermons/YYYY-MM/<slug>-<hex>.mp3`.
3. Open **Cloudinary Media Library → `naffs/sermons`** and verify the cover image exists.

### Step 3 — Verify Public Streaming, HTTP 206 Seeking & Downloads

1. Open **`/media`** and **`/media/sermons/<slug>`** in a normal browser tab with DevTools **Network** tab open.
2. Click **Play** on the sermon:
   - Confirm `GET /api/v1/public/media/sermons/<slug>/stream` responds **`302 Found`** pointing to `https://<bucket>.s3.<region>.backblazeb2.com/...` with `X-Amz-Signature=...`.
   - Confirm the followed B2 request responds **`206 Partial Content`** with `Accept-Ranges: bytes` and `Content-Range`.
   - Scrub forward to the middle/end of the audio and verify playback resumes quickly without re-downloading from byte 0.
   - Navigate from `/media` → `/media/sermons/<slug>` → `/` and confirm the **Sticky Audio Player Bar** continues playing uninterrupted.
3. Click **Download MP3** and verify the browser downloads `<slug>.mp3` as an attachment (instead of opening in-tab).
4. Command-line verification (replace `<APP_URL>` and `<slug>`):

```bash
# 1. Confirm stream endpoint redirects (302) to B2 presigned URL
curl -I "https://<APP_URL>/api/v1/public/media/sermons/<slug>/stream"

# 2. Follow redirect with a byte-range request and confirm 206 Partial Content
curl -i -L -H "Range: bytes=0-1023" -o /dev/null \
  "https://<APP_URL>/api/v1/public/media/sermons/<slug>/stream"

# 3. Confirm download endpoint redirects to presigned URL with attachment disposition
curl -I "https://<APP_URL>/api/v1/public/media/sermons/<slug>/download"
```

5. **Test Download Toggle:** Edit the sermon in `/admin/media`, uncheck **Allow Download**, save, and confirm `GET /api/v1/public/media/sermons/<slug>/download` returns **`403`** (`DOWNLOAD_DISABLED`).

### Step 4 — Verify Gallery Albums, Bulk Upload & Sections

1. In `/admin/media` → **Gallery Albums** tab, create a published album with sections (e.g., `Day 1 Morning`, `Day 1 Night`).
2. Select the album and use the **Bulk Photo Uploader** to drag-and-drop 4–6 images (including at least one > 3.5 MB original):
   - Confirm oversized images show optimization/compression savings before upload.
   - Assign photos to sections, mark 2–3 photos as **Featured in Home Gallery**, and save.
3. Visit **`/media/albums/<slug>`** and **`/`** (homepage):
   - Verify images load from `https://res.cloudinary.com/<cloud>/image/upload/f_auto,q_auto,...`.
   - Verify section filter pills and the photo lightbox work.
   - Verify the homepage **Gallery** and **Sermons** sections reflect the newly published staging media (confirms `/api/revalidate` worked).

### Step 5 — Verify Highlights

1. In `/admin/media` → **Highlights** tab, create and publish at least one `photo_spotlight` or `video_clip` highlight marked **Featured**.
2. Confirm it appears on `/media` and homepage highlights strips.

### Step 6 — Verify B2 Object Cleanup & RBAC

1. **Replace & Delete Cleanup:**
   - Upload a second MP3 to a test sermon and save → confirm the previous MP3 key disappears from B2.
   - Delete a disposable test sermon → confirm its MP3 object is deleted from B2.
2. **RBAC Guardrail (optional):**
   - Sign in as an `event_manager` test account, confirm uploads work, and verify new sermons save as **`draft`** (publishing requires `media:publish`).

---

## 7. Troubleshooting Common Staging Issues

| Symptom | Likely Cause | Fix |
| :--- | :--- | :--- |
| `Network error during audio upload. Check CORS/connectivity and retry.` | B2 bucket is missing an S3 CORS rule allowing `PUT` (`s3_put`) for the active frontend origin. | Re-run Step 2.4 ensuring exact origin match (scheme + host + port, no trailing slash) and **S3 Compatible API** enabled. |
| `Audio upload failed (HTTP 403)` / `SignatureDoesNotMatch` from B2 | `MEDIA_S3_REGION` is still set to `auto`, or `MEDIA_S3_ACCESS_KEY_ID` / `MEDIA_S3_SECRET_ACCESS_KEY` is wrong or read-only. | Set `MEDIA_S3_REGION` to the exact region in your B2 endpoint (e.g., `us-west-004`) and verify the key has **Read and Write** access to the bucket. |
| API crashes on boot: `MEDIA_S3_ENDPOINT: Invalid url` | Endpoint was pasted without protocol (`s3.us-west-004.backblazeb2.com`). | Prefix with `https://` → `https://s3.us-west-004.backblazeb2.com`. |
| Browser TLS error (`ERR_CERT_COMMON_NAME_INVALID`) during B2 upload | Bucket name contains dots (`.`) while `MEDIA_S3_FORCE_PATH_STYLE=false`. | Rename/recreate bucket using hyphens only (recommended), or set `MEDIA_S3_FORCE_PATH_STYLE=true`. |
| `/admin/media` shows `Local Dev Image Fallback` or uploaded images 404 after Render restart | One or more of `CLOUDINARY_CLOUD_NAME`, `CLOUDINARY_API_KEY`, `CLOUDINARY_API_SECRET` is missing on the API. | Set all three Cloudinary variables on Render and restart the API service. |
| Images upload to Cloudinary cleanly but show broken URLs (`/naffs/...`) on the website | `NEXT_PUBLIC_CLOUDINARY_CLOUD_NAME` is missing on `apps/web` (Vercel). | Add `NEXT_PUBLIC_CLOUDINARY_CLOUD_NAME` in Vercel and **redeploy** (build-time variable). |
| Public `/media` page doesn't show newly published items immediately | `API_INTERNAL_URL` on `apps/web` is unreachable from Vercel or pointing to localhost. | Verify `API_INTERNAL_URL` points to the live Render API URL so `POST /api/revalidate` succeeds. |
| Deleted test MP3s still consume Backblaze B2 storage | Default B2 lifecycle preserves hidden prior versions. | Set Bucket Lifecycle Settings to **Keep only the last version of the file** (Step 2.2). |
