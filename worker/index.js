// Biltronix Automobile — Full-Stack Cloudflare Worker
// Serves Static Assets (dist/), API routes (/api/*) backed by Cloudflare D1 + optional R2,
// HTTP OTP email via Resend, and dynamic edge SEO (HTML meta/JSON-LD, robots.txt, sitemap.xml, llms.txt).

import {
  buildLlmsTxt,
  buildRobotsTxt,
  buildSitemapXml,
  getRouteSeoPayload,
  injectSeoIntoHtml,
} from '../biltronix-api/src/seo.js';

const encoder = new TextEncoder();
const decoder = new TextDecoder();

const VIN_REGEX = /^[A-HJ-NPR-Z0-9]{17}$/;
const ALLOWED_VERDICTS = new Set(['Excellent', 'Good', 'Fair', 'Poor', 'Pending']);
const ALLOWED_CHECK_STATUSES = new Set(['Good', 'Needs Attention', 'Poor']);
const ALLOWED_VIN_MATCH_STATUSES = new Set([
  'Not Checked',
  'Matches Physical Vehicle',
  'Minor Discrepancy (Repaint / Trim)',
  'Major Discrepancy (Spec / Swap)',
]);
const ALLOWED_IMAGE_MIMES = new Set(['image/jpeg', 'image/jpg', 'image/png', 'image/webp', 'image/gif']);
const RASTER_IMAGE_DATA_URL_REGEX = /^data:image\/(?:jpeg|jpg|png|webp|gif);base64,/i;
const EMAIL_REGEX = /^[^\s@]+@[^\s@]+\.[^\s@]{2,}$/;
const BLOCKED_PROBE_REGEX = /(?:^|\/)(?:\.env|\.git|\.htaccess|\.htpasswd|wp-admin|wp-login\.php|wp-content|xmlrpc\.php|phpmyadmin|adminer|config\.php|server-status|actuator)(?:\/|$|\?)|\.(?:sql|bak|old|swp|ini)$/i;
const MAX_SCAN_PDF_BYTES = 8 * 1024 * 1024; // 8 MB with R2
const MAX_D1_INLINE_PDF_BYTES = 650 * 1024; // Safe ceiling under D1's 1 MB row limit when R2 isn't bound
const MAX_SMALL_JSON_BYTES = 64 * 1024; // 64 KB cap for auth, booking & OTP routes
const MAX_UPLOAD_JSON_BYTES = 18 * 1024 * 1024; // 18 MB cap for stock/inspection media & PDF uploads
const SAFE_MEDIA_KEY_REGEX = /^(images|reports)\/[a-zA-Z0-9_-]+(?:\.[a-zA-Z0-9]+)?$/;

const BASE_SECURITY_HEADERS = {
  'Strict-Transport-Security': 'max-age=31536000; includeSubDomains; preload',
  'X-Content-Type-Options': 'nosniff',
  'Referrer-Policy': 'strict-origin-when-cross-origin',
  'X-Frame-Options': 'DENY',
  'Cross-Origin-Opener-Policy': 'same-origin',
  'Cross-Origin-Resource-Policy': 'same-origin',
  'Permissions-Policy': 'camera=(self), microphone=(), geolocation=(), payment=()',
};

const HTML_CSP =
  "default-src 'self'; base-uri 'self'; object-src 'none'; frame-ancestors 'none'; form-action 'self'; img-src 'self' data: blob: https:; font-src 'self' data: https://fonts.gstatic.com https://cdnjs.cloudflare.com; style-src 'self' 'unsafe-inline' https://fonts.googleapis.com https://cdnjs.cloudflare.com; script-src 'self'; connect-src 'self' https://vpic.nhtsa.dot.gov https://wa.me; worker-src 'self'; manifest-src 'self'; upgrade-insecure-requests";

const toInt = (v, fallback = 0) => {
  const n = Number.parseInt(String(v), 10);
  return Number.isFinite(n) ? n : fallback;
};
const safeString = (v) => String(v ?? '').trim();
const nowIso = () => new Date().toISOString();
const makeId = () => crypto.randomUUID();
const makeBookingCode = () => `BK-${randomIntRange(1000, 10000)}`;
const makeOrderCode = () => `OR-${randomIntRange(1000, 10000)}`;
const makeOtpCode = () => String(randomIntRange(100000, 1000000));

function randomIntRange(min, max) {
  const range = max - min;
  const buf = new Uint32Array(1);
  crypto.getRandomValues(buf);
  return min + (buf[0] % range);
}

function randomHex(byteLength) {
  const bytes = new Uint8Array(byteLength);
  crypto.getRandomValues(bytes);
  return Array.from(bytes, (b) => b.toString(16).padStart(2, '0')).join('');
}

