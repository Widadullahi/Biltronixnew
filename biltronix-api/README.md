# Biltronix API

Production runs on **Cloudflare Workers + Cloudflare D1** (see `../worker/index.js` and `../d1/schema.sql`).

This `biltronix-api` package provides:
- `src/seo.js` — shared SEO metadata, Schema.org JSON-LD, `robots.txt`, `sitemap.xml`, and `llms.txt` builders used by both the Cloudflare Worker and local preview server.
- `src/server.js` + `src/store.js` — local Node.js preview server with in-memory storage.

## Commands
- `npm run dev` — local preview API server
- `npm run start` — run local preview server
