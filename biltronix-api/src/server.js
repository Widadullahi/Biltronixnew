import express from 'express';
import cors from 'cors';
import dotenv from 'dotenv';
import bcrypt from 'bcryptjs';
import helmet from 'helmet';
import jwt from 'jsonwebtoken';
import rateLimit from 'express-rate-limit';
import nodemailer from 'nodemailer';
import { createHash, randomBytes, randomInt, timingSafeEqual } from 'node:crypto';
import fs from 'node:fs';
import path from 'node:path';
import { fileURLToPath } from 'node:url';
import {
  deleteItem,
  getItem,
  isInMemoryStorage,
  listItems,
  nowIso,
  patchItem,
  putItem,
  queryItems,
  sortByCreatedDesc,
  sortByOrderThenCreated,
  tables,
} from './store.js';
import {
  buildLlmsTxt,
  buildRobotsTxt,
  buildSitemapXml,
  getRouteSeoPayload,
  injectSeoIntoHtml,
  resolveSiteOrigin,
} from './seo.js';

dotenv.config();

const __filename = fileURLToPath(import.meta.url);
const __dirname = path.dirname(__filename);
const candidateDistDirs = [
  path.resolve(__dirname, '../../dist'),
  path.resolve(__dirname, '../../biltronix-react/dist'),
];
const webDistDir = candidateDistDirs.find((dir) => fs.existsSync(path.join(dir, 'index.html'))) || candidateDistDirs[0];

const app = express();
app.set('trust proxy', 1);
const rawPort = String(process.env.PORT || '').trim();
const nginxPort = String(process.env.NGINX_PORT || '').trim();
const port = Number(
  rawPort && rawPort !== nginxPort ? rawPort : (process.env.DEFAULT_APP_PORT || 3000)
);
const configuredAllowedOrigins = String(process.env.API_CORS_ORIGINS || '').split(',').map((x) => x.trim()).filter(Boolean);
if (process.env.APP_URL) configuredAllowedOrigins.push(process.env.APP_URL.trim());
const defaultAllowedOrigins = ['http://localhost:5173', 'http://127.0.0.1:5173', 'http://localhost:3000', 'http://127.0.0.1:3000', 'http://localhost:4000', 'http://127.0.0.1:4000'];
const allowedOrigins = [...new Set([...defaultAllowedOrigins, ...configuredAllowedOrigins])];
const jwtSecret = String(process.env.JWT_SECRET || '') || randomBytes(32).toString('hex');
const accessTokenExpiresIn = String(process.env.ACCESS_TOKEN_EXPIRES_IN || '15m');
const refreshTokenExpiresIn = String(process.env.REFRESH_TOKEN_EXPIRES_IN || '30d');
const smtpHost = String(process.env.SMTP_HOST || '');
const smtpPort = Number(process.env.SMTP_PORT || 587);
const smtpUser = String(process.env.SMTP_USER || '');
const smtpPass = String(process.env.SMTP_PASS || '');
const smtpSecure = String(process.env.SMTP_SECURE || 'false').toLowerCase() === 'true';
const smtpFrom = String(process.env.SMTP_FROM || '');
const nodeEnv = String(process.env.NODE_ENV || 'development');

if (!process.env.JWT_SECRET) {
  console.warn('[AI Studio] JWT_SECRET not set — using ephemeral runtime secret.');
}

const mailer = smtpHost && smtpUser && smtpPass
  ? nodemailer.createTransport({ host: smtpHost, port: smtpPort, secure: smtpSecure, auth: { user: smtpUser, pass: smtpPass } })
  : null;

function isOriginAllowed(origin, req) {
  if (!origin) return true;
  if (allowedOrigins.includes(origin)) return true;

  let parsedOrigin;
  try {
    parsedOrigin = new URL(origin);
  } catch {
    return false;
  }

  const originHost = parsedOrigin.host.toLowerCase();
  const forwardedHost = String(req.headers['x-forwarded-host'] || '')
    .split(',')[0]
    .trim()
    .toLowerCase();
  const requestHost = String(req.headers.host || '').trim().toLowerCase();

  // Always allow same-origin requests on any custom or platform domain
  if (originHost && (originHost === forwardedHost || originHost === requestHost)) {
    return true;
  }

  const hostname = parsedOrigin.hostname.toLowerCase();
  if (hostname === 'localhost' || hostname === '127.0.0.1') return true;
  if (
    hostname.endsWith('.ai.studio') ||
    hostname.endsWith('.run.app') ||
    hostname.endsWith('.pages.dev') ||
    hostname.endsWith('.workers.dev')
  ) {
    return true;
  }
  return false;
}

const corsOptionsDelegate = (req, callback) => {
  const origin = req.headers.origin;
  const allowed = isOriginAllowed(origin, req);
  callback(null, {
    origin: allowed,
    credentials: allowed,
    methods: ['GET', 'POST', 'PUT', 'PATCH', 'DELETE', 'OPTIONS'],
    allowedHeaders: ['Content-Type', 'Authorization', 'X-Requested-With'],
  });
};

app.use(helmet({
  contentSecurityPolicy: false,
  crossOriginEmbedderPolicy: false,
  crossOriginOpenerPolicy: false,
  crossOriginResourcePolicy: false,
  frameguard: false,
}));
const BLOCKED_PROBE_REGEX = /(?:^|\/)(?:\.env(?:\.|$)|\.git(?:\/|$)|\.htaccess|\.htpasswd|wp-admin(?:\/|$)|wp-login\.php|xmlrpc\.php|phpmyadmin|config\.php|server-status|server-info|composer\.(?:json|lock)|package-lock\.json|yarn\.lock|bun\.lockb?)(?:$|\?)|\.(?:sql|bak|old|swp|ini|log)$/i;

app.use((req, res, next) => {
  if (BLOCKED_PROBE_REGEX.test(req.path || '')) {
    res.setHeader('X-Content-Type-Options', 'nosniff');
    res.setHeader('Cache-Control', 'no-store');
    return res.status(404).send('Not Found');
  }
  next();
});
app.use('/api', (_req, res, next) => {
  res.setHeader('Cache-Control', 'no-store, private');
  res.setHeader('X-Robots-Tag', 'noindex, nofollow, noarchive');
  next();
});
app.use('/api', cors(corsOptionsDelegate));
app.options('/api/*', cors(corsOptionsDelegate));
app.use(express.json({ limit: '18mb' }));

const authLimiter = rateLimit({
  windowMs: 15 * 60 * 1000,
  max: 12,
  standardHeaders: true,
  legacyHeaders: false,
  message: { error: 'Too many login attempts. Please try again later.' },
});

const refreshLimiter = rateLimit({
  windowMs: 15 * 60 * 1000,
  max: 40,
  standardHeaders: true,
  legacyHeaders: false,
  message: { error: 'Too many session refresh attempts. Please try again later.' },
});

const bookingLimiter = rateLimit({
  windowMs: 10 * 60 * 1000,
  max: 8,
  standardHeaders: true,
  legacyHeaders: false,
  message: { error: 'Too many booking requests. Please wait a few minutes.' },
});

const catalogLimiter = rateLimit({
  windowMs: 60 * 1000,
  max: 120,
  standardHeaders: true,
  legacyHeaders: false,
  message: { error: 'Too many requests. Please slow down.' },
});