function base64UrlEncodeBytes(bytes) {
  let binary = '';
  for (let i = 0; i < bytes.length; i += 1) {
    binary += String.fromCharCode(bytes[i]);
  }
  return btoa(binary).replace(/\+/g, '-').replace(/\//g, '_').replace(/=+$/g, '');
}

function base64UrlDecodeToBytes(str) {
  const padded = str.replace(/-/g, '+').replace(/_/g, '/') + '==='.slice((str.length + 3) % 4);
  const binary = atob(padded);
  const bytes = new Uint8Array(binary.length);
  for (let i = 0; i < binary.length; i += 1) {
    bytes[i] = binary.charCodeAt(i);
  }
  return bytes;
}

function base64ToBytes(b64) {
  const binary = atob(b64);
  const bytes = new Uint8Array(binary.length);
  for (let i = 0; i < binary.length; i += 1) {
    bytes[i] = binary.charCodeAt(i);
  }
  return bytes;
}

function bytesToBase64(bytes) {
  let binary = '';
  for (let i = 0; i < bytes.length; i += 1) {
    binary += String.fromCharCode(bytes[i]);
  }
  return btoa(binary);
}

function timingSafeEqualBytes(a, b) {
  if (a.length !== b.length) return false;
  let diff = 0;
  for (let i = 0; i < a.length; i += 1) {
    diff |= a[i] ^ b[i];
  }
  return diff === 0;
}

function timingSafeEqualString(a, b) {
  return timingSafeEqualBytes(encoder.encode(String(a)), encoder.encode(String(b)));
}

async function sha256Hex(value) {
  const digest = await crypto.subtle.digest('SHA-256', encoder.encode(String(value)));
  return Array.from(new Uint8Array(digest), (b) => b.toString(16).padStart(2, '0')).join('');
}

// Pure Web Crypto PBKDF2-SHA256 password hashing
const PBKDF2_ITERATIONS = 100000;

async function hashPassword(password) {
  const salt = new Uint8Array(16);
  crypto.getRandomValues(salt);
  const key = await crypto.subtle.importKey('raw', encoder.encode(password), 'PBKDF2', false, ['deriveBits']);
  const bits = await crypto.subtle.deriveBits(
    { name: 'PBKDF2', salt, iterations: PBKDF2_ITERATIONS, hash: 'SHA-256' },
    key,
    256
  );
  return `pbkdf2$${PBKDF2_ITERATIONS}$${bytesToBase64(salt)}$${bytesToBase64(new Uint8Array(bits))}`;
}

async function verifyPassword(password, storedHash) {
  const parts = String(storedHash || '').split('$');
  if (parts.length !== 4 || parts[0] !== 'pbkdf2') return false;
  const iterations = Number(parts[1]);
  if (!Number.isFinite(iterations) || iterations < 10000 || iterations > 500000) return false;
  try {
    const salt = base64ToBytes(parts[2]);
    const expected = base64ToBytes(parts[3]);
    const key = await crypto.subtle.importKey('raw', encoder.encode(password), 'PBKDF2', false, ['deriveBits']);
    const bits = await crypto.subtle.deriveBits(
      { name: 'PBKDF2', salt, iterations, hash: 'SHA-256' },
      key,
      expected.length * 8
    );
    return timingSafeEqualBytes(new Uint8Array(bits), expected);
  } catch {
    return false;
  }
}

// Pure Web Crypto HS256 JWT
function durationToSeconds(duration, fallbackSeconds) {
  const m = /^\s*(\d+)\s*([smhd])\s*$/i.exec(String(duration || ''));
  if (!m) return fallbackSeconds;
  const n = Number(m[1]);
  const mult = { s: 1, m: 60, h: 3600, d: 86400 };
  return n * (mult[m[2].toLowerCase()] || 86400);
}

async function importJwtKey(secret) {
  return crypto.subtle.importKey('raw', encoder.encode(secret), { name: 'HMAC', hash: 'SHA-256' }, false, [
    'sign',
    'verify',
  ]);
}

async function signJwt(payload, secret, expiresIn = '15m') {
  const nowSec = Math.floor(Date.now() / 1000);
  const exp = nowSec + durationToSeconds(expiresIn, 900);
  const headerB64 = base64UrlEncodeBytes(encoder.encode(JSON.stringify({ alg: 'HS256', typ: 'JWT' })));
  const payloadB64 = base64UrlEncodeBytes(encoder.encode(JSON.stringify({ ...payload, iat: nowSec, exp })));
  const signingInput = `${headerB64}.${payloadB64}`;
  const key = await importJwtKey(secret);
  const signature = await crypto.subtle.sign('HMAC', key, encoder.encode(signingInput));
  return `${signingInput}.${base64UrlEncodeBytes(new Uint8Array(signature))}`;
}

async function verifyJwt(token, secret) {
  const parts = String(token || '').split('.');
  if (parts.length !== 3) return null;
  const [headerB64, payloadB64, sigB64] = parts;
  try {
    const header = JSON.parse(decoder.decode(base64UrlDecodeToBytes(headerB64)));
    if (header?.alg !== 'HS256') return null;
    const key = await importJwtKey(secret);
    const sigBytes = base64UrlDecodeToBytes(sigB64);
    const valid = await crypto.subtle.verify('HMAC', key, sigBytes, encoder.encode(`${headerB64}.${payloadB64}`));
    if (!valid) return null;
    const payload = JSON.parse(decoder.decode(base64UrlDecodeToBytes(payloadB64)));
    if (typeof payload?.exp === 'number' && payload.exp <= Math.floor(Date.now() / 1000)) {
      return null;
    }
    return payload;
  } catch {
    return null;
  }
}

// CORS helpers
function isOriginAllowed(origin, request, env) {
  if (!origin) return true;
  let parsed;
  try {
    parsed = new URL(origin);
  } catch {
    return false;
  }
  const reqUrl = new URL(request.url);
  if (parsed.origin === reqUrl.origin) return true;

  const configured = String(env.API_CORS_ORIGINS || '')
    .split(',')
    .map((s) => s.trim())
    .filter(Boolean);
  if (env.APP_URL) configured.push(String(env.APP_URL).trim().replace(/\/+$/, ''));
  if (configured.includes(parsed.origin)) return true;

  const host = parsed.hostname.toLowerCase();
  if (host === 'localhost' || host === '127.0.0.1') return true;
  if (
    host.endsWith('.pages.dev') ||
    host.endsWith('.workers.dev') ||
    host.endsWith('.ai.studio') ||
    host.endsWith('.run.app')
  ) {
    return true;
  }
  return false;
}

function corsHeaders(request, env) {
  const origin = request.headers.get('Origin') || '';
  if (!origin || !isOriginAllowed(origin, request, env)) {
    return { Vary: 'Origin' };
  }
  return {
    'Access-Control-Allow-Origin': origin,
    'Access-Control-Allow-Credentials': 'true',
    'Access-Control-Allow-Methods': 'GET, POST, PUT, PATCH, DELETE, OPTIONS',
    'Access-Control-Allow-Headers': 'Content-Type, Authorization, X-Requested-With',
    Vary: 'Origin',
  };
}

function jsonResponse(data, status = 200, request = null, env = {}, extraHeaders = {}) {
  const headers = {
    'Content-Type': 'application/json; charset=utf-8',
    'Cache-Control': 'no-store, private',
    'X-Robots-Tag': 'noindex, nofollow, noarchive',
    ...BASE_SECURITY_HEADERS,
    ...(request ? corsHeaders(request, env) : {}),
    ...extraHeaders,
  };
  return new Response(JSON.stringify(data), { status, headers });
}

const errorResponse = (status, message, request, env, extraHeaders = {}) =>
  jsonResponse({ error: message }, status, request, env, extraHeaders);

function getClientIp(request) {
  return (
    safeString(request.headers.get('CF-Connecting-IP')) ||
    safeString(request.headers.get('X-Forwarded-For')).split(',')[0].trim() ||
    'unknown'
  ).slice(0, 80);
}

async function enforceRateLimit(env, bucket, keySuffix, maxHits, windowSeconds) {
  if (!env.DB) return { ok: true, retryAfter: 0 };
  const nowSec = Math.floor(Date.now() / 1000);
  const resetAt = nowSec + windowSeconds;
  const key = `${bucket}:${keySuffix}`.slice(0, 180);
  try {
    const existing = await env.DB.prepare('SELECT count, reset_at FROM rate_limits WHERE key = ?')
      .bind(key)
      .first();
    if (!existing || Number(existing.reset_at) <= nowSec) {
      await env.DB.prepare(
        `INSERT INTO rate_limits (key, count, reset_at) VALUES (?, 1, ?)
         ON CONFLICT(key) DO UPDATE SET count = 1, reset_at = excluded.reset_at`
      )
        .bind(key, resetAt)
        .run();
    } else if (Number(existing.count) >= maxHits) {
      return { ok: false, retryAfter: Math.max(1, Number(existing.reset_at) - nowSec) };
    } else {
      await env.DB.prepare('UPDATE rate_limits SET count = count + 1 WHERE key = ?').bind(key).run();
    }

    // Opportunistic cleanup of expired buckets (~1% of requests)
    if (randomIntRange(0, 100) === 0) {
      await env.DB.prepare('DELETE FROM rate_limits WHERE reset_at <= ?').bind(nowSec).run();
    }
    return { ok: true, retryAfter: 0 };
  } catch {
    // Fail open if rate_limits table has not been migrated yet
    return { ok: true, retryAfter: 0 };
  }
}

function rateLimitResponse(retryAfter, request, env) {
  return errorResponse(
    429,
    'Too many requests. Please wait a moment and try again.',
    request,
    env,
    { 'Retry-After': String(retryAfter || 60) }
  );
}

async function parseJsonBody(request, maxBytes = MAX_UPLOAD_JSON_BYTES) {
  const declaredLength = Number(request.headers.get('Content-Length') || 0);
  if (declaredLength > maxBytes) {
    return { ok: false, status: 413, error: 'Request payload is too large.' };
  }
  try {
    const text = await request.text();
    if (text.length > maxBytes) {
      return { ok: false, status: 413, error: 'Request payload is too large.' };
    }
    if (!text) return { ok: true, data: {} };
    const parsed = JSON.parse(text);
    if (!parsed || typeof parsed !== 'object' || Array.isArray(parsed)) {
      return { ok: false, status: 400, error: 'Invalid JSON payload.' };
    }
    return { ok: true, data: parsed };
  } catch {
    return { ok: false, status: 400, error: 'Invalid JSON payload.' };
  }
}

// Sanitizers & Validators
function parseJsonSafe(raw, fallback) {
  if (raw === null || raw === undefined || raw === '') return fallback;
  if (typeof raw === 'object') return raw;
  try {
    return JSON.parse(raw);
  } catch {
    return fallback;
  }
}

function sanitizeImageUrl(rawUrl) {
  const img = String(rawUrl || '').trim();
  if (!img) return '';
  if (RASTER_IMAGE_DATA_URL_REGEX.test(img)) {
    return img;
  }
  if (img.startsWith('https://') || img.startsWith('http://')) {
    try {
      const parsed = new URL(img);
      if (parsed.protocol === 'https:' || parsed.protocol === 'http:') return img;
    } catch {
      return '';
    }
  }
  if (img.startsWith('/') && !img.startsWith('//')) {
    return img;
  }
  return '';
}

function sanitizeInspectionImages(rawImages, maxItems = 10) {
  if (!Array.isArray(rawImages)) return [];
  return rawImages.slice(0, maxItems).map(sanitizeImageUrl).filter(Boolean);
}

function sanitizeVinSpecs(raw) {
  if (!raw || typeof raw !== 'object' || Array.isArray(raw)) return null;
  const vin = safeString(raw.vin).toUpperCase();
  if (!vin) return null;
  return {
    vin,
    make: safeString(raw.make),
    model: safeString(raw.model),
    year: safeString(raw.year),
    trim: safeString(raw.trim),
    bodyClass: safeString(raw.bodyClass),
    engine: safeString(raw.engine),
    fuelType: safeString(raw.fuelType),
    transmission: safeString(raw.transmission),
    driveType: safeString(raw.driveType),
    doors: safeString(raw.doors),
    plantCountry: safeString(raw.plantCountry),
    manufacturer: safeString(raw.manufacturer),
    airbags: safeString(raw.airbags),
    abs: safeString(raw.abs),
    errorText: safeString(raw.errorText),
    decodedAt: safeString(raw.decodedAt),
  };
}

function sanitizeInspectionChecklist(rawChecklist) {
  if (!Array.isArray(rawChecklist)) return [];
  return rawChecklist.slice(0, 60).map((item) => {
    const status = safeString(item?.status);
    return {
      section: safeString(item?.section),
      label: safeString(item?.label),
      status: ALLOWED_CHECK_STATUSES.has(status) ? status : 'Good',
      note: safeString(item?.note),
    };
  });
}

function sanitizePdfFileName(rawName, fallbackBase = 'scan-report') {
  const parts = String(rawName || '').split(/[\\/]/);
  const last = parts[parts.length - 1] || '';
  const cleanedBase = last
    .replace(/[\r\n"\\/:*?<>|]/g, '')
    .replace(/[^a-zA-Z0-9._ -]/g, '_')
    .trim();
  let cleaned = cleanedBase || `${fallbackBase}.pdf`;
  if (!cleaned.toLowerCase().endsWith('.pdf')) cleaned = `${cleaned}.pdf`;
  return cleaned.slice(0, 80);
}

function validatePdfDataUrl(rawDataUrl) {
  if (rawDataUrl === '' || rawDataUrl === null || rawDataUrl === undefined) {
    return { ok: true, empty: true, base64: '', bytes: null };
  }
  const str = String(rawDataUrl).trim();
  if (!str) return { ok: true, empty: true, base64: '', bytes: null };
  const prefix = 'data:application/pdf;base64,';
  if (!str.startsWith(prefix)) {
    return { ok: false, error: 'Scan report must be a valid PDF file.' };
  }
  const base64Part = str.slice(prefix.length).replace(/\s+/g, '');
  if (!base64Part || !/^[A-Za-z0-9+/=]+$/.test(base64Part)) {
    return { ok: false, error: 'Scan report PDF data is invalid.' };
  }
  const bytes = base64ToBytes(base64Part);
  if (bytes.length === 0 || bytes.length > MAX_SCAN_PDF_BYTES) {
    return { ok: false, error: 'Scan report PDF must be under 8 MB.' };
  }
  if (
    bytes.length < 5 ||
    bytes[0] !== 0x25 || // %
    bytes[1] !== 0x50 || // P
    bytes[2] !== 0x44 || // D
    bytes[3] !== 0x46 || // F
    bytes[4] !== 0x2d    // -
  ) {
    return { ok: false, error: 'Uploaded file is not a valid PDF document.' };
  }
  return { ok: true, empty: false, base64: base64Part, bytes, dataUrl: `${prefix}${base64Part}` };
}

// Optional R2 offloading for images & PDFs
async function maybeOffloadImageToR2(rawUrl, env) {
  const safe = sanitizeImageUrl(rawUrl);
  if (!safe || !safe.startsWith('data:image/') || !env.MEDIA_BUCKET) return safe;
  const match = /^data:(image\/[a-zA-Z0-9+.-]+);base64,(.+)$/.exec(safe.replace(/\s+/g, ''));
  if (!match) return safe;
  const mime = match[1].toLowerCase();
  if (!ALLOWED_IMAGE_MIMES.has(mime)) return '';
  try {
    const bytes = base64ToBytes(match[2]);
    const ext = mime === 'image/jpeg' ? 'jpg' : mime === 'image/png' ? 'png' : mime === 'image/webp' ? 'webp' : 'gif';
    const key = `images/${makeId()}.${ext}`;
    await env.MEDIA_BUCKET.put(key, bytes, {
      httpMetadata: { contentType: mime, cacheControl: 'public, max-age=31536000, immutable' },
    });
    return `/api/media/${key}`;
  } catch {
    return safe;
  }
}

async function maybeOffloadImagesToR2(urls, env, maxItems = 10) {
  const safeList = sanitizeInspectionImages(urls, maxItems);
  return Promise.all(safeList.map((u) => maybeOffloadImageToR2(u, env)));
}

// Row normalizers
const normalizeBooking = (row) => ({
  _id: row.id,
  id: row.booking_code || row.id,
  customer: row.customer || 'Unknown Customer',
  service: row.service || 'General Service',
  date: row.date || '',
  status: row.status || 'Pending',
});

const normalizeOrder = (row) => {
  const amountValue = Number(row.amount || 0);
  return {
    _id: row.id,
    id: row.order_code || row.id,
    item: row.item || 'Unknown Item',
    customer: row.customer || 'Unknown Customer',
    channel: row.channel || 'Website',
    amountValue,
    amountLabel: new Intl.NumberFormat('en-NG', {
      style: 'currency',
      currency: 'NGN',
      maximumFractionDigits: 0,
    }).format(amountValue),
  };
};

const normalizeStockItem = (row) => {
  const hasScanReport = Boolean(row.scan_report_r2_key || row.scan_report_data_url);
  const otherImages = parseJsonSafe(row.other_image_urls, []);
  const vinSpecs = parseJsonSafe(row.vin_specs, null);
  return {
    _id: row.id,
    name: row.name || 'Untitled Item',
    description: row.description || '',
    primaryImageUrl: row.primary_image_url || '',
    featureImageUrl: row.feature_image_url || '',
    otherImageUrls: Array.isArray(otherImages) ? otherImages : [],
    soldOut: Boolean(row.sold_out),
    category: row.category || 'car-parts',
    stock: toInt(row.stock),
    sold: toInt(row.sold),
    unitPrice: toInt(row.unit_price),
    offerPrice: toInt(row.offer_price),
    color: row.color || '',
    mileage: row.mileage || '',
    make: row.make || '',
    model: row.model || '',
    year: toInt(row.year),
    compatibleYears: row.compatible_years || '',
    partNumber: row.part_number || '',
    engineSpec: row.engine_spec || '',
    warranty: row.warranty || '',
    condition: row.condition || '',
    transmission: row.transmission || '',
    fuelType: row.fuel_type || '',
    vin: row.vin || '',
    vinSpecs: vinSpecs && typeof vinSpecs === 'object' ? vinSpecs : null,
    hasScanReport,
    scanReportFileName: hasScanReport ? row.scan_report_file_name || 'scan-report.pdf' : '',
    scanReportDownloadUrl: hasScanReport ? `/api/stock-items/${encodeURIComponent(row.id)}/scan-report` : '',
  };
};

const normalizeCarTip = (row) => ({
  _id: row.id,
  title: row.title || 'Untitled Tip',
  body: row.body || '',
  category: row.category || 'General',
  imageUrl: row.image_url || '',
  order: toInt(row.sort_order, 999),
});

const normalizeStoreHighlight = (row) => ({
  _id: row.id,
  title: row.title || 'Untitled Category',
  summary: row.summary || '',
  category: row.category || 'General',
  ctaLabel: row.cta_label || 'Browse Store',
  ctaHref: row.cta_href || '/sales',
  order: toInt(row.sort_order, 999),
});

const normalizeInspectorAccount = (row) => ({
  _id: row.id,
  fullName: row.full_name || '',
  email: row.email || '',
  phone: row.phone || '',
  companyName: row.company_name || '',
  companyAddress: row.company_address || '',
  signatureDataUrl: row.signature_data_url || '',
  companyLogoDataUrl: row.company_logo_data_url || '',
});

const normalizeInspectionReport = (row) => {
  const checklist = parseJsonSafe(row.checklist, []);
  const images = parseJsonSafe(row.images, []);
  const vinSpecs = parseJsonSafe(row.vin_specs, null);
  return {
    _id: row.id,
    accountId: String(row.account_id || ''),
    companyName: row.company_name || '',
    inspectorName: row.inspector_name || '',
    vehicleMake: row.vehicle_make || '',
    vehicleModel: row.vehicle_model || '',
    year: row.year || '',
    color: row.color || '',
    vehicleLabel: row.vehicle_label || '',
    vehicleRegNo: row.vehicle_reg_no || '',
    vin: row.vin || '',
    mileage: row.mileage || '',
    transmission: row.transmission || '',
    fuelType: row.fuel_type || '',
    inspectedAt: row.inspected_at || '',
    updatedAt: row.updated_at || '',
    checklist: Array.isArray(checklist) ? checklist : [],
    images: Array.isArray(images) ? images : [],
    overallVerdict: row.overall_verdict || 'Pending',
    recommendation: row.recommendation || '',
    vinSpecs: vinSpecs && typeof vinSpecs === 'object' ? vinSpecs : null,
    vinMatchStatus: row.vin_match_status || 'Not Checked',
    vinDiscrepancyNotes: row.vin_discrepancy_notes || '',
  };
};

// Refresh Token helpers
async function createRefreshToken(env, role, subjectId) {
  const token = randomHex(48);
  const id = makeId();
  const ts = nowIso();
  const ttlSec = durationToSeconds(env.REFRESH_TOKEN_EXPIRES_IN || '30d', 30 * 86400);
  const expiresAt = new Date(Date.now() + ttlSec * 1000).toISOString();
  const tokenHash = await sha256Hex(token);
  await env.DB.prepare(
    `INSERT INTO refresh_tokens (id, role, subject_id, token_hash, expires_at, revoked_at, replaced_by_id, created_at, updated_at)
     VALUES (?, ?, ?, ?, ?, '', '', ?, ?)`
  )
    .bind(id, role, String(subjectId), tokenHash, expiresAt, ts, ts)
    .run();
  return { id, token };
}

async function rotateRefreshToken(env, role, token) {
  const tokenHash = await sha256Hex(token);
  const existing = await env.DB.prepare(
    `SELECT * FROM refresh_tokens WHERE token_hash = ? AND role = ? LIMIT 1`
  )
    .bind(tokenHash, role)
    .first();
  if (!existing || existing.revoked_at || String(existing.expires_at || '') <= nowIso()) return null;
  const next = await createRefreshToken(env, role, existing.subject_id);
  await env.DB.prepare(`UPDATE refresh_tokens SET revoked_at = ?, replaced_by_id = ?, updated_at = ? WHERE id = ?`)
    .bind(nowIso(), next.id, nowIso(), existing.id)
    .run();
  return { subjectId: String(existing.subject_id), refreshToken: next.token };
}

async function revokeRefreshToken(env, role, token) {
  const tokenHash = await sha256Hex(token);
  await env.DB.prepare(
    `UPDATE refresh_tokens SET revoked_at = ?, updated_at = ? WHERE token_hash = ? AND role = ? AND revoked_at = ''`
  )
    .bind(nowIso(), nowIso(), tokenHash, role)
    .run();
}

async function revokeAllSubjectTokens(env, role, subjectId) {
  await env.DB.prepare(
    `UPDATE refresh_tokens SET revoked_at = ?, updated_at = ? WHERE role = ? AND subject_id = ? AND revoked_at = ''`
  )
    .bind(nowIso(), nowIso(), role, String(subjectId))
    .run();
}

// Auth helper
async function getAuth(request, env) {
  const header = request.headers.get('Authorization') || '';
  if (!header.startsWith('Bearer ')) return null;
  const secret = String(env.JWT_SECRET || '');
  if (!secret) return null;
  return verifyJwt(header.slice(7), secret);
}

// OTP Email via Cloudflare Email Service (native `send_email` binding: env.EMAIL)
async function sendOtpEmail(env, email, otp) {
  const fromEmail = safeString(env.EMAIL_FROM);
  if (!env.EMAIL || !fromEmail) return false;
  await env.EMAIL.send({
    from: { email: fromEmail, name: 'Biltronix Automobile' },
    to: [{ email }],
    subject: 'Biltronix Password Reset OTP',
    text: `Your Biltronix OTP is ${otp}. It expires in 15 minutes.`,
    html: `<p>Your Biltronix OTP is <strong>${otp}</strong>.</p><p>It expires in 15 minutes.</p>`,
  });
  return true;
}

function resolveOrigin(request, env) {
  const configured = safeString(env.APP_URL).replace(/\/+$/, '');
  if (configured && /^https?:\/\//i.test(configured)) return configured;
  return new URL(request.url).origin;
}

// Route handlers
async function handleApi(request, env, url) {
  const { pathname, searchParams } = url;
  const method = request.method.toUpperCase();

  if (method === 'OPTIONS') {
    return new Response(null, { status: 204, headers: corsHeaders(request, env) });
  }

  // Health
  if (pathname === '/api/health' && method === 'GET') {
    return jsonResponse(
      { ok: true, storage: env.DB ? 'cloudflare-d1' : 'unconfigured', media: env.MEDIA_BUCKET ? 'cloudflare-r2' : 'd1-inline' },
      200,
      request,
      env
    );
  }

  // R2 Media serving
  if (pathname.startsWith('/api/media/') && method === 'GET') {
    if (!env.MEDIA_BUCKET) return errorResponse(404, 'Media storage is not configured.', request, env);
    const key = decodeURIComponent(pathname.slice('/api/media/'.length));
    if (!SAFE_MEDIA_KEY_REGEX.test(key)) return errorResponse(400, 'Invalid media key.', request, env);
    const object = await env.MEDIA_BUCKET.get(key);
    if (!object) return errorResponse(404, 'Media not found.', request, env);
    const contentType = object.httpMetadata?.contentType || 'application/octet-stream';
    return new Response(object.body, {
      status: 200,
      headers: {
        'Content-Type': contentType,
        'Cache-Control': 'public, max-age=31536000, immutable',
        'X-Content-Type-Options': 'nosniff',
        ...corsHeaders(request, env),
      },
    });
  }

  if (!env.DB) {
    return errorResponse(500, 'Cloudflare D1 database binding (DB) is not configured.', request, env);
  }

  const jwtSecret = String(env.JWT_SECRET || '');
  const accessExpiresIn = String(env.ACCESS_TOKEN_EXPIRES_IN || '15m');

  const clientIp = getClientIp(request);

  // --- AUTH ---
  if (pathname === '/api/admin/login' && method === 'POST') {
    const rl = await enforceRateLimit(env, 'admin-login', clientIp, 12, 900);
    if (!rl.ok) return rateLimitResponse(rl.retryAfter, request, env);
    const parsed = await parseJsonBody(request, MAX_SMALL_JSON_BYTES);
    if (!parsed.ok) return errorResponse(parsed.status, parsed.error, request, env);
    const body = parsed.data;
    const email = safeString(body.email).toLowerCase();
    const password = String(body.password || '');
    const adminEmail = safeString(env.ADMIN_EMAIL).toLowerCase();
    const adminPassword = String(env.ADMIN_PASSWORD || '');
    if (!adminEmail || !adminPassword || !jwtSecret) {
      return errorResponse(500, 'Admin credentials or JWT_SECRET are not configured on Cloudflare.', request, env);
    }
    if (!timingSafeEqualString(email, adminEmail) || !timingSafeEqualString(password, adminPassword)) {
      return errorResponse(401, 'Invalid admin email or password.', request, env);
    }
    const refresh = await createRefreshToken(env, 'admin', adminEmail);
    const accessToken = await signJwt({ role: 'admin', email: adminEmail }, jwtSecret, accessExpiresIn);
    return jsonResponse({ success: true, accessToken, refreshToken: refresh.token }, 200, request, env);
  }

  if (pathname === '/api/auth/refresh' && method === 'POST') {
    const rl = await enforceRateLimit(env, 'auth-refresh', clientIp, 40, 900);
    if (!rl.ok) return rateLimitResponse(rl.retryAfter, request, env);
    if (!jwtSecret) return errorResponse(500, 'JWT_SECRET is not configured.', request, env);
    const parsed = await parseJsonBody(request, MAX_SMALL_JSON_BYTES);
    if (!parsed.ok) return errorResponse(parsed.status, parsed.error, request, env);
    const body = parsed.data;
    const role = safeString(body.role);
    const refreshToken = String(body.refreshToken || '');
    if (!['admin', 'inspector'].includes(role) || !refreshToken) {
      return errorResponse(400, 'Role and refresh token are required.', request, env);
    }
    const rotated = await rotateRefreshToken(env, role, refreshToken);
    if (!rotated) return errorResponse(401, 'Invalid or expired refresh token.', request, env);
    if (role === 'admin') {
      const adminEmail = safeString(env.ADMIN_EMAIL).toLowerCase();
      if (!adminEmail || !timingSafeEqualString(rotated.subjectId, adminEmail)) {
        return errorResponse(401, 'Invalid refresh subject.', request, env);
      }
      const accessToken = await signJwt({ role: 'admin', email: adminEmail }, jwtSecret, accessExpiresIn);
      return jsonResponse({ accessToken, refreshToken: rotated.refreshToken }, 200, request, env);
    }
    const account = await env.DB.prepare('SELECT * FROM inspector_accounts WHERE id = ? LIMIT 1')
      .bind(rotated.subjectId)
      .first();
    if (!account) return errorResponse(401, 'Inspector account not found.', request, env);
    const accessToken = await signJwt(
      { role: 'inspector', inspectorId: account.id, email: account.email },
      jwtSecret,
      accessExpiresIn
    );
    return jsonResponse({ accessToken, refreshToken: rotated.refreshToken }, 200, request, env);
  }

  if (pathname === '/api/auth/logout' && method === 'POST') {
    const parsed = await parseJsonBody(request, MAX_SMALL_JSON_BYTES);
    if (!parsed.ok) return errorResponse(parsed.status, parsed.error, request, env);
    const body = parsed.data;
    const role = safeString(body.role);
    const refreshToken = String(body.refreshToken || '');
    if (!['admin', 'inspector'].includes(role) || !refreshToken) {
      return errorResponse(400, 'Role and refresh token are required.', request, env);
    }
    await revokeRefreshToken(env, role, refreshToken);
    return jsonResponse({ success: true }, 200, request, env);
  }

  // --- DASHBOARD ---
  if (pathname === '/api/dashboard' && method === 'GET') {
    const auth = await getAuth(request, env);
    if (!auth) return errorResponse(401, 'Authorization token is required.', request, env);
    if (auth.role !== 'admin') return errorResponse(403, 'Access denied.', request, env);
    const [bookingsRes, ordersRes] = await Promise.all([
      env.DB.prepare('SELECT * FROM bookings ORDER BY created_at DESC LIMIT 150').all(),
      env.DB.prepare('SELECT * FROM orders ORDER BY created_at DESC LIMIT 150').all(),
    ]);
    return jsonResponse(
      {
        bookings: (bookingsRes.results || []).map(normalizeBooking),
        orders: (ordersRes.results || []).map(normalizeOrder),
        inventory: [],
      },
      200,
      request,
      env
    );
  }

  // --- CAR TIPS ---
  if (pathname === '/api/car-tips' && method === 'GET') {
    const rl = await enforceRateLimit(env, 'public-catalog', clientIp, 120, 60);
    if (!rl.ok) return rateLimitResponse(rl.retryAfter, request, env);
    const limit = Math.max(1, Math.min(200, toInt(searchParams.get('limit'), 6)));
    const { results } = await env.DB.prepare(
      'SELECT * FROM car_tips ORDER BY sort_order ASC, created_at DESC LIMIT ?'
    )
      .bind(limit)
      .all();
    return jsonResponse((results || []).map(normalizeCarTip), 200, request, env);
  }

  if (pathname === '/api/car-tips' && method === 'POST') {
    const auth = await getAuth(request, env);
    if (!auth) return errorResponse(401, 'Authorization token is required.', request, env);
    if (auth.role !== 'admin') return errorResponse(403, 'Access denied.', request, env);
    const parsed = await parseJsonBody(request, MAX_UPLOAD_JSON_BYTES);
    if (!parsed.ok) return errorResponse(parsed.status, parsed.error, request, env);
    const body = parsed.data;
    const title = safeString(body.title).slice(0, 160);
    const content = safeString(body.body).slice(0, 6000);
    if (!title || !content) return errorResponse(400, 'Tip title and content are required.', request, env);
    const id = makeId();
    const ts = nowIso();
    const imageUrl = await maybeOffloadImageToR2(body.imageUrl || '', env);
    const sortOrder = toInt(body.order, 999);
    const category = (safeString(body.category) || 'General').slice(0, 60);
    await env.DB.prepare(
      `INSERT INTO car_tips (id, title, body, category, image_url, sort_order, created_at, updated_at)
       VALUES (?, ?, ?, ?, ?, ?, ?, ?)`
    )
      .bind(id, title, content, category, imageUrl, sortOrder, ts, ts)
      .run();
    const row = await env.DB.prepare('SELECT * FROM car_tips WHERE id = ?').bind(id).first();
    return jsonResponse(normalizeCarTip(row), 201, request, env);
  }

  const tipMatch = /^\/api\/car-tips\/([^/]+)$/.exec(pathname);
  if (tipMatch && (method === 'PATCH' || method === 'DELETE')) {
    const auth = await getAuth(request, env);
    if (!auth) return errorResponse(401, 'Authorization token is required.', request, env);
    if (auth.role !== 'admin') return errorResponse(403, 'Access denied.', request, env);
    const id = decodeURIComponent(tipMatch[1]);
    if (method === 'DELETE') {
      await env.DB.prepare('DELETE FROM car_tips WHERE id = ?').bind(id).run();
      return jsonResponse({ deletedId: id }, 200, request, env);
    }
    const existing = await env.DB.prepare('SELECT * FROM car_tips WHERE id = ?').bind(id).first();
    if (!existing) return errorResponse(404, 'Tip not found.', request, env);
    const parsed = await parseJsonBody(request, MAX_UPLOAD_JSON_BYTES);
    if (!parsed.ok) return errorResponse(parsed.status, parsed.error, request, env);
    const body = parsed.data;
    const nextImage =
      body.imageUrl === undefined ? existing.image_url || '' : await maybeOffloadImageToR2(body.imageUrl || '', env);
    const nextOrder = Number.isFinite(Number(body.order)) ? toInt(body.order) : toInt(existing.sort_order, 999);
    await env.DB.prepare(
      `UPDATE car_tips SET title = ?, body = ?, category = ?, image_url = ?, sort_order = ?, updated_at = ? WHERE id = ?`
    )
      .bind(
        (safeString(body.title) || existing.title).slice(0, 160),
        (safeString(body.body) || existing.body).slice(0, 6000),
        (safeString(body.category) || existing.category).slice(0, 60),
        nextImage,
        nextOrder,
        nowIso(),
        id
      )
      .run();
    const updated = await env.DB.prepare('SELECT * FROM car_tips WHERE id = ?').bind(id).first();
    return jsonResponse(normalizeCarTip(updated), 200, request, env);
  }

  // --- STORE HIGHLIGHTS ---
  if (pathname === '/api/store-highlights' && method === 'GET') {
    const rl = await enforceRateLimit(env, 'public-catalog', clientIp, 120, 60);
    if (!rl.ok) return rateLimitResponse(rl.retryAfter, request, env);
    const limit = Math.max(1, Math.min(50, toInt(searchParams.get('limit'), 6)));
    const { results } = await env.DB.prepare(
      'SELECT * FROM store_highlights ORDER BY sort_order ASC, created_at DESC LIMIT ?'
    )
      .bind(limit)
      .all();
    return jsonResponse((results || []).map(normalizeStoreHighlight), 200, request, env);
  }

  // --- BOOKINGS & ORDERS ---
  if (pathname === '/api/bookings' && method === 'POST') {
    const rl = await enforceRateLimit(env, 'bookings', clientIp, 8, 600);
    if (!rl.ok) return rateLimitResponse(rl.retryAfter, request, env);
    const parsed = await parseJsonBody(request, MAX_SMALL_JSON_BYTES);
    if (!parsed.ok) return errorResponse(parsed.status, parsed.error, request, env);
    const body = parsed.data;
    const customer = safeString(body.customer).slice(0, 120);
    const service = safeString(body.service).slice(0, 160);
    const date = safeString(body.date).slice(0, 40);
    const email = safeString(body.email).toLowerCase().slice(0, 160);
    if (!customer || !service || !date) {
      return errorResponse(400, 'Customer name, service, and appointment date are required.', request, env);
    }
    if (email && !EMAIL_REGEX.test(email)) {
      return errorResponse(400, 'Please enter a valid email address.', request, env);
    }
    const id = makeId();
    const ts = nowIso();
    await env.DB.prepare(
      `INSERT INTO bookings (id, booking_code, customer, service, date, status, whatsapp_number, vehicle, email, note, created_at, updated_at)
       VALUES (?, ?, ?, ?, ?, 'Pending', ?, ?, ?, ?, ?, ?)`
    )
      .bind(
        id,
        makeBookingCode(),
        customer,
        service,
        date,
        safeString(body.whatsappNumber).slice(0, 40),
        safeString(body.vehicle).slice(0, 160),
        email,
        safeString(body.note).slice(0, 1200),
        ts,
        ts
      )
      .run();
    const row = await env.DB.prepare('SELECT * FROM bookings WHERE id = ?').bind(id).first();
    return jsonResponse(normalizeBooking(row), 201, request, env);
  }

  if (pathname === '/api/orders' && method === 'POST') {
    const auth = await getAuth(request, env);
    if (!auth) return errorResponse(401, 'Authorization token is required.', request, env);
    if (auth.role !== 'admin') return errorResponse(403, 'Access denied.', request, env);
    const parsed = await parseJsonBody(request, MAX_SMALL_JSON_BYTES);
    if (!parsed.ok) return errorResponse(parsed.status, parsed.error, request, env);
    const body = parsed.data;
    const item = safeString(body.item).slice(0, 200);
    const customer = safeString(body.customer).slice(0, 120);
    if (!item || !customer) return errorResponse(400, 'Item and customer are required.', request, env);
    const amount = Number(body.amount || 0);
    const id = makeId();
    const ts = nowIso();
    await env.DB.prepare(
      `INSERT INTO orders (id, order_code, item, customer, amount, channel, created_at, updated_at)
       VALUES (?, ?, ?, ?, ?, ?, ?, ?)`
    )
      .bind(id, makeOrderCode(), item, customer, Number.isFinite(amount) ? Math.max(0, amount) : 0, (safeString(body.channel) || 'Website').slice(0, 60), ts, ts)
      .run();
    const row = await env.DB.prepare('SELECT * FROM orders WHERE id = ?').bind(id).first();
    return jsonResponse(normalizeOrder(row), 201, request, env);
  }

  // --- STOCK ITEMS ---
  if (pathname === '/api/stock-items' && method === 'GET') {
    const rl = await enforceRateLimit(env, 'public-catalog', clientIp, 120, 60);
    if (!rl.ok) return rateLimitResponse(rl.retryAfter, request, env);
    const limit = Math.max(1, Math.min(500, toInt(searchParams.get('limit'), 300)));
    const { results } = await env.DB.prepare(
      'SELECT * FROM stock_items ORDER BY category ASC, name ASC LIMIT ?'
    )
      .bind(limit)
      .all();
    return jsonResponse((results || []).map(normalizeStockItem), 200, request, env);
  }

  if (pathname === '/api/stock-items' && method === 'POST') {
    const auth = await getAuth(request, env);
    if (!auth) return errorResponse(401, 'Authorization token is required.', request, env);
    if (auth.role !== 'admin') return errorResponse(403, 'Access denied.', request, env);
    const parsed = await parseJsonBody(request, MAX_UPLOAD_JSON_BYTES);
    if (!parsed.ok) return errorResponse(parsed.status, parsed.error, request, env);
    const body = parsed.data;
    const name = safeString(body.name).slice(0, 180);
    if (!name) return errorResponse(400, 'Item name is required.', request, env);
    const vin = safeString(body.vin).toUpperCase();
    if (vin && !VIN_REGEX.test(vin)) {
      return errorResponse(400, 'VIN must be exactly 17 characters and cannot contain I, O, or Q.', request, env);
    }

    const pdfCheck = validatePdfDataUrl(body.scanReportPdfDataUrl || '');
    if (!pdfCheck.ok) return errorResponse(400, pdfCheck.error, request, env);

    const id = makeId();
    const ts = nowIso();
    let pdfR2Key = '';
    let pdfDataUrl = '';
    let pdfFileName = '';

    if (!pdfCheck.empty) {
      pdfFileName = sanitizePdfFileName(
        body.scanReportFileName,
        `${name.replace(/[^a-zA-Z0-9]+/g, '-').toLowerCase()}-scan-report`
      );
      if (env.MEDIA_BUCKET) {
        pdfR2Key = `reports/${id}.pdf`;
        await env.MEDIA_BUCKET.put(pdfR2Key, pdfCheck.bytes, {
          httpMetadata: { contentType: 'application/pdf' },
        });
      } else if (pdfCheck.bytes.length <= MAX_D1_INLINE_PDF_BYTES) {
        pdfDataUrl = pdfCheck.dataUrl;
      } else {
        return errorResponse(
          413,
          'PDF exceeds 650 KB. Bind a Cloudflare R2 bucket as MEDIA_BUCKET to store PDFs up to 8 MB.',
          request,
          env
        );
      }
    }

    const [primaryImageUrl, featureImageUrl, otherImageUrls] = await Promise.all([
      maybeOffloadImageToR2(body.primaryImageUrl, env),
      maybeOffloadImageToR2(body.featureImageUrl, env),
      maybeOffloadImagesToR2(body.otherImageUrls, env, 10),
    ]);

    const vinSpecs = sanitizeVinSpecs(body.vinSpecs);

    await env.DB.prepare(
      `INSERT INTO stock_items (
        id, name, description, primary_image_url, feature_image_url, other_image_urls,
        sold_out, category, stock, sold, unit_price, offer_price, color, mileage,
        make, model, year, compatible_years, part_number, engine_spec, warranty,
        condition, transmission, fuel_type, vin, vin_specs,
        scan_report_r2_key, scan_report_data_url, scan_report_file_name,
        created_at, updated_at
      ) VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?)`
    )
      .bind(
        id,
        name,
        safeString(body.description),
        primaryImageUrl,
        featureImageUrl,
        JSON.stringify(otherImageUrls),
        body.soldOut ? 1 : 0,
        safeString(body.category) || 'car-parts',
        toInt(body.stock),
        toInt(body.sold),
        toInt(body.unitPrice),
        toInt(body.offerPrice),
        safeString(body.color),
        safeString(body.mileage),
        safeString(body.make),
        safeString(body.model),
        toInt(body.year),
        safeString(body.compatibleYears).slice(0, 60),
        safeString(body.partNumber).slice(0, 80),
        safeString(body.engineSpec).slice(0, 120),
        safeString(body.warranty).slice(0, 80),
        safeString(body.condition),
        safeString(body.transmission),
        safeString(body.fuelType),
        vin,
        vinSpecs ? JSON.stringify(vinSpecs) : null,
        pdfR2Key,
        pdfDataUrl,
        pdfFileName,
        ts,
        ts
      )
      .run();

    const row = await env.DB.prepare('SELECT * FROM stock_items WHERE id = ?').bind(id).first();
    return jsonResponse(normalizeStockItem(row), 201, request, env);
  }

  const scanReportMatch = /^\/api\/stock-items\/([^/]+)\/scan-report$/.exec(pathname);
  if (scanReportMatch && method === 'GET') {
    const rl = await enforceRateLimit(env, 'scan-report', clientIp, 30, 600);
    if (!rl.ok) return rateLimitResponse(rl.retryAfter, request, env);
    const id = decodeURIComponent(scanReportMatch[1]);
    const existing = await env.DB.prepare('SELECT * FROM stock_items WHERE id = ?').bind(id).first();
    if (!existing) return errorResponse(404, 'Scan report PDF not found for this listing.', request, env);
    const safeFileName = sanitizePdfFileName(
      existing.scan_report_file_name,
      `${safeString(existing.name || 'vehicle').replace(/[^a-zA-Z0-9]+/g, '-').toLowerCase()}-scan-report`
    );

    if (existing.scan_report_r2_key && env.MEDIA_BUCKET) {
      const obj = await env.MEDIA_BUCKET.get(existing.scan_report_r2_key);
      if (!obj) return errorResponse(404, 'Scan report PDF is unavailable.', request, env);
      return new Response(obj.body, {
        status: 200,
        headers: {
          'Content-Type': 'application/pdf',
          'Content-Disposition': `attachment; filename="${safeFileName}"`,
          'X-Content-Type-Options': 'nosniff',
          'Cache-Control': 'private, max-age=300',
          ...corsHeaders(request, env),
        },
      });
    }

    if (existing.scan_report_data_url) {
      const pdfCheck = validatePdfDataUrl(existing.scan_report_data_url);
      if (!pdfCheck.ok || pdfCheck.empty) {
        return errorResponse(404, 'Scan report PDF is unavailable.', request, env);
      }
      return new Response(pdfCheck.bytes, {
        status: 200,
        headers: {
          'Content-Type': 'application/pdf',
          'Content-Disposition': `attachment; filename="${safeFileName}"`,
          'X-Content-Type-Options': 'nosniff',
          'Cache-Control': 'private, max-age=300',
          ...corsHeaders(request, env),
        },
      });
    }

    return errorResponse(404, 'Scan report PDF not found for this listing.', request, env);
  }

  const soldStatusMatch = /^\/api\/stock-items\/([^/]+)\/sold-status$/.exec(pathname);
  if (soldStatusMatch && method === 'PATCH') {
    const auth = await getAuth(request, env);
    if (!auth) return errorResponse(401, 'Authorization token is required.', request, env);
    if (auth.role !== 'admin') return errorResponse(403, 'Access denied.', request, env);
    const id = decodeURIComponent(soldStatusMatch[1]);
    const existing = await env.DB.prepare('SELECT id FROM stock_items WHERE id = ?').bind(id).first();
    if (!existing) return errorResponse(404, 'Item not found.', request, env);
    const parsed = await parseJsonBody(request, MAX_SMALL_JSON_BYTES);
    if (!parsed.ok) return errorResponse(parsed.status, parsed.error, request, env);
    const body = parsed.data;
    await env.DB.prepare('UPDATE stock_items SET sold_out = ?, updated_at = ? WHERE id = ?')
      .bind(body.soldOut ? 1 : 0, nowIso(), id)
      .run();
    const updated = await env.DB.prepare('SELECT * FROM stock_items WHERE id = ?').bind(id).first();
    return jsonResponse(normalizeStockItem(updated), 200, request, env);
  }

  const stockMatch = /^\/api\/stock-items\/([^/]+)$/.exec(pathname);
  if (stockMatch && (method === 'PATCH' || method === 'DELETE')) {
    const auth = await getAuth(request, env);
    if (!auth) return errorResponse(401, 'Authorization token is required.', request, env);
    if (auth.role !== 'admin') return errorResponse(403, 'Access denied.', request, env);
    const id = decodeURIComponent(stockMatch[1]);
    const existing = await env.DB.prepare('SELECT * FROM stock_items WHERE id = ?').bind(id).first();

    if (method === 'DELETE') {
      if (existing?.scan_report_r2_key && env.MEDIA_BUCKET) {
        await env.MEDIA_BUCKET.delete(existing.scan_report_r2_key).catch(() => {});
      }
      await env.DB.prepare('DELETE FROM stock_items WHERE id = ?').bind(id).run();
      return jsonResponse({ deletedId: id }, 200, request, env);
    }

    if (!existing) return errorResponse(404, 'Item not found.', request, env);
    const parsed = await parseJsonBody(request, MAX_UPLOAD_JSON_BYTES);
    if (!parsed.ok) return errorResponse(parsed.status, parsed.error, request, env);
    const body = parsed.data;
    const nextVin = body.vin === undefined ? existing.vin || '' : safeString(body.vin).toUpperCase();
    if (nextVin && !VIN_REGEX.test(nextVin)) {
      return errorResponse(400, 'VIN must be exactly 17 characters and cannot contain I, O, or Q.', request, env);
    }

    let pdfR2Key = existing.scan_report_r2_key || '';
    let pdfDataUrl = existing.scan_report_data_url || '';
    let pdfFileName = existing.scan_report_file_name || '';

    if (body.removeScanReport === true) {
      if (pdfR2Key && env.MEDIA_BUCKET) await env.MEDIA_BUCKET.delete(pdfR2Key).catch(() => {});
      pdfR2Key = '';
      pdfDataUrl = '';
      pdfFileName = '';
    } else if (body.scanReportPdfDataUrl !== undefined) {
      const pdfCheck = validatePdfDataUrl(body.scanReportPdfDataUrl);
      if (!pdfCheck.ok) return errorResponse(400, pdfCheck.error, request, env);
      if (pdfCheck.empty) {
        if (pdfR2Key && env.MEDIA_BUCKET) await env.MEDIA_BUCKET.delete(pdfR2Key).catch(() => {});
        pdfR2Key = '';
        pdfDataUrl = '';
        pdfFileName = '';
      } else {
        pdfFileName = sanitizePdfFileName(body.scanReportFileName || pdfFileName, 'scan-report');
        if (env.MEDIA_BUCKET) {
          pdfR2Key = `reports/${id}.pdf`;
          pdfDataUrl = '';
          await env.MEDIA_BUCKET.put(pdfR2Key, pdfCheck.bytes, {
            httpMetadata: { contentType: 'application/pdf' },
          });
        } else if (pdfCheck.bytes.length <= MAX_D1_INLINE_PDF_BYTES) {
          pdfR2Key = '';
          pdfDataUrl = pdfCheck.dataUrl;
        } else {
          return errorResponse(
            413,
            'PDF exceeds 650 KB. Bind a Cloudflare R2 bucket as MEDIA_BUCKET to store PDFs up to 8 MB.',
            request,
            env
          );
        }
      }
    }

    const nextPrimary =
      body.primaryImageUrl === undefined
        ? existing.primary_image_url || ''
        : await maybeOffloadImageToR2(body.primaryImageUrl, env);
    const nextFeature =
      body.featureImageUrl === undefined
        ? existing.feature_image_url || ''
        : await maybeOffloadImageToR2(body.featureImageUrl, env);
    const nextOthers = Array.isArray(body.otherImageUrls)
      ? await maybeOffloadImagesToR2(body.otherImageUrls, env, 10)
      : parseJsonSafe(existing.other_image_urls, []);
    const nextVinSpecs =
      body.vinSpecs !== undefined ? sanitizeVinSpecs(body.vinSpecs) : parseJsonSafe(existing.vin_specs, null);

    await env.DB.prepare(
      `UPDATE stock_items SET
        name = ?, description = ?, primary_image_url = ?, feature_image_url = ?, other_image_urls = ?,
        sold_out = ?, stock = ?, sold = ?, unit_price = ?, offer_price = ?, color = ?, mileage = ?,
        make = ?, model = ?, year = ?, compatible_years = ?, part_number = ?, engine_spec = ?, warranty = ?,
        condition = ?, transmission = ?, fuel_type = ?, vin = ?, vin_specs = ?,
        scan_report_r2_key = ?, scan_report_data_url = ?, scan_report_file_name = ?,
        updated_at = ?
      WHERE id = ?`
    )
      .bind(
        safeString(body.name) || existing.name,
        body.description === undefined ? existing.description || '' : safeString(body.description),
        nextPrimary,
        nextFeature,
        JSON.stringify(Array.isArray(nextOthers) ? nextOthers : []),
        body.soldOut === undefined ? (existing.sold_out ? 1 : 0) : body.soldOut ? 1 : 0,
        body.stock === undefined ? toInt(existing.stock) : toInt(body.stock),
        body.sold === undefined ? toInt(existing.sold) : toInt(body.sold),
        body.unitPrice === undefined ? toInt(existing.unit_price) : toInt(body.unitPrice),
        body.offerPrice === undefined ? toInt(existing.offer_price) : toInt(body.offerPrice),
        body.color === undefined ? existing.color || '' : safeString(body.color),
        body.mileage === undefined ? existing.mileage || '' : safeString(body.mileage),
        body.make === undefined ? existing.make || '' : safeString(body.make),
        body.model === undefined ? existing.model || '' : safeString(body.model),
        body.year === undefined ? toInt(existing.year) : toInt(body.year),
        body.compatibleYears === undefined ? existing.compatible_years || '' : safeString(body.compatibleYears).slice(0, 60),
        body.partNumber === undefined ? existing.part_number || '' : safeString(body.partNumber).slice(0, 80),
        body.engineSpec === undefined ? existing.engine_spec || '' : safeString(body.engineSpec).slice(0, 120),
        body.warranty === undefined ? existing.warranty || '' : safeString(body.warranty).slice(0, 80),
        body.condition === undefined ? existing.condition || '' : safeString(body.condition),
        body.transmission === undefined ? existing.transmission || '' : safeString(body.transmission),
        body.fuelType === undefined ? existing.fuel_type || '' : safeString(body.fuelType),
        nextVin,
        nextVinSpecs ? JSON.stringify(nextVinSpecs) : null,
        pdfR2Key,
        pdfDataUrl,
        pdfFileName,
        nowIso(),
        id
      )
      .run();

    const updated = await env.DB.prepare('SELECT * FROM stock_items WHERE id = ?').bind(id).first();
    return jsonResponse(normalizeStockItem(updated), 200, request, env);
  }

  // --- INSPECTORS ---
  if (pathname === '/api/inspectors/register' && method === 'POST') {
    const rl = await enforceRateLimit(env, 'inspector-register', clientIp, 8, 900);
    if (!rl.ok) return rateLimitResponse(rl.retryAfter, request, env);
    if (!jwtSecret) return errorResponse(500, 'JWT_SECRET is not configured.', request, env);
    const parsed = await parseJsonBody(request, MAX_UPLOAD_JSON_BYTES);
    if (!parsed.ok) return errorResponse(parsed.status, parsed.error, request, env);
    const body = parsed.data;
    const fullName = safeString(body.fullName).slice(0, 120);
    const email = safeString(body.email).toLowerCase().slice(0, 160);
    const password = String(body.password || '');
    if (!fullName || !EMAIL_REGEX.test(email) || password.length < 6) {
      return errorResponse(400, 'Full name, valid email, and password (min 6 chars) are required.', request, env);
    }
    const existing = await env.DB.prepare('SELECT id FROM inspector_accounts WHERE email = ? LIMIT 1')
      .bind(email)
      .first();
    if (existing) return errorResponse(409, 'An account with this email already exists. Please log in instead.', request, env);

    const id = makeId();
    const ts = nowIso();
    const passwordHash = await hashPassword(password);
    const [sigUrl, logoUrl] = await Promise.all([
      maybeOffloadImageToR2(body.signatureDataUrl || '', env),
      maybeOffloadImageToR2(body.companyLogoDataUrl || '', env),
    ]);

    await env.DB.prepare(
      `INSERT INTO inspector_accounts (
        id, full_name, email, password_hash, phone, company_name, company_address,
        signature_data_url, company_logo_data_url, created_at, updated_at
      ) VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?)`
    )
      .bind(
        id,
        fullName,
        email,
        passwordHash,
        safeString(body.phone).slice(0, 40),
        safeString(body.companyName).slice(0, 140),
        safeString(body.companyAddress).slice(0, 260),
        sigUrl,
        logoUrl,
        ts,
        ts
      )
      .run();

    const row = await env.DB.prepare('SELECT * FROM inspector_accounts WHERE id = ?').bind(id).first();
    const account = normalizeInspectorAccount(row);
    const refresh = await createRefreshToken(env, 'inspector', account._id);
    const accessToken = await signJwt({ role: 'inspector', inspectorId: account._id, email: account.email }, jwtSecret, accessExpiresIn);
    return jsonResponse({ account, accessToken, refreshToken: refresh.token }, 201, request, env);
  }

  if (pathname === '/api/inspectors/login' && method === 'POST') {
    const rl = await enforceRateLimit(env, 'inspector-login', clientIp, 12, 900);
    if (!rl.ok) return rateLimitResponse(rl.retryAfter, request, env);
    if (!jwtSecret) return errorResponse(500, 'JWT_SECRET is not configured.', request, env);
    const parsed = await parseJsonBody(request, MAX_SMALL_JSON_BYTES);
    if (!parsed.ok) return errorResponse(parsed.status, parsed.error, request, env);
    const body = parsed.data;
    const email = safeString(body.email).toLowerCase().slice(0, 160);
    const password = String(body.password || '');
    if (!email || !password) return errorResponse(400, 'Email and password are required.', request, env);
    const row = await env.DB.prepare('SELECT * FROM inspector_accounts WHERE email = ? LIMIT 1').bind(email).first();
    if (!row || !(await verifyPassword(password, row.password_hash))) {
      return errorResponse(401, 'Invalid email or password.', request, env);
    }
    const account = normalizeInspectorAccount(row);
    const refresh = await createRefreshToken(env, 'inspector', account._id);
    const accessToken = await signJwt({ role: 'inspector', inspectorId: account._id, email: account.email }, jwtSecret, accessExpiresIn);
    return jsonResponse({ account, accessToken, refreshToken: refresh.token }, 200, request, env);
  }

  if (pathname === '/api/inspectors/password-reset/request' && method === 'POST') {
    const rlIp = await enforceRateLimit(env, 'otp-req-ip', clientIp, 6, 900);
    if (!rlIp.ok) return rateLimitResponse(rlIp.retryAfter, request, env);
    if (!jwtSecret) return errorResponse(500, 'JWT_SECRET is not configured.', request, env);
    const parsed = await parseJsonBody(request, MAX_SMALL_JSON_BYTES);
    if (!parsed.ok) return errorResponse(parsed.status, parsed.error, request, env);
    const body = parsed.data;
    const email = safeString(body.email).toLowerCase().slice(0, 160);
    if (!email || !EMAIL_REGEX.test(email)) return errorResponse(400, 'Valid email is required.', request, env);
    const rlEmail = await enforceRateLimit(env, 'otp-req-email', email, 4, 900);
    if (!rlEmail.ok) return rateLimitResponse(rlEmail.retryAfter, request, env);
    const account = await env.DB.prepare('SELECT id FROM inspector_accounts WHERE email = ? LIMIT 1').bind(email).first();
    let devOtp = '';
    if (account) {
      const otp = makeOtpCode();
      const otpHash = await sha256Hex(`${otp}:${jwtSecret}`);
      const ts = nowIso();
      const expiresAt = new Date(Date.now() + 15 * 60 * 1000).toISOString();
      await env.DB.prepare(
        `INSERT INTO password_reset_otps (id, email, otp_hash, expires_at, used_at, attempts, created_at, updated_at)
         VALUES (?, ?, ?, ?, '', 0, ?, ?)`
      )
        .bind(makeId(), email, otpHash, expiresAt, ts, ts)
        .run();
      const sent = await sendOtpEmail(env, email, otp);
      if (!sent && safeString(env.ENVIRONMENT) === 'development') devOtp = otp;
    }
    return jsonResponse(
      { success: true, message: 'If the email exists, an OTP has been sent.', ...(devOtp ? { devOtp } : {}) },
      200,
      request,
      env
    );
  }

  if (pathname === '/api/inspectors/password-reset/confirm' && method === 'POST') {
    const rl = await enforceRateLimit(env, 'otp-confirm', clientIp, 10, 900);
    if (!rl.ok) return rateLimitResponse(rl.retryAfter, request, env);
    if (!jwtSecret) return errorResponse(500, 'JWT_SECRET is not configured.', request, env);
    const parsed = await parseJsonBody(request, MAX_SMALL_JSON_BYTES);
    if (!parsed.ok) return errorResponse(parsed.status, parsed.error, request, env);
    const body = parsed.data;
    const email = safeString(body.email).toLowerCase().slice(0, 160);
    const otp = safeString(body.otp).slice(0, 12);
    const newPassword = String(body.newPassword || '');
    if (!email || !EMAIL_REGEX.test(email) || !otp || newPassword.length < 6) {
      return errorResponse(400, 'Email, OTP, and new password (min 6 chars) are required.', request, env);
    }
    const row = await env.DB.prepare(
      `SELECT * FROM password_reset_otps WHERE email = ? AND used_at = '' AND expires_at > ? ORDER BY created_at DESC LIMIT 1`
    )
      .bind(email, nowIso())
      .first();
    if (!row) return errorResponse(400, 'Invalid or expired OTP.', request, env);
    if (toInt(row.attempts) >= 5) return errorResponse(429, 'Too many OTP attempts. Request a new OTP.', request, env);
    const candidateHash = await sha256Hex(`${otp}:${jwtSecret}`);
    if (!timingSafeEqualString(candidateHash, row.otp_hash)) {
      await env.DB.prepare('UPDATE password_reset_otps SET attempts = attempts + 1, updated_at = ? WHERE id = ?')
        .bind(nowIso(), row.id)
        .run();
      return errorResponse(400, 'Invalid or expired OTP.', request, env);
    }
    const account = await env.DB.prepare('SELECT id FROM inspector_accounts WHERE email = ? LIMIT 1').bind(email).first();
    if (!account) return errorResponse(400, 'Invalid password reset request.', request, env);
    const nextHash = await hashPassword(newPassword);
    await env.DB.prepare('UPDATE inspector_accounts SET password_hash = ?, updated_at = ? WHERE id = ?')
      .bind(nextHash, nowIso(), account.id)
      .run();
    await env.DB.prepare('UPDATE password_reset_otps SET used_at = ?, updated_at = ? WHERE id = ?')
      .bind(nowIso(), nowIso(), row.id)
      .run();
    await revokeAllSubjectTokens(env, 'inspector', account.id);
    return jsonResponse({ success: true, message: 'Password reset successful. Please log in again.' }, 200, request, env);
  }

  const inspectorMatch = /^\/api\/inspectors\/([^/]+)$/.exec(pathname);
  if (inspectorMatch && method === 'PATCH') {
    const auth = await getAuth(request, env);
    if (!auth) return errorResponse(401, 'Authorization token is required.', request, env);
    const id = decodeURIComponent(inspectorMatch[1]);
    if (auth.role !== 'inspector' || id !== String(auth.inspectorId || '')) {
      return errorResponse(403, 'You can only update your own account.', request, env);
    }
    const existing = await env.DB.prepare('SELECT * FROM inspector_accounts WHERE id = ?').bind(id).first();
    if (!existing) return errorResponse(404, 'Account not found.', request, env);
    const parsed = await parseJsonBody(request, MAX_UPLOAD_JSON_BYTES);
    if (!parsed.ok) return errorResponse(parsed.status, parsed.error, request, env);
    const body = parsed.data;
    const email = safeString(body.email || existing.email).toLowerCase().slice(0, 160);
    if (!EMAIL_REGEX.test(email)) return errorResponse(400, 'Valid email is required.', request, env);
    const owner = await env.DB.prepare('SELECT id FROM inspector_accounts WHERE email = ? LIMIT 1').bind(email).first();
    if (owner && owner.id !== id) {
      return errorResponse(409, 'Email is already in use by another inspector account.', request, env);
    }
    const sigUrl =
      body.signatureDataUrl === undefined
        ? existing.signature_data_url || ''
        : await maybeOffloadImageToR2(body.signatureDataUrl || '', env);
    const logoUrl =
      body.companyLogoDataUrl === undefined
        ? existing.company_logo_data_url || ''
        : await maybeOffloadImageToR2(body.companyLogoDataUrl || '', env);

    await env.DB.prepare(
      `UPDATE inspector_accounts SET
        full_name = ?, email = ?, phone = ?, company_name = ?, company_address = ?,
        signature_data_url = ?, company_logo_data_url = ?, updated_at = ?
      WHERE id = ?`
    )
      .bind(
        safeString(body.fullName || existing.full_name),
        email,
        safeString(body.phone || existing.phone),
        safeString(body.companyName || existing.company_name),
        safeString(body.companyAddress || existing.company_address),
        sigUrl,
        logoUrl,
        nowIso(),
        id
      )
      .run();
    const updated = await env.DB.prepare('SELECT * FROM inspector_accounts WHERE id = ?').bind(id).first();
    return jsonResponse(normalizeInspectorAccount(updated), 200, request, env);
  }

  // --- VIN DECODE ---
  const vinMatch = /^\/api\/vin-decode\/([^/]+)$/.exec(pathname);
  if (vinMatch && method === 'GET') {
    const rl = await enforceRateLimit(env, 'vin-decode', clientIp, 30, 600);
    if (!rl.ok) return rateLimitResponse(rl.retryAfter, request, env);
    const auth = await getAuth(request, env);
    if (!auth) return errorResponse(401, 'Authorization token is required.', request, env);
    if (!['inspector', 'admin'].includes(auth.role)) return errorResponse(403, 'Access denied.', request, env);
    const vin = decodeURIComponent(vinMatch[1]).trim().toUpperCase();
    if (!VIN_REGEX.test(vin)) {
      return errorResponse(400, 'VIN must be exactly 17 characters and cannot contain I, O, or Q.', request, env);
    }
    try {
      const upstreamUrl = `https://vpic.nhtsa.dot.gov/api/vehicles/DecodeVinValuesExtended/${encodeURIComponent(vin)}?format=json`;
      const response = await fetch(upstreamUrl, {
        method: 'GET',
        headers: { Accept: 'application/json' },
        signal: AbortSignal.timeout(8000),
      });
      if (!response.ok) return errorResponse(502, 'Could not reach NHTSA VIN database right now.', request, env);
      const payload = await response.json();
      const raw = Array.isArray(payload?.Results) && payload.Results[0] ? payload.Results[0] : null;
      if (!raw) return errorResponse(404, 'No factory record returned for this VIN.', request, env);

      const cleanVal = (v) => {
        const s = safeString(v);
        if (!s || s.toLowerCase() === 'not applicable' || s === '0') return '';
        return s;
      };
      const displacement = cleanVal(raw.DisplacementL);
      const cylinders = cleanVal(raw.EngineCylinders);
      const engineConfig = cleanVal(raw.EngineConfiguration);
      const engineModel = cleanVal(raw.EngineModel);
      const turbo = cleanVal(raw.Turbo);
      const engineParts = [
        displacement ? `${Number(displacement).toFixed(1)}L` : '',
        cylinders ? `${cylinders}-Cyl` : '',
        engineConfig,
        turbo && turbo.toLowerCase() !== 'no' ? 'Turbo' : '',
        engineModel ? `(${engineModel})` : '',
      ].filter(Boolean);
      const airbagParts = [
        cleanVal(raw.AirBagLocFront) ? `Front: ${cleanVal(raw.AirBagLocFront)}` : '',
        cleanVal(raw.AirBagLocSide) ? `Side: ${cleanVal(raw.AirBagLocSide)}` : '',
        cleanVal(raw.AirBagLocCurtain) ? `Curtain: ${cleanVal(raw.AirBagLocCurtain)}` : '',
        cleanVal(raw.AirBagLocKnee) ? `Knee: ${cleanVal(raw.AirBagLocKnee)}` : '',
      ].filter(Boolean);
      const fuelPrimary = cleanVal(raw.FuelTypePrimary);
      const fuelSecondary = cleanVal(raw.FuelTypeSecondary);
      const electrification = cleanVal(raw.ElectrificationLevel);
      const fuelCombined =
        electrification && electrification.toLowerCase().includes('hybrid')
          ? 'Hybrid'
          : [fuelPrimary, fuelSecondary].filter(Boolean).join(' / ');
      const transmissionStyle = cleanVal(raw.TransmissionStyle);
      const transmissionSpeeds = cleanVal(raw.TransmissionSpeeds);
      const transmissionCombined = [transmissionSpeeds ? `${transmissionSpeeds}-Speed` : '', transmissionStyle]
        .filter(Boolean)
        .join(' ');
      const decoded = sanitizeVinSpecs({
        vin,
        make: cleanVal(raw.Make),
        model: cleanVal(raw.Model),
        year: cleanVal(raw.ModelYear),
        trim: [cleanVal(raw.Trim), cleanVal(raw.Series)].filter(Boolean).join(' '),
        bodyClass: cleanVal(raw.BodyClass),
        engine: engineParts.join(' '),
        fuelType: fuelCombined,
        transmission: transmissionCombined,
        driveType: cleanVal(raw.DriveType),
        doors: cleanVal(raw.Doors),
        plantCountry: [cleanVal(raw.PlantCity), cleanVal(raw.PlantCountry)].filter(Boolean).join(', '),
        manufacturer: cleanVal(raw.Manufacturer),
        airbags: airbagParts.join(' | '),
        abs: cleanVal(raw.ABS),
        errorText: cleanVal(raw.ErrorCode) && cleanVal(raw.ErrorCode) !== '0' ? cleanVal(raw.ErrorText) : '',
        decodedAt: nowIso(),
      });
      if (!decoded || (!decoded.make && !decoded.model && !decoded.year)) {
        return errorResponse(404, 'No matching vehicle specs found in the NHTSA database for this VIN.', request, env);
      }
      return jsonResponse(decoded, 200, request, env);
    } catch (err) {
      if (err && err.name === 'TimeoutError') {
        return errorResponse(504, 'NHTSA VIN lookup timed out. Please try again.', request, env);
      }
      return errorResponse(502, 'Could not decode VIN right now. Please try again.', request, env);
    }
  }

  // --- INSPECTION REPORTS ---
  if (pathname === '/api/inspection-reports' && method === 'GET') {
    const auth = await getAuth(request, env);
    if (!auth) return errorResponse(401, 'Authorization token is required.', request, env);
    if (auth.role !== 'inspector') return errorResponse(403, 'Access denied.', request, env);
    const accountId = String(searchParams.get('accountId') || '');
    if (!accountId) return errorResponse(400, 'accountId is required.', request, env);
    if (accountId !== String(auth.inspectorId || '')) {
      return errorResponse(403, 'You can only view your own reports.', request, env);
    }
    const { results } = await env.DB.prepare(
      'SELECT * FROM inspection_reports WHERE account_id = ? ORDER BY inspected_at DESC LIMIT 1000'
    )
      .bind(accountId)
      .all();
    return jsonResponse((results || []).map(normalizeInspectionReport), 200, request, env);
  }

  if (pathname === '/api/inspection-reports' && method === 'POST') {
    const auth = await getAuth(request, env);
    if (!auth) return errorResponse(401, 'Authorization token is required.', request, env);
    if (auth.role !== 'inspector') return errorResponse(403, 'Access denied.', request, env);
    const parsed = await parseJsonBody(request, MAX_UPLOAD_JSON_BYTES);
    if (!parsed.ok) return errorResponse(parsed.status, parsed.error, request, env);
    const body = parsed.data;
    const accountId = String(body.accountId || '');
    const inspectedAt = safeString(body.inspectedAt);
    if (!accountId || !inspectedAt) {
      return errorResponse(400, 'Account ID and inspection date are required.', request, env);
    }
    if (accountId !== String(auth.inspectorId || '')) {
      return errorResponse(403, 'You can only create reports for your account.', request, env);
    }
    const account = await env.DB.prepare('SELECT id, full_name, company_name FROM inspector_accounts WHERE id = ?')
      .bind(accountId)
      .first();
    if (!account) return errorResponse(404, 'Inspector account not found.', request, env);

    const requestedVerdict = safeString(body.overallVerdict);
    const overallVerdict = ALLOWED_VERDICTS.has(requestedVerdict) ? requestedVerdict : 'Pending';
    const requestedVinStatus = safeString(body.vinMatchStatus);
    const vinMatchStatus = ALLOWED_VIN_MATCH_STATUSES.has(requestedVinStatus) ? requestedVinStatus : 'Not Checked';
    const images = await maybeOffloadImagesToR2(body.images, env, 10);
    const vinSpecs = sanitizeVinSpecs(body.vinSpecs);
    const id = makeId();
    const ts = nowIso();

    await env.DB.prepare(
      `INSERT INTO inspection_reports (
        id, account_id, company_name, inspector_name, vehicle_make, vehicle_model, year, color,
        vehicle_label, vehicle_reg_no, vin, mileage, transmission, fuel_type, inspected_at,
        checklist, images, overall_verdict, recommendation, vin_specs, vin_match_status,
        vin_discrepancy_notes, created_at, updated_at
      ) VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?)`
    )
      .bind(
        id,
        accountId,
        safeString(body.companyName || account.company_name),
        safeString(body.inspectorName || account.full_name),
        safeString(body.vehicleMake),
        safeString(body.vehicleModel),
        safeString(body.year),
        safeString(body.color),
        safeString(body.vehicleLabel),
        safeString(body.vehicleRegNo),
        safeString(body.vin),
        safeString(body.mileage),
        safeString(body.transmission),
        safeString(body.fuelType),
        inspectedAt,
        JSON.stringify(sanitizeInspectionChecklist(body.checklist)),
        JSON.stringify(images),
        overallVerdict,
        safeString(body.recommendation),
        vinSpecs ? JSON.stringify(vinSpecs) : null,
        vinMatchStatus,
        safeString(body.vinDiscrepancyNotes),
        ts,
        ts
      )
      .run();

    const row = await env.DB.prepare('SELECT * FROM inspection_reports WHERE id = ?').bind(id).first();
    return jsonResponse(normalizeInspectionReport(row), 201, request, env);
  }

  const reportMatch = /^\/api\/inspection-reports\/([^/]+)$/.exec(pathname);
  if (reportMatch && method === 'PATCH') {
    const auth = await getAuth(request, env);
    if (!auth) return errorResponse(401, 'Authorization token is required.', request, env);
    if (auth.role !== 'inspector') return errorResponse(403, 'Access denied.', request, env);
    const id = decodeURIComponent(reportMatch[1]);
    const existing = await env.DB.prepare('SELECT * FROM inspection_reports WHERE id = ?').bind(id).first();
    if (!existing) return errorResponse(404, 'Inspection report not found.', request, env);
    if (String(existing.account_id || '') !== String(auth.inspectorId || '')) {
      return errorResponse(403, 'You can only edit your own inspection reports.', request, env);
    }
    const parsed = await parseJsonBody(request, MAX_UPLOAD_JSON_BYTES);
    if (!parsed.ok) return errorResponse(parsed.status, parsed.error, request, env);
    const body = parsed.data;
    const requestedVerdict = safeString(body.overallVerdict || existing.overall_verdict);
    const overallVerdict = ALLOWED_VERDICTS.has(requestedVerdict)
      ? requestedVerdict
      : existing.overall_verdict || 'Pending';
    const requestedVinStatus = safeString(body.vinMatchStatus ?? existing.vin_match_status);
    const vinMatchStatus = ALLOWED_VIN_MATCH_STATUSES.has(requestedVinStatus)
      ? requestedVinStatus
      : existing.vin_match_status || 'Not Checked';
    const nextChecklist = Array.isArray(body.checklist)
      ? sanitizeInspectionChecklist(body.checklist)
      : parseJsonSafe(existing.checklist, []);
    const nextImages = Array.isArray(body.images)
      ? await maybeOffloadImagesToR2(body.images, env, 10)
      : parseJsonSafe(existing.images, []);
    const nextVinSpecs =
      body.vinSpecs !== undefined ? sanitizeVinSpecs(body.vinSpecs) : parseJsonSafe(existing.vin_specs, null);

    await env.DB.prepare(
      `UPDATE inspection_reports SET
        company_name = ?, inspector_name = ?, vehicle_make = ?, vehicle_model = ?, year = ?, color = ?,
        vehicle_label = ?, vehicle_reg_no = ?, vin = ?, mileage = ?, transmission = ?, fuel_type = ?,
        checklist = ?, images = ?, overall_verdict = ?, recommendation = ?, vin_specs = ?,
        vin_match_status = ?, vin_discrepancy_notes = ?, updated_at = ?
      WHERE id = ?`
    )
      .bind(
        safeString(body.companyName ?? existing.company_name),
        safeString(body.inspectorName ?? existing.inspector_name),
        safeString(body.vehicleMake ?? existing.vehicle_make),
        safeString(body.vehicleModel ?? existing.vehicle_model),
        safeString(body.year ?? existing.year),
        safeString(body.color ?? existing.color),
        safeString(body.vehicleLabel ?? existing.vehicle_label),
        safeString(body.vehicleRegNo ?? existing.vehicle_reg_no),
        safeString(body.vin ?? existing.vin),
        safeString(body.mileage ?? existing.mileage),
        safeString(body.transmission ?? existing.transmission),
        safeString(body.fuelType ?? existing.fuel_type),
        JSON.stringify(nextChecklist),
        JSON.stringify(nextImages),
        overallVerdict,
        safeString(body.recommendation ?? existing.recommendation),
        nextVinSpecs ? JSON.stringify(nextVinSpecs) : null,
        vinMatchStatus,
        safeString(body.vinDiscrepancyNotes ?? existing.vin_discrepancy_notes),
        nowIso(),
        id
      )
      .run();

    const updated = await env.DB.prepare('SELECT * FROM inspection_reports WHERE id = ?').bind(id).first();
    return jsonResponse(normalizeInspectionReport(updated), 200, request, env);
  }

  return errorResponse(404, 'API route not found.', request, env);
}

// Edge SEO + Static Assets handler
export default {
  async fetch(request, env) {
    const url = new URL(request.url);
    const { pathname } = url;

    // 0. Block common automated scanner / exploit probe paths immediately at the edge
    if (BLOCKED_PROBE_REGEX.test(pathname)) {
      return new Response('Not found', {
        status: 404,
        headers: { 'Content-Type': 'text/plain; charset=utf-8', 'X-Robots-Tag': 'noindex, nofollow', ...BASE_SECURITY_HEADERS },
      });
    }

    // 1. Dynamic SEO endpoints
    if (pathname === '/robots.txt' && request.method === 'GET') {
      const origin = resolveOrigin(request, env);
      return new Response(buildRobotsTxt(origin), {
        status: 200,
        headers: { 'Content-Type': 'text/plain; charset=utf-8', 'Cache-Control': 'public, max-age=3600', ...BASE_SECURITY_HEADERS },
      });
    }
    if (pathname === '/sitemap.xml' && request.method === 'GET') {
      const origin = resolveOrigin(request, env);
      return new Response(buildSitemapXml(origin), {
        status: 200,
        headers: { 'Content-Type': 'application/xml; charset=utf-8', 'Cache-Control': 'public, max-age=3600', ...BASE_SECURITY_HEADERS },
      });
    }
    if (pathname === '/llms.txt' && request.method === 'GET') {
      const origin = resolveOrigin(request, env);
      return new Response(buildLlmsTxt(origin), {
        status: 200,
        headers: { 'Content-Type': 'text/markdown; charset=utf-8', 'Cache-Control': 'public, max-age=3600', ...BASE_SECURITY_HEADERS },
      });
    }

    // 2. API routes
    if (pathname.startsWith('/api/')) {
      try {
        return await handleApi(request, env, url);
      } catch {
        return errorResponse(500, 'Unexpected server error.', request, env);
      }
    }

    // 3. Static Assets (SPA fallback) with edge SEO injection & strict security headers on HTML responses
    const assetResponse = await env.ASSETS.fetch(request);
    const contentType = assetResponse.headers.get('content-type') || '';
    if (request.method === 'GET' && contentType.includes('text/html') && !pathname.startsWith('/assets/')) {
      try {
        const html = await assetResponse.text();
        const origin = resolveOrigin(request, env);
        const dynamicData = {};

        if (env.DB && (pathname === '/sales' || pathname === '/sales/')) {
          const { results } = await env.DB.prepare(
            'SELECT * FROM stock_items ORDER BY category ASC, name ASC LIMIT 60'
          )
            .all()
            .catch(() => ({ results: [] }));
          dynamicData.stockItems = (results || []).map(normalizeStockItem);
        } else if (env.DB && (pathname === '/car-tips' || pathname === '/car-tips/')) {
          const { results } = await env.DB.prepare(
            'SELECT * FROM car_tips ORDER BY sort_order ASC, created_at DESC LIMIT 40'
          )
            .all()
            .catch(() => ({ results: [] }));
          dynamicData.carTips = (results || []).map(normalizeCarTip);
        }

        const seo = getRouteSeoPayload(pathname, origin, dynamicData);
        const headers = new Headers(assetResponse.headers);
        Object.entries(BASE_SECURITY_HEADERS).forEach(([k, v]) => headers.set(k, v));
        headers.set('Content-Security-Policy', HTML_CSP);
        headers.set('Content-Type', 'text/html; charset=utf-8');
        if (seo.robots.includes('noindex')) {
          headers.set('X-Robots-Tag', seo.robots);
          headers.set('Cache-Control', 'no-store, private');
        } else {
          headers.set('Cache-Control', 'no-cache');
        }
        return new Response(injectSeoIntoHtml(html, seo), { status: assetResponse.status, headers });
      } catch {
        return assetResponse;
      }
    }

    return assetResponse;
  },
};
