# Biltronix Automotive (React Frontend)

Served directly by **Cloudflare Workers Static Assets** alongside the `/api/*` Worker (`../worker/index.js`) on the same origin.

## Environment Variables
Copy `.env.example` to `.env` if needed:
- `VITE_API_BASE_URL` (default: `/api` — same-origin Cloudflare Worker API)
- `VITE_SITE_URL` (optional: your live Cloudflare domain to emit build-time `sitemap.xml`, `robots.txt`, and canonical URLs)

## Commands
- `npm run dev` — start Vite dev server
- `npm run build` — build production bundle to `dist/`
