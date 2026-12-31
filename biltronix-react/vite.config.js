import fs from 'node:fs';
import path from 'node:path';
import { defineConfig } from 'vite';

function escapeXml(value) {
  return String(value || '')
    .replace(/&/g, '&amp;')
    .replace(/</g, '&lt;')
    .replace(/>/g, '&gt;')
    .replace(/"/g, '&quot;')
    .replace(/'/g, '&apos;');
}

function buildStaticSitemapXml(origin) {
  const lastmod = new Date().toISOString().split('T')[0];
  const entries = [
    {
      loc: `${origin}/`,
      changefreq: 'weekly',
      priority: '1.0',
      images: [
        { loc: `${origin}/studio/hero-sedan.jpg`, title: 'Biltronix Automobile Specialist Workshop' },
        { loc: `${origin}/studio/ecu-bench.jpg`, title: 'ECU & TCU Cloning and Programming Bench' },
        { loc: `${origin}/studio/adas-calibration.jpg`, title: 'ADAS Radar & Camera Calibration' },
        { loc: `${origin}/studio/ev-battery.jpg`, title: 'Mild Hybrid & EV Battery Repair' },
      ],
    },
    {
      loc: `${origin}/sales`,
      changefreq: 'daily',
      priority: '0.9',
      images: [
        { loc: `${origin}/studio/store-showroom.jpg`, title: 'Biltronix Certified Luxury Vehicles Showroom' },
        { loc: `${origin}/studio/store-brakes.jpg`, title: 'VIN-Matched OEM Brake & Service Parts' },
        { loc: `${origin}/studio/carplay-ambient.jpg`, title: 'OEM Ambient Lighting & Wireless CarPlay Upgrades' },
      ],
    },
    {
      loc: `${origin}/inspection-app`,
      changefreq: 'weekly',
      priority: '0.85',
      images: [
        { loc: `${origin}/images/hero-repair-workshop.jpg`, title: 'Pre-Purchase Vehicle Inspection & PDF Reporting Portal' },
      ],
    },
    {
      loc: `${origin}/car-tips`,
      changefreq: 'weekly',
      priority: '0.8',
      images: [
        { loc: `${origin}/studio/engine-bay.jpg`, title: 'Automotive Maintenance Tips & Technical Guides' },
        { loc: `${origin}/studio/store-motor-oil.jpg`, title: 'Routine Oil, Filter & Vehicle Care Guides' },
      ],
    },
  ];

  const urlsXml = entries
    .map((entry) => {
      const imagesXml = entry.images
        .map(
          (img) =>
            `    <image:image>\n      <image:loc>${escapeXml(img.loc)}</image:loc>\n      <image:title>${escapeXml(img.title)}</image:title>\n    </image:image>`
        )
        .join('\n');
      return [
        '  <url>',
        `    <loc>${escapeXml(entry.loc)}</loc>`,
        `    <lastmod>${lastmod}</lastmod>`,
        `    <changefreq>${entry.changefreq}</changefreq>`,
        `    <priority>${entry.priority}</priority>`,
        imagesXml,
        '  </url>',
      ].join('\n');
    })
    .join('\n');

  return [
    '<?xml version="1.0" encoding="UTF-8"?>',
    '<urlset xmlns="http://www.sitemaps.org/schemas/sitemap/0.9" xmlns:image="http://www.google.com/schemas/sitemap-image/1.1">',
    urlsXml,
    '</urlset>',
    '',
  ].join('\n');
}

function cloudflareSeoPlugin() {
  const DEFAULT_SITE_URL = 'https://biltronix.com.ng';
  const envUrl = String(process.env.VITE_SITE_URL || process.env.APP_URL || '').trim().replace(/\/+$/, '');
  const isPreviewHost = /^https?:\/\/(?:localhost|127\.0\.0\.1|ais-(?:dev|pre)-[^/]+\.run\.app)/i.test(envUrl);
  const siteUrl = /^https?:\/\//i.test(envUrl) && !isPreviewHost ? envUrl : DEFAULT_SITE_URL;
  let resolvedOutDir = '';

  return {
    name: 'biltronix-cloudflare-seo',
    apply: 'build',
    configResolved(config) {
      resolvedOutDir = path.resolve(config.root, config.build.outDir);
    },
    transformIndexHtml(html) {
      if (!siteUrl) return html;
      let next = html
        .replaceAll('https://biltronix.com.ng', siteUrl)
        .replaceAll('content="/studio/hero-sedan.jpg"', `content="${siteUrl}/studio/hero-sedan.jpg"`);

      if (!/rel="canonical"/i.test(next)) {
        next = next.replace(
          '<!-- BILTRONIX_SEO_START -->',
          `<!-- BILTRONIX_SEO_START -->\n    <link rel="canonical" href="${siteUrl}/" />`
        );
      }
      if (!/property="og:url"/i.test(next)) {
        next = next.replace(
          '<!-- BILTRONIX_SEO_START -->',
          `<!-- BILTRONIX_SEO_START -->\n    <meta property="og:url" content="${siteUrl}/" />`
        );
      }
      return next;
    },
    closeBundle() {
      if (!siteUrl || !resolvedOutDir) return;
      fs.mkdirSync(resolvedOutDir, { recursive: true });
      fs.writeFileSync(
        path.join(resolvedOutDir, 'robots.txt'),
        [
          'User-agent: *',
          'Allow: /',
          'Allow: /sales',
          'Allow: /car-tips',
          'Allow: /inspection-app',
          'Disallow: /admin',
          'Disallow: /inspection-app/dashboard',
          'Disallow: /api/',
          '',
          `Sitemap: ${siteUrl}/sitemap.xml`,
          '',
        ].join('\n'),
        'utf8'
      );
      fs.writeFileSync(
        path.join(resolvedOutDir, 'sitemap.xml'),
        buildStaticSitemapXml(siteUrl),
        'utf8'
      );
      fs.writeFileSync(
        path.join(resolvedOutDir, 'llms.txt'),
        [
          '# Biltronix Automobile',
          '',
          '> Factory-grade automotive diagnostics, ECU/TCU cloning, Mild Hybrid & EV battery restoration, ADAS calibration, certified vehicle sales, VIN-matched OEM parts, and digital pre-purchase inspections in Nigeria.',
          '',
          '## Primary Pages',
          `- [Home & Workshop Services](${siteUrl}/): Full catalog of 11 specialized repair, calibration, and technical divisions.`,
          `- [Certified Vehicles & OEM Parts Store](${siteUrl}/sales): 150-point inspected luxury vehicles with downloadable diagnostic scan report PDFs, VIN-matched OEM car parts, and cabin upgrades.`,
          `- [Pre-Purchase Inspection Portal](${siteUrl}/inspection-app): 30-checkpoint vehicle inspection system with NHTSA factory VIN decoding and signed PDF reports.`,
          `- [Car Maintenance Tips & Technical Guides](${siteUrl}/car-tips): Workshop-authored maintenance, engine care, hybrid battery, and buying guides.`,
          '',
          '## Contact & Operating Hours',
          '- Email: biltronixtech@gmail.com',
          '- Phone / WhatsApp: +2347060882711 (https://wa.me/2347060882711)',
          '- Workshop Hours: Monday – Saturday, 9:00 AM – 6:00 PM WAT',
          '- Service Region: Nigeria (Lagos & Abuja)',
          '',
        ].join('\n'),
        'utf8'
      );
    },
  };
}

export default defineConfig({
  plugins: [cloudflareSeoPlugin()],
  server: {
    hmr: false,
    ws: false,
    allowedHosts: true,
  },
  build: {
    rollupOptions: {
      onwarn(warning, warn) {
        if (
          warning.code === 'MODULE_LEVEL_DIRECTIVE' &&
          typeof warning.message === 'string' &&
          warning.message.includes('"use client"')
        ) {
          return;
        }
        warn(warning);
      },
    },
  },
});