const vinLimiter = rateLimit({
  windowMs: 10 * 60 * 1000,
  max: 30,
  standardHeaders: true,
  legacyHeaders: false,
  message: { error: 'Too many VIN lookup requests. Please wait a few minutes.' },
});

const scanReportLimiter = rateLimit({
  windowMs: 10 * 60 * 1000,
  max: 30,
  standardHeaders: true,
  legacyHeaders: false,
  message: { error: 'Too many report downloads. Please wait a few minutes.' },
});

const EMAIL_REGEX = /^[^\s@]+@[^\s@]+\.[^\s@]{2,}$/;
const toInt = (v, f = 0) => (Number.isFinite(Number.parseInt(String(v), 10)) ? Number.parseInt(String(v), 10) : f);
const safeString = (v) => String(v || '').trim();
const hashValue = (v) => createHash('sha256').update(String(v)).digest('hex');
function timingSafeEqualString(a, b) {
  const hashA = createHash('sha256').update(String(a ?? '')).digest();
  const hashB = createHash('sha256').update(String(b ?? '')).digest();
  return timingSafeEqual(hashA, hashB);
}
const signAccessToken = (payload) => jwt.sign(payload, jwtSecret, { expiresIn: accessTokenExpiresIn });
const sendError = (res, status, message) => res.status(status).json({ error: message });
const makeBookingCode = () => `BK-${Math.floor(Math.random() * 9000) + 1000}`;
const makeOrderCode = () => `OR-${Math.floor(Math.random() * 9000) + 1000}`;
const makeOtpCode = () => String(randomInt(100000, 1000000));

function expiresAtFromNow(duration, fallbackMs = 30 * 24 * 60 * 60 * 1000) {
  const m = /^\s*(\d+)\s*([smhd])\s*$/i.exec(String(duration || ''));
  if (!m) return new Date(Date.now() + fallbackMs);
  const n = Number(m[1]);
  const mult = { s: 1000, m: 60000, h: 3600000, d: 86400000 };
  return new Date(Date.now() + n * (mult[m[2].toLowerCase()] || 86400000));
}

function normalizeBooking(row) {
  return { _id: row.id, id: row.bookingCode || row.id, customer: row.customer || 'Unknown Customer', service: row.service || 'General Service', date: row.date || '', status: row.status || 'Pending' };
}

function normalizeOrder(row) {
  const amountValue = Number(row.amount || 0);
  return { _id: row.id, id: row.orderCode || row.id, item: row.item || 'Unknown Item', customer: row.customer || 'Unknown Customer', channel: row.channel || 'Website', amountValue, amountLabel: new Intl.NumberFormat('en-NG', { style: 'currency', currency: 'NGN', maximumFractionDigits: 0 }).format(amountValue) };
}

function normalizeStockItem(row) {
  const hasScanReport = Boolean(row.scanReportPdfDataUrl && String(row.scanReportPdfDataUrl).startsWith('data:application/pdf;base64,'));
  return {
    _id: row.id,
    name: row.name || 'Untitled Item',
    description: row.description || '',
    primaryImageUrl: row.primaryImageUrl || '',
    featureImageUrl: row.featureImageUrl || '',
    otherImageUrls: Array.isArray(row.otherImageUrls) ? row.otherImageUrls : [],
    soldOut: Boolean(row.soldOut),
    category: row.category || 'car-parts',
    stock: toInt(row.stock),
    sold: toInt(row.sold),
    unitPrice: toInt(row.unitPrice),
    offerPrice: toInt(row.offerPrice),
    color: row.color || '',
    mileage: row.mileage || '',
    make: row.make || '',
    model: row.model || '',
    year: toInt(row.year),
    compatibleYears: row.compatibleYears || '',
    partNumber: row.partNumber || '',
    engineSpec: row.engineSpec || '',
    warranty: row.warranty || '',
    condition: row.condition || '',
    transmission: row.transmission || '',
    fuelType: row.fuelType || '',
    vin: row.vin || '',
    vinSpecs: row.vinSpecs && typeof row.vinSpecs === 'object' ? row.vinSpecs : null,
    hasScanReport,
    scanReportFileName: hasScanReport ? (row.scanReportFileName || 'scan-report.pdf') : '',
    scanReportDownloadUrl: hasScanReport ? `/api/stock-items/${encodeURIComponent(row.id)}/scan-report` : '',
  };
}

function normalizeCarTip(row) {
  return { _id: row.id, title: row.title || 'Untitled Tip', body: row.body || '', category: row.category || 'General', imageUrl: row.imageUrl || '', order: toInt(row.order, 999) };
}

function normalizeStoreHighlight(row) {
  return { _id: row.id, title: row.title || 'Untitled Category', summary: row.summary || '', category: row.category || 'General', ctaLabel: row.ctaLabel || 'Browse Store', ctaHref: row.ctaHref || '/sales', order: toInt(row.order, 999) };
}

function normalizeInspectorAccount(row) {
  return { _id: row.id, fullName: row.fullName || '', email: row.email || '', phone: row.phone || '', companyName: row.companyName || '', companyAddress: row.companyAddress || '', signatureDataUrl: row.signatureDataUrl || '', companyLogoDataUrl: row.companyLogoDataUrl || '' };
}

function normalizeInspectionReport(row) {
  return {
    _id: row.id,
    accountId: String(row.accountId || ''),
    companyName: row.companyName || '',
    inspectorName: row.inspectorName || '',
    vehicleMake: row.vehicleMake || '',
    vehicleModel: row.vehicleModel || '',
    year: row.year || '',
    color: row.color || '',
    vehicleLabel: row.vehicleLabel || '',
    vehicleRegNo: row.vehicleRegNo || '',
    vin: row.vin || '',
    mileage: row.mileage || '',
    transmission: row.transmission || '',
    fuelType: row.fuelType || '',
    inspectedAt: row.inspectedAt || '',
    updatedAt: row.updatedAt || '',
    checklist: Array.isArray(row.checklist) ? row.checklist : [],
    images: Array.isArray(row.images) ? row.images : [],
    overallVerdict: row.overallVerdict || 'Pending',
    recommendation: row.recommendation || '',
    vinSpecs: row.vinSpecs && typeof row.vinSpecs === 'object' ? row.vinSpecs : null,
    vinMatchStatus: row.vinMatchStatus || 'Not Checked',
    vinDiscrepancyNotes: row.vinDiscrepancyNotes || '',
  };
}

const VIN_REGEX = /^[A-HJ-NPR-Z0-9]{17}$/;
const ALLOWED_VERDICTS = new Set(['Excellent', 'Good', 'Fair', 'Poor', 'Pending']);
const ALLOWED_CHECK_STATUSES = new Set(['Good', 'Needs Attention', 'Poor']);
const ALLOWED_VIN_MATCH_STATUSES = new Set([
  'Not Checked',
  'Matches Physical Vehicle',
  'Minor Discrepancy (Repaint / Trim)',
  'Major Discrepancy (Spec / Swap)',
]);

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

const ALLOWED_RASTER_DATA_IMAGE_REGEX = /^data:image\/(?:jpeg|jpg|png|webp|gif);base64,/i;

