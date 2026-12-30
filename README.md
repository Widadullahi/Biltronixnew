# Biltronix Automobile (100% Cloudflare)

Full-stack automotive diagnostics, workshop booking, pre-purchase inspection portal, certified vehicles showroom, and OEM parts store running entirely on **Cloudflare**:

- **Frontend**: `biltronix-react` (Vite + React + Tailwind) served via **Cloudflare Workers Static Assets** (`./dist`).
- **Backend API & Edge SEO**: `worker/index.js` serving `/api/*`, dynamic per-route SEO meta/JSON-LD, `/robots.txt`, `/sitemap.xml`, and `/llms.txt`.
- **Database**: **Cloudflare D1** (SQLite) using `d1/schema.sql`.
- **PDF & Image Storage**: **Cloudflare R2** (optional `MEDIA_BUCKET` binding; recommended for PDF scan reports up to 8 MB and offloaded photos).
- **OTP Email**: **Cloudflare Email Service** (native `send_email` binding via `env.EMAIL`, no third-party email provider needed).

## Deploy to Cloudflare

1. Install dependencies and build:
   ```sh
   npm install
   npm run build
   ```
2. Create your D1 database and paste its `database_id` into `wrangler.jsonc`:
   ```sh
   npx wrangler d1 create biltronix-db
   npm run cf:d1:init:remote
   ```
3. (Recommended) Create your R2 bucket for PDF scan reports & photos, then uncomment `r2_buckets` in `wrangler.jsonc`:
   ```sh
   npx wrangler r2 bucket create biltronix-media
   ```
4. (Optional for OTP emails) Onboard your domain in **Cloudflare Dashboard → Compute → Email Service → Email Sending**, set `EMAIL_FROM` in `wrangler.jsonc`, and uncomment `send_email`. (Sending to arbitrary external addresses requires the Workers Paid plan.)
5. Set required secrets on Cloudflare:
   ```sh
   npx wrangler secret put ADMIN_EMAIL
   npx wrangler secret put ADMIN_PASSWORD
   npx wrangler secret put JWT_SECRET
   ```
6. Deploy everything in one command:
   ```sh
   npm run cf:deploy
   ```

## Local Development

- `npm run dev` — runs the local preview server (`biltronix-api/src/server.js`) with an in-memory store.
- `npm run cf:d1:init:local` then `npm run cf:dev` — tests the real Cloudflare Worker + local D1 database via Wrangler.