function sanitizeImageUrl(rawUrl) {
  const img = String(rawUrl || '').trim();
  if (!img) return '';
  if (ALLOWED_RASTER_DATA_IMAGE_REGEX.test(img)) {
    return img;
  }
  if (img.startsWith('/') && !img.startsWith('//')) {
    return img;
  }
  try {
    const parsed = new URL(img);
    if (parsed.protocol === 'https:' || parsed.protocol === 'http:') {
      return img;
    }
  } catch {
    return '';
  }
  return '';
}

function sanitizeInspectionImages(rawImages, maxItems = 10) {
  if (!Array.isArray(rawImages)) return [];
  return rawImages
    .slice(0, maxItems)
    .map((img) => sanitizeImageUrl(img))
    .filter(Boolean);
}

const MAX_SCAN_PDF_BYTES = 8 * 1024 * 1024; // 8 MB max decoded PDF

function sanitizePdfFileName(rawName, fallbackBase = 'scan-report') {
  const base = path.basename(String(rawName || '')).replace(/[\r\n"\\/:*?<>|]/g, '').replace(/[^a-zA-Z0-9._ -]/g, '_').trim();
  let cleaned = base || `${fallbackBase}.pdf`;
  if (!cleaned.toLowerCase().endsWith('.pdf')) {
    cleaned = `${cleaned}.pdf`;
  }
  return cleaned.slice(0, 80);
}

function validateAndSanitizePdfDataUrl(rawDataUrl) {
  if (rawDataUrl === '' || rawDataUrl === null) {
    return { ok: true, value: '' };
  }
  const str = String(rawDataUrl || '').trim();
  if (!str) return { ok: true, value: '' };
  const prefix = 'data:application/pdf;base64,';
  if (!str.startsWith(prefix)) {
    return { ok: false, error: 'Scan report must be a valid PDF file.' };
  }
  const base64Part = str.slice(prefix.length).replace(/\s+/g, '');
  if (!base64Part || !/^[A-Za-z0-9+/=]+$/.test(base64Part)) {
    return { ok: false, error: 'Scan report PDF data is invalid.' };
  }
  const buffer = Buffer.from(base64Part, 'base64');
  if (buffer.length === 0 || buffer.length > MAX_SCAN_PDF_BYTES) {
    return { ok: false, error: 'Scan report PDF must be under 8 MB.' };
  }
  // Verify %PDF- magic header bytes
  if (buffer.length < 5 || buffer.subarray(0, 5).toString('ascii') !== '%PDF-') {
    return { ok: false, error: 'Uploaded file is not a valid PDF document.' };
  }
  return { ok: true, value: `${prefix}${base64Part}` };
}

async function findOne(tableName, predicate, limit = 1000) {
  const rows = await listItems(tableName, { limit });
  return rows.find(predicate) || null;
}

async function findInspectorByEmail(email) {
  const rows = await queryItems(tables.inspectorAccounts, 'email-index', '#email = :email', { ':email': email }, { '#email': 'email' }, 1);
  return rows[0] || null;
}

async function findRefreshToken(role, tokenHash) {
  const rows = await queryItems(tables.refreshTokens, 'tokenHash-index', 'tokenHash = :tokenHash', { ':tokenHash': tokenHash }, undefined, 5);
  return rows.find((row) => row.role === role) || null;
}

async function createRefreshToken(role, subjectId) {
  const token = randomBytes(48).toString('hex');
  const record = await putItem(tables.refreshTokens, {
    role,
    subjectId: String(subjectId),
    tokenHash: hashValue(token),
    expiresAt: expiresAtFromNow(refreshTokenExpiresIn).toISOString(),
    revokedAt: '',
    replacedById: '',
  });
  return { id: record.id, token };
}

async function rotateRefreshToken(role, token) {
  const tokenHash = hashValue(token);
  const existing = await findRefreshToken(role, tokenHash);
  if (!existing || existing.revokedAt || String(existing.expiresAt || '') <= nowIso()) return null;
  const next = await createRefreshToken(role, existing.subjectId);
  await patchItem(tables.refreshTokens, existing.id, { revokedAt: nowIso(), replacedById: next.id });
  return { subjectId: String(existing.subjectId), refreshToken: next.token };
}

async function revokeRefreshToken(role, token) {
  const tokenHash = hashValue(token);
  const existing = await findRefreshToken(role, tokenHash);
  if (existing) await patchItem(tables.refreshTokens, existing.id, { revokedAt: nowIso() });
}

async function revokeAllSubjectTokens(role, subjectId) {
  const rows = await queryItems(tables.refreshTokens, 'subjectId-index', 'subjectId = :subjectId', { ':subjectId': String(subjectId) }, undefined, 2000);
  await Promise.all(rows
    .filter((row) => row.role === role && String(row.subjectId) === String(subjectId) && !row.revokedAt)
    .map((row) => patchItem(tables.refreshTokens, row.id, { revokedAt: nowIso() })));
}

function requireAuth(req, res, next) {
  const header = String(req.headers.authorization || '');
  const token = header.startsWith('Bearer ') ? header.slice(7) : '';
  if (!token) return sendError(res, 401, 'Authorization token is required.');
  try {
    req.auth = jwt.verify(token, jwtSecret);
    next();
  } catch {
    sendError(res, 401, 'Invalid or expired token.');
  }
}

const requireRole = (role) => (req, res, next) => {
  if (!req.auth || req.auth.role !== role) return sendError(res, 403, 'Access denied.');
  next();
};

const requireAnyRole = (roles) => (req, res, next) => {
  if (!req.auth || !roles.includes(req.auth.role)) return sendError(res, 403, 'Access denied.');
  next();
};

function requireInspectorSelf(req, res, next) {
  const targetId = String(req.params.id || '');
  if (!req.auth || req.auth.role !== 'inspector' || targetId !== String(req.auth.inspectorId || '')) {
    return sendError(res, 403, 'You can only update your own account.');
  }
  next();
}

async function sendOtpEmail(email, otp) {
  if (!mailer || !smtpFrom) {
    if (nodeEnv !== 'production') console.info(`DEV OTP for ${email}: ${otp}`);
    return false;
  }
  await mailer.sendMail({
    from: smtpFrom,
    to: email,
    subject: 'Biltronix Password Reset OTP',
    text: `Your Biltronix OTP is ${otp}. It expires in 15 minutes.`,
    html: `<p>Your Biltronix OTP is <strong>${otp}</strong>.</p><p>It expires in 15 minutes.</p>`,
  });
  return true;
}

async function seedStoreHighlights() {
  const existing = await listItems(tables.storeHighlights, { limit: 1 });
  if (existing.length > 0) return;
  await Promise.all([
    putItem(tables.storeHighlights, { title: 'Vehicles', summary: 'Inspected sedans, SUVs, and premium options ready for immediate delivery.', category: 'Vehicles', ctaLabel: 'Browse Vehicles', ctaHref: '/sales#products', order: 1 }),
    putItem(tables.storeHighlights, { title: 'Car Parts', summary: 'OEM-grade parts including brake kits, filters, batteries, and service components.', category: 'Car Parts', ctaLabel: 'Browse Parts', ctaHref: '/sales#products', order: 2 }),
    putItem(tables.storeHighlights, { title: 'Accessories', summary: 'Dash cams, seat covers, phone mounts, and practical interior upgrades.', category: 'Accessories', ctaLabel: 'Browse Accessories', ctaHref: '/sales#products', order: 3 }),
  ]);
}

app.get('/api/health', (_req, res) => res.json({ ok: true, storage: 'memory-preview', productionTarget: 'cloudflare-d1' }));

app.post('/api/admin/login', authLimiter, async (req, res) => {
  const email = safeString(req.body?.email).toLowerCase();
  const password = String(req.body?.password || '');
  const adminEmail = safeString(process.env.ADMIN_EMAIL).toLowerCase();
  const adminPassword = String(process.env.ADMIN_PASSWORD || '');
  if (!adminEmail || !adminPassword) return sendError(res, 500, 'Admin credentials are not configured on the server.');
  if (!timingSafeEqualString(email, adminEmail) || !timingSafeEqualString(password, adminPassword)) {
    return sendError(res, 401, 'Invalid admin email or password.');
  }
  const refresh = await createRefreshToken('admin', adminEmail);
  res.json({ success: true, accessToken: signAccessToken({ role: 'admin', email: adminEmail }), refreshToken: refresh.token });
});

app.post('/api/auth/refresh', refreshLimiter, async (req, res) => {
  const role = safeString(req.body?.role);
  const refreshToken = String(req.body?.refreshToken || '');
  if (!['admin', 'inspector'].includes(role) || !refreshToken) return sendError(res, 400, 'Role and refresh token are required.');
  const rotated = await rotateRefreshToken(role, refreshToken);
  if (!rotated) return sendError(res, 401, 'Invalid or expired refresh token.');
  if (role === 'admin') {
    const adminEmail = safeString(process.env.ADMIN_EMAIL).toLowerCase();
    if (!adminEmail || rotated.subjectId !== adminEmail) return sendError(res, 401, 'Invalid refresh subject.');
    return res.json({ accessToken: signAccessToken({ role: 'admin', email: adminEmail }), refreshToken: rotated.refreshToken });
  }
  const account = await getItem(tables.inspectorAccounts, rotated.subjectId);
  if (!account) return sendError(res, 401, 'Inspector account not found.');
  res.json({ accessToken: signAccessToken({ role: 'inspector', inspectorId: account.id, email: account.email }), refreshToken: rotated.refreshToken });
});

app.post('/api/auth/logout', async (req, res) => {
  const role = safeString(req.body?.role);
  const refreshToken = String(req.body?.refreshToken || '');
  if (!['admin', 'inspector'].includes(role) || !refreshToken) return sendError(res, 400, 'Role and refresh token are required.');
  await revokeRefreshToken(role, refreshToken);
  res.json({ success: true });
});

app.get('/api/dashboard', requireAuth, requireRole('admin'), async (_req, res) => {
  try {
    const [bookings, orders] = await Promise.all([
      listItems(tables.bookings, { limit: 150 }),
      listItems(tables.orders, { limit: 150 }),
    ]);
    res.json({ bookings: bookings.sort(sortByCreatedDesc).map(normalizeBooking), orders: orders.sort(sortByCreatedDesc).map(normalizeOrder), inventory: [] });
  } catch {
    sendError(res, 500, 'Failed to load dashboard data.');
  }
});

app.get('/api/car-tips', catalogLimiter, async (req, res) => {
  const limit = Math.max(1, Math.min(200, toInt(req.query.limit, 6)));
  try {
    const rows = await listItems(tables.carTips, { limit: 200 });
    res.json(rows.sort(sortByOrderThenCreated).slice(0, limit).map(normalizeCarTip));
  } catch {
    sendError(res, 500, 'Failed to load car tips.');
  }
});

app.post('/api/car-tips', requireAuth, requireRole('admin'), async (req, res) => {
  const title = safeString(req.body?.title).slice(0, 180);
  const body = safeString(req.body?.body).slice(0, 5000);
  if (!title || !body) return sendError(res, 400, 'Tip title and content are required.');
  try {
    const row = await putItem(tables.carTips, {
      title,
      body,
      category: safeString(req.body?.category).slice(0, 60) || 'General',
      imageUrl: sanitizeImageUrl(req.body?.imageUrl),
      order: toInt(req.body?.order, 999),
    });
    res.status(201).json(normalizeCarTip(row));
  } catch {
    sendError(res, 500, 'Could not add car tip.');
  }
});

app.patch('/api/car-tips/:id', requireAuth, requireRole('admin'), async (req, res) => {
  const id = String(req.params.id || '');
  try {
    const existing = await getItem(tables.carTips, id);
    if (!existing) return sendError(res, 404, 'Tip not found.');
    const updated = await patchItem(tables.carTips, id, {
      title: safeString(req.body?.title).slice(0, 180) || existing.title,
      body: safeString(req.body?.body).slice(0, 5000) || existing.body,
      category: safeString(req.body?.category).slice(0, 60) || existing.category,
      imageUrl: req.body?.imageUrl === undefined ? sanitizeImageUrl(existing.imageUrl || '') : sanitizeImageUrl(req.body?.imageUrl),
      order: Number.isFinite(Number(req.body?.order)) ? toInt(req.body?.order) : toInt(existing.order, 999),
    });
    res.json(normalizeCarTip(updated));
  } catch {
    sendError(res, 500, 'Could not update car tip.');
  }
});

app.delete('/api/car-tips/:id', requireAuth, requireRole('admin'), async (req, res) => {
  const id = String(req.params.id || '');
  try {
    await deleteItem(tables.carTips, id);
    res.json({ deletedId: id });
  } catch {
    sendError(res, 500, 'Could not delete car tip.');
  }
});

app.get('/api/store-highlights', catalogLimiter, async (req, res) => {
  const limit = Math.max(1, Math.min(50, toInt(req.query.limit, 6)));
  try {
    const rows = await listItems(tables.storeHighlights, { limit: 50 });
    res.json(rows.sort(sortByOrderThenCreated).slice(0, limit).map(normalizeStoreHighlight));
  } catch {
    sendError(res, 500, 'Failed to load store highlights.');
  }
});

app.get('/api/stock-items', catalogLimiter, async (req, res) => {
  const limit = Math.max(1, Math.min(500, toInt(req.query.limit, 300)));
  try {
    const rows = await listItems(tables.stockItems, { limit });
    res.json(rows.sort((a, b) => `${a.category || ''}${a.name || ''}`.localeCompare(`${b.category || ''}${b.name || ''}`)).map(normalizeStockItem));
  } catch {
    sendError(res, 500, 'Failed to load stock items.');
  }
});

app.post('/api/bookings', bookingLimiter, async (req, res) => {
  const customer = safeString(req.body?.customer).slice(0, 120);
  const service = safeString(req.body?.service).slice(0, 160);
  const date = safeString(req.body?.date).slice(0, 40);
  const email = safeString(req.body?.email).toLowerCase().slice(0, 160);
  if (!customer || !service || !date) return sendError(res, 400, 'Customer name, service, and appointment date are required.');
  if (email && !EMAIL_REGEX.test(email)) return sendError(res, 400, 'Please enter a valid email address.');
  try {
    const row = await putItem(tables.bookings, {
      bookingCode: makeBookingCode(),
      customer,
      service,
      date,
      status: 'Pending',
      whatsappNumber: safeString(req.body?.whatsappNumber).slice(0, 40),
      vehicle: safeString(req.body?.vehicle).slice(0, 160),
      email,
      note: safeString(req.body?.note).slice(0, 1200),
    });
    res.status(201).json(normalizeBooking(row));
  } catch {
    sendError(res, 500, 'Could not save booking request.');
  }
});

app.post('/api/orders', requireAuth, requireRole('admin'), async (req, res) => {
  const item = safeString(req.body?.item).slice(0, 160);
  const customer = safeString(req.body?.customer).slice(0, 120);
  if (!item || !customer) return sendError(res, 400, 'Item and customer are required.');
  const amount = Number(req.body?.amount || 0);
  try {
    const row = await putItem(tables.orders, {
      orderCode: makeOrderCode(),
      item,
      customer,
      amount: Number.isFinite(amount) && amount >= 0 ? Math.min(amount, 1_000_000_000) : 0,
      channel: safeString(req.body?.channel).slice(0, 60) || 'Website',
    });
    res.status(201).json(normalizeOrder(row));
  } catch {
    sendError(res, 500, 'Could not create order.');
  }
});

app.post('/api/stock-items', requireAuth, requireRole('admin'), async (req, res) => {
  const name = safeString(req.body?.name).slice(0, 160);
  if (!name) return sendError(res, 400, 'Item name is required.');
  const vin = safeString(req.body?.vin).toUpperCase();
  if (vin && !VIN_REGEX.test(vin)) {
    return sendError(res, 400, 'VIN must be exactly 17 characters and cannot contain I, O, or Q.');
  }
  const pdfCheck = validateAndSanitizePdfDataUrl(req.body?.scanReportPdfDataUrl || '');
  if (!pdfCheck.ok) {
    return sendError(res, 400, pdfCheck.error);
  }
  const scanReportFileName = pdfCheck.value
    ? sanitizePdfFileName(req.body?.scanReportFileName, `${name.replace(/[^a-zA-Z0-9]+/g, '-').toLowerCase()}-scan-report`)
    : '';
  try {
    const row = await putItem(tables.stockItems, {
      name,
      description: safeString(req.body?.description).slice(0, 4000),
      primaryImageUrl: sanitizeImageUrl(req.body?.primaryImageUrl),
      featureImageUrl: sanitizeImageUrl(req.body?.featureImageUrl),
      otherImageUrls: sanitizeInspectionImages(req.body?.otherImageUrls, 10),
      soldOut: Boolean(req.body?.soldOut),
      category: safeString(req.body?.category) || 'car-parts',
      stock: toInt(req.body?.stock),
      sold: toInt(req.body?.sold),
      unitPrice: toInt(req.body?.unitPrice),
      offerPrice: toInt(req.body?.offerPrice),
      color: safeString(req.body?.color),
      mileage: safeString(req.body?.mileage),
      make: safeString(req.body?.make),
      model: safeString(req.body?.model),
      year: toInt(req.body?.year),
      compatibleYears: safeString(req.body?.compatibleYears).slice(0, 60),
      partNumber: safeString(req.body?.partNumber).slice(0, 80),
      engineSpec: safeString(req.body?.engineSpec).slice(0, 120),
      warranty: safeString(req.body?.warranty).slice(0, 80),
      condition: safeString(req.body?.condition),
      transmission: safeString(req.body?.transmission),
      fuelType: safeString(req.body?.fuelType),
      vin,
      vinSpecs: sanitizeVinSpecs(req.body?.vinSpecs),
      scanReportPdfDataUrl: pdfCheck.value,
      scanReportFileName,
    });
    res.status(201).json(normalizeStockItem(row));
  } catch {
    sendError(res, 500, 'Could not add stock item.');
  }
});

app.patch('/api/stock-items/:id', requireAuth, requireRole('admin'), async (req, res) => {
  const id = String(req.params.id || '');
  try {
    const existing = await getItem(tables.stockItems, id);
    if (!existing) return sendError(res, 404, 'Item not found.');
    const nextVin = req.body?.vin === undefined ? (existing.vin || '') : safeString(req.body?.vin).toUpperCase();
    if (nextVin && !VIN_REGEX.test(nextVin)) {
      return sendError(res, 400, 'VIN must be exactly 17 characters and cannot contain I, O, or Q.');
    }

    let nextPdfDataUrl = existing.scanReportPdfDataUrl || '';
    let nextPdfFileName = existing.scanReportFileName || '';
    if (req.body?.removeScanReport === true) {
      nextPdfDataUrl = '';
      nextPdfFileName = '';
    } else if (req.body?.scanReportPdfDataUrl !== undefined) {
      const pdfCheck = validateAndSanitizePdfDataUrl(req.body.scanReportPdfDataUrl);
      if (!pdfCheck.ok) {
        return sendError(res, 400, pdfCheck.error);
      }
      nextPdfDataUrl = pdfCheck.value;
      nextPdfFileName = pdfCheck.value
        ? sanitizePdfFileName(req.body?.scanReportFileName || existing.scanReportFileName, 'scan-report')
        : '';
    }

    const updated = await patchItem(tables.stockItems, id, {
      name: safeString(req.body?.name) || existing.name,
      description: req.body?.description === undefined ? (existing.description || '') : safeString(req.body?.description),
      primaryImageUrl: req.body?.primaryImageUrl === undefined ? (existing.primaryImageUrl || '') : sanitizeImageUrl(req.body?.primaryImageUrl),
      featureImageUrl: req.body?.featureImageUrl === undefined ? (existing.featureImageUrl || '') : sanitizeImageUrl(req.body?.featureImageUrl),
      otherImageUrls: Array.isArray(req.body?.otherImageUrls)
        ? sanitizeInspectionImages(req.body.otherImageUrls, 10)
        : (Array.isArray(existing.otherImageUrls) ? existing.otherImageUrls : []),
      soldOut: req.body?.soldOut === undefined ? Boolean(existing.soldOut) : Boolean(req.body?.soldOut),
      stock: req.body?.stock === undefined ? toInt(existing.stock) : toInt(req.body?.stock),
      sold: req.body?.sold === undefined ? toInt(existing.sold) : toInt(req.body?.sold),
      unitPrice: req.body?.unitPrice === undefined ? toInt(existing.unitPrice) : toInt(req.body?.unitPrice),
      offerPrice: req.body?.offerPrice === undefined ? toInt(existing.offerPrice) : toInt(req.body?.offerPrice),
      color: req.body?.color === undefined ? (existing.color || '') : safeString(req.body?.color),
      mileage: req.body?.mileage === undefined ? (existing.mileage || '') : safeString(req.body?.mileage),
      make: req.body?.make === undefined ? (existing.make || '') : safeString(req.body?.make),
      model: req.body?.model === undefined ? (existing.model || '') : safeString(req.body?.model),
      year: req.body?.year === undefined ? toInt(existing.year) : toInt(req.body?.year),
      compatibleYears: req.body?.compatibleYears === undefined ? (existing.compatibleYears || '') : safeString(req.body?.compatibleYears).slice(0, 60),
      partNumber: req.body?.partNumber === undefined ? (existing.partNumber || '') : safeString(req.body?.partNumber).slice(0, 80),
      engineSpec: req.body?.engineSpec === undefined ? (existing.engineSpec || '') : safeString(req.body?.engineSpec).slice(0, 120),
      warranty: req.body?.warranty === undefined ? (existing.warranty || '') : safeString(req.body?.warranty).slice(0, 80),
      condition: req.body?.condition === undefined ? (existing.condition || '') : safeString(req.body?.condition),
      transmission: req.body?.transmission === undefined ? (existing.transmission || '') : safeString(req.body?.transmission),
      fuelType: req.body?.fuelType === undefined ? (existing.fuelType || '') : safeString(req.body?.fuelType),
      vin: nextVin,
      vinSpecs: req.body?.vinSpecs !== undefined ? sanitizeVinSpecs(req.body?.vinSpecs) : (existing.vinSpecs || null),
      scanReportPdfDataUrl: nextPdfDataUrl,
      scanReportFileName: nextPdfFileName,
    });
    res.json(normalizeStockItem(updated));
  } catch {
    sendError(res, 500, 'Could not update stock item.');
  }
});

app.get('/api/stock-items/:id/scan-report', scanReportLimiter, async (req, res) => {
  const id = String(req.params.id || '').trim();
  if (!id) return sendError(res, 400, 'Item ID is required.');
  try {
    const existing = await getItem(tables.stockItems, id);
    if (!existing || !existing.scanReportPdfDataUrl) {
      return sendError(res, 404, 'Scan report PDF not found for this listing.');
    }
    const pdfCheck = validateAndSanitizePdfDataUrl(existing.scanReportPdfDataUrl);
    if (!pdfCheck.ok || !pdfCheck.value) {
      return sendError(res, 404, 'Scan report PDF is unavailable.');
    }
    const base64Part = pdfCheck.value.slice('data:application/pdf;base64,'.length);
    const pdfBuffer = Buffer.from(base64Part, 'base64');
    const safeFileName = sanitizePdfFileName(
      existing.scanReportFileName,
      `${safeString(existing.name || 'vehicle').replace(/[^a-zA-Z0-9]+/g, '-').toLowerCase()}-scan-report`
    );
    res.setHeader('Content-Type', 'application/pdf');
    res.setHeader('Content-Disposition', `attachment; filename="${safeFileName}"`);
    res.setHeader('X-Content-Type-Options', 'nosniff');
    res.setHeader('Cache-Control', 'private, max-age=300');
    res.send(pdfBuffer);
  } catch {
    sendError(res, 500, 'Could not download scan report PDF.');
  }
});

app.patch('/api/stock-items/:id/sold-status', requireAuth, requireRole('admin'), async (req, res) => {
  const id = String(req.params.id || '');
  try {
    const existing = await getItem(tables.stockItems, id);
    if (!existing) return sendError(res, 404, 'Item not found.');
    const updated = await patchItem(tables.stockItems, id, { soldOut: Boolean(req.body?.soldOut) });
    res.json(normalizeStockItem(updated));
  } catch {
    sendError(res, 500, 'Could not update sold status.');
  }
});

app.delete('/api/stock-items/:id', requireAuth, requireRole('admin'), async (req, res) => {
  const id = String(req.params.id || '');
  try {
    await deleteItem(tables.stockItems, id);
    res.json({ deletedId: id });
  } catch {
    sendError(res, 500, 'Could not delete stock item.');
  }
});

app.post('/api/inspectors/register', authLimiter, async (req, res) => {
  const fullName = safeString(req.body?.fullName).slice(0, 120);
  const email = safeString(req.body?.email).toLowerCase().slice(0, 160);
  const password = String(req.body?.password || '');
  if (!fullName || !email || !EMAIL_REGEX.test(email) || password.length < 6 || password.length > 256) {
    return sendError(res, 400, 'Full name, valid email, and password (6-256 chars) are required.');
  }
  try {
    const exists = await findInspectorByEmail(email);
    if (exists) return sendError(res, 409, 'An account with this email already exists. Please log in instead.');
    const row = await putItem(tables.inspectorAccounts, {
      fullName,
      email,
      passwordHash: await bcrypt.hash(password, 10),
      phone: safeString(req.body?.phone).slice(0, 40),
      companyName: safeString(req.body?.companyName).slice(0, 160),
      companyAddress: safeString(req.body?.companyAddress).slice(0, 300),
      signatureDataUrl: sanitizeImageUrl(req.body?.signatureDataUrl),
      companyLogoDataUrl: sanitizeImageUrl(req.body?.companyLogoDataUrl),
    });
    const account = normalizeInspectorAccount(row);
    const refresh = await createRefreshToken('inspector', account._id);
    res.status(201).json({ account, accessToken: signAccessToken({ role: 'inspector', inspectorId: account._id, email: account.email }), refreshToken: refresh.token });
  } catch {
    sendError(res, 500, 'Could not create inspector account.');
  }
});

app.post('/api/inspectors/login', authLimiter, async (req, res) => {
  const email = safeString(req.body?.email).toLowerCase();
  const password = String(req.body?.password || '');
  if (!email || !password) return sendError(res, 400, 'Email and password are required.');
  try {
    const row = await findInspectorByEmail(email);
    if (!row || !(await bcrypt.compare(password, row.passwordHash || ''))) return sendError(res, 401, 'Invalid email or password.');
    const account = normalizeInspectorAccount(row);
    const refresh = await createRefreshToken('inspector', account._id);
    res.json({ account, accessToken: signAccessToken({ role: 'inspector', inspectorId: account._id, email: account.email }), refreshToken: refresh.token });
  } catch {
    sendError(res, 500, 'Could not login.');
  }
});

app.post('/api/inspectors/password-reset/request', authLimiter, async (req, res) => {
  const email = safeString(req.body?.email).toLowerCase();
  if (!email) return sendError(res, 400, 'Email is required.');
  try {
    const account = await findInspectorByEmail(email);
    let debugOtp = '';
    if (account) {
      const otp = makeOtpCode();
      await putItem(tables.passwordResetOtps, { email, otpHash: hashValue(`${otp}:${jwtSecret}`), expiresAt: new Date(Date.now() + 15 * 60 * 1000).toISOString(), usedAt: '', attempts: 0 });
      await sendOtpEmail(email, otp);
      if (nodeEnv !== 'production' && (!mailer || !smtpFrom)) debugOtp = otp;
    }
    res.json({ success: true, message: 'If the email exists, an OTP has been sent.', ...(debugOtp ? { devOtp: debugOtp } : {}) });
  } catch {
    sendError(res, 500, 'Could not process password reset request.');
  }
});

app.post('/api/inspectors/password-reset/confirm', authLimiter, async (req, res) => {
  const email = safeString(req.body?.email).toLowerCase();
  const otp = safeString(req.body?.otp);
  const newPassword = String(req.body?.newPassword || '');
  if (!email || !otp || newPassword.length < 6) return sendError(res, 400, 'Email, OTP, and new password (min 6 chars) are required.');
  try {
    const rows = await listItems(tables.passwordResetOtps, { limit: 1000 });
    const row = rows.filter((item) => item.email === email && !item.usedAt && String(item.expiresAt || '') > nowIso()).sort(sortByCreatedDesc)[0];
    if (!row) return sendError(res, 400, 'Invalid or expired OTP.');
    if (toInt(row.attempts) >= 5) return sendError(res, 429, 'Too many OTP attempts. Request a new OTP.');
    if (!timingSafeEqualString(hashValue(`${otp}:${jwtSecret}`), row.otpHash)) {
      await patchItem(tables.passwordResetOtps, row.id, { attempts: toInt(row.attempts) + 1 });
      return sendError(res, 400, 'Invalid or expired OTP.');
    }
    const account = await findInspectorByEmail(email);
    if (!account) return sendError(res, 400, 'Invalid password reset request.');
    await patchItem(tables.inspectorAccounts, account.id, { passwordHash: await bcrypt.hash(newPassword, 10) });
    await patchItem(tables.passwordResetOtps, row.id, { usedAt: nowIso() });
    await revokeAllSubjectTokens('inspector', account.id);
    res.json({ success: true, message: 'Password reset successful. Please log in again.' });
  } catch {
    sendError(res, 500, 'Could not reset password.');
  }
});

app.patch('/api/inspectors/:id', requireAuth, requireInspectorSelf, async (req, res) => {
  const id = String(req.params.id || '');
  try {
    const existing = await getItem(tables.inspectorAccounts, id);
    if (!existing) return sendError(res, 404, 'Account not found.');
    const email = safeString(req.body?.email || existing.email).toLowerCase().slice(0, 160);
    if (!EMAIL_REGEX.test(email)) return sendError(res, 400, 'Please enter a valid email address.');
    const owner = await findInspectorByEmail(email);
    if (owner && owner.id !== id) return sendError(res, 409, 'Email is already in use by another inspector account.');
    const updated = await patchItem(tables.inspectorAccounts, id, {
      fullName: safeString(req.body?.fullName || existing.fullName).slice(0, 120),
      email,
      phone: safeString(req.body?.phone || existing.phone).slice(0, 40),
      companyName: safeString(req.body?.companyName || existing.companyName).slice(0, 160),
      companyAddress: safeString(req.body?.companyAddress || existing.companyAddress).slice(0, 300),
      signatureDataUrl: req.body?.signatureDataUrl === undefined
        ? sanitizeImageUrl(existing.signatureDataUrl || '')
        : sanitizeImageUrl(req.body?.signatureDataUrl),
      companyLogoDataUrl: req.body?.companyLogoDataUrl === undefined
        ? sanitizeImageUrl(existing.companyLogoDataUrl || '')
        : sanitizeImageUrl(req.body?.companyLogoDataUrl),
    });
    res.json(normalizeInspectorAccount(updated));
  } catch {
    sendError(res, 500, 'Could not update account.');
  }
});

app.get('/api/vin-decode/:vin', vinLimiter, requireAuth, requireAnyRole(['inspector', 'admin']), async (req, res) => {
  const vin = safeString(req.params.vin).toUpperCase();
  if (!VIN_REGEX.test(vin)) {
    return sendError(res, 400, 'VIN must be exactly 17 characters and cannot contain I, O, or Q.');
  }

  try {
    const upstreamUrl = `https://vpic.nhtsa.dot.gov/api/vehicles/DecodeVinValuesExtended/${encodeURIComponent(vin)}?format=json`;
    const response = await fetch(upstreamUrl, {
      method: 'GET',
      headers: { Accept: 'application/json' },
      signal: AbortSignal.timeout(8000),
    });

    if (!response.ok) {
      return sendError(res, 502, 'Could not reach NHTSA VIN database right now.');
    }

    const payload = await response.json();
    const raw = Array.isArray(payload?.Results) && payload.Results[0] ? payload.Results[0] : null;
    if (!raw) {
      return sendError(res, 404, 'No factory record returned for this VIN.');
    }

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
    const fuelCombined = electrification && electrification.toLowerCase().includes('hybrid')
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
      return sendError(res, 404, 'No matching vehicle specs found in the NHTSA database for this VIN.');
    }

    res.json(decoded);
  } catch (err) {
    if (err && err.name === 'TimeoutError') {
      return sendError(res, 504, 'NHTSA VIN lookup timed out. Please try again.');
    }
    sendError(res, 502, 'Could not decode VIN right now. Please try again.');
  }
});

app.post('/api/inspection-reports', requireAuth, requireRole('inspector'), async (req, res) => {
  const accountId = String(req.body?.accountId || '');
  const inspectedAt = safeString(req.body?.inspectedAt);
  if (!accountId || !inspectedAt) return sendError(res, 400, 'Account ID and inspection date are required.');
  if (accountId !== String(req.auth.inspectorId || '')) return sendError(res, 403, 'You can only create reports for your account.');
  try {
    const account = await getItem(tables.inspectorAccounts, accountId);
    if (!account) return sendError(res, 404, 'Inspector account not found.');
    const requestedVerdict = safeString(req.body?.overallVerdict);
    const overallVerdict = ALLOWED_VERDICTS.has(requestedVerdict) ? requestedVerdict : 'Pending';
    const requestedVinStatus = safeString(req.body?.vinMatchStatus);
    const vinMatchStatus = ALLOWED_VIN_MATCH_STATUSES.has(requestedVinStatus) ? requestedVinStatus : 'Not Checked';
    const row = await putItem(tables.inspectionReports, {
      accountId,
      companyName: safeString(req.body?.companyName || account.companyName),
      inspectorName: safeString(req.body?.inspectorName || account.fullName),
      vehicleMake: safeString(req.body?.vehicleMake),
      vehicleModel: safeString(req.body?.vehicleModel),
      year: safeString(req.body?.year),
      color: safeString(req.body?.color),
      vehicleLabel: safeString(req.body?.vehicleLabel),
      vehicleRegNo: safeString(req.body?.vehicleRegNo),
      vin: safeString(req.body?.vin),
      mileage: safeString(req.body?.mileage),
      transmission: safeString(req.body?.transmission),
      fuelType: safeString(req.body?.fuelType),
      inspectedAt,
      checklist: sanitizeInspectionChecklist(req.body?.checklist),
      images: sanitizeInspectionImages(req.body?.images),
      overallVerdict,
      recommendation: safeString(req.body?.recommendation),
      vinSpecs: sanitizeVinSpecs(req.body?.vinSpecs),
      vinMatchStatus,
      vinDiscrepancyNotes: safeString(req.body?.vinDiscrepancyNotes),
    });
    res.status(201).json(normalizeInspectionReport(row));
  } catch {
    sendError(res, 500, 'Could not save inspection report.');
  }
});

app.patch('/api/inspection-reports/:id', requireAuth, requireRole('inspector'), async (req, res) => {
  const id = String(req.params.id || '').trim();
  if (!id) return sendError(res, 400, 'Report ID is required.');
  try {
    const existing = await getItem(tables.inspectionReports, id);
    if (!existing) return sendError(res, 404, 'Inspection report not found.');
    if (String(existing.accountId || '') !== String(req.auth.inspectorId || '')) {
      return sendError(res, 403, 'You can only edit your own inspection reports.');
    }
    const requestedVerdict = safeString(req.body?.overallVerdict || existing.overallVerdict);
    const overallVerdict = ALLOWED_VERDICTS.has(requestedVerdict) ? requestedVerdict : (existing.overallVerdict || 'Pending');
    const requestedVinStatus = safeString(req.body?.vinMatchStatus ?? existing.vinMatchStatus);
    const vinMatchStatus = ALLOWED_VIN_MATCH_STATUSES.has(requestedVinStatus)
      ? requestedVinStatus
      : (existing.vinMatchStatus || 'Not Checked');
    const updated = await patchItem(tables.inspectionReports, id, {
      companyName: safeString(req.body?.companyName ?? existing.companyName),
      inspectorName: safeString(req.body?.inspectorName ?? existing.inspectorName),
      vehicleMake: safeString(req.body?.vehicleMake ?? existing.vehicleMake),
      vehicleModel: safeString(req.body?.vehicleModel ?? existing.vehicleModel),
      year: safeString(req.body?.year ?? existing.year),
      color: safeString(req.body?.color ?? existing.color),
      vehicleLabel: safeString(req.body?.vehicleLabel ?? existing.vehicleLabel),
      vehicleRegNo: safeString(req.body?.vehicleRegNo ?? existing.vehicleRegNo),
      vin: safeString(req.body?.vin ?? existing.vin),
      mileage: safeString(req.body?.mileage ?? existing.mileage),
      transmission: safeString(req.body?.transmission ?? existing.transmission),
      fuelType: safeString(req.body?.fuelType ?? existing.fuelType),
      checklist: Array.isArray(req.body?.checklist) ? sanitizeInspectionChecklist(req.body.checklist) : existing.checklist,
      images: Array.isArray(req.body?.images) ? sanitizeInspectionImages(req.body.images) : existing.images,
      overallVerdict,
      recommendation: safeString(req.body?.recommendation ?? existing.recommendation),
      vinSpecs: req.body?.vinSpecs !== undefined ? sanitizeVinSpecs(req.body.vinSpecs) : (existing.vinSpecs || null),
      vinMatchStatus,
      vinDiscrepancyNotes: safeString(req.body?.vinDiscrepancyNotes ?? existing.vinDiscrepancyNotes),
    });
    res.json(normalizeInspectionReport(updated));
  } catch {
    sendError(res, 500, 'Could not update inspection report.');
  }
});

app.get('/api/inspection-reports', requireAuth, requireRole('inspector'), async (req, res) => {
  const accountId = String(req.query.accountId || '');
  if (!accountId) return sendError(res, 400, 'accountId is required.');
  if (accountId !== String(req.auth.inspectorId || '')) return sendError(res, 403, 'You can only view your own reports.');
  try {
    const rows = await queryItems(tables.inspectionReports, 'accountId-index', 'accountId = :accountId', { ':accountId': accountId }, undefined, 1000);
    res.json(rows.sort((a, b) => String(b.inspectedAt || '').localeCompare(String(a.inspectedAt || ''))).map(normalizeInspectionReport));
  } catch {
    sendError(res, 500, 'Could not load inspection reports.');
  }
});

app.get('/robots.txt', (req, res) => {
  const origin = resolveSiteOrigin(req);
  res.setHeader('Content-Type', 'text/plain; charset=utf-8');
  res.setHeader('Cache-Control', 'public, max-age=3600');
  res.send(buildRobotsTxt(origin));
});

app.get('/sitemap.xml', (req, res) => {
  const origin = resolveSiteOrigin(req);
  res.setHeader('Content-Type', 'application/xml; charset=utf-8');
  res.setHeader('Cache-Control', 'public, max-age=3600');
  res.send(buildSitemapXml(origin));
});

app.get('/llms.txt', (req, res) => {
  const origin = resolveSiteOrigin(req);
  res.setHeader('Content-Type', 'text/markdown; charset=utf-8');
  res.setHeader('Cache-Control', 'public, max-age=3600');
  res.send(buildLlmsTxt(origin));
});

function resolveActiveDistDir() {
  return candidateDistDirs.find((dir) => fs.existsSync(path.join(dir, 'index.html'))) || null;
}

for (const dir of candidateDistDirs) {
  app.use(express.static(dir, { index: false, maxAge: '7d' }));
}

let viteMiddlewarePromise = null;

function ensureViteMiddleware() {
  if (viteMiddlewarePromise) return viteMiddlewarePromise;
  viteMiddlewarePromise = import('vite')
    .then(({ createServer: createViteServer }) =>
      createViteServer({
        root: path.resolve(__dirname, '../../biltronix-react'),
        server: { middlewareMode: true, hmr: false, ws: false, allowedHosts: true },
        appType: 'spa',
      })
    )
    .then((vite) => vite.middlewares)
    .catch((err) => {
      console.warn('[AI Studio] Vite middleware fallback unavailable:', err?.message || err);
      viteMiddlewarePromise = null;
      return null;
    });
  return viteMiddlewarePromise;
}

app.use(async (req, res, next) => {
  try {
    if (req.path.startsWith('/api/')) return next();

    const activeDir = resolveActiveDistDir();
    if (activeDir) {
      if (req.path.startsWith('/assets/')) return next();
      try {
        const indexPath = path.join(activeDir, 'index.html');
        const template = fs.readFileSync(indexPath, 'utf8');
        const origin = resolveSiteOrigin(req);
        const dynamicData = {};

        if (req.path === '/sales' || req.path === '/sales/') {
          const rows = await listItems(tables.stockItems, { limit: 60 }).catch(() => []);
          dynamicData.stockItems = rows.map(normalizeStockItem);
        } else if (req.path === '/car-tips' || req.path === '/car-tips/') {
          const rows = await listItems(tables.carTips, { limit: 40 }).catch(() => []);
          dynamicData.carTips = rows.sort(sortByOrderThenCreated).map(normalizeCarTip);
        }

        const seo = getRouteSeoPayload(req.path, origin, dynamicData);
        const html = injectSeoIntoHtml(template, seo);
        if (seo.robots.includes('noindex')) {
          res.setHeader('X-Robots-Tag', seo.robots);
          res.setHeader('Cache-Control', 'no-store, private');
        } else {
          res.setHeader('Cache-Control', 'no-cache');
        }
        res.setHeader('Content-Type', 'text/html; charset=utf-8');
        return res.send(html);
      } catch {
        return res.sendFile(path.join(activeDir, 'index.html'));
      }
    }

    if (nodeEnv !== 'production') {
      const viteMiddleware = await ensureViteMiddleware();
      if (viteMiddleware) {
        return viteMiddleware(req, res, next);
      }
    }

    return next();
  } catch (err) {
    return next(err);
  }
});

app.use((err, _req, res, _next) => {
  if (err && (err.type === 'entity.too.large' || err.status === 413)) {
    return sendError(res, 413, 'Request payload is too large.');
  }
  if (err && err.type === 'entity.parse.failed') {
    return sendError(res, 400, 'Invalid JSON request body.');
  }
  sendError(res, 500, 'Unexpected server error.');
});

process.on('unhandledRejection', (reason) => {
  console.warn('[Biltronix] Unhandled rejection:', reason instanceof Error ? reason.message : reason);
});

app.listen(port, '0.0.0.0', () => {
  console.log(`Biltronix app running at http://0.0.0.0:${port}`);

  if (!resolveActiveDistDir() && nodeEnv !== 'production') {
    ensureViteMiddleware().catch(() => {});
  }

  seedStoreHighlights().catch((err) => {
    console.warn('Background highlight seeding skipped:', err?.message || err);
  });
});
