
const apiBase = (import.meta.env.VITE_API_BASE_URL || '/api').replace(/\/$/, '');

export function resolveApiUrl(urlOrPath) {
  const raw = String(urlOrPath || '').trim();
  if (!raw) return '';
  if (/^https?:\/\//i.test(raw)) return raw;
  if (raw.startsWith('/api/')) return `${apiBase}${raw.slice(4)}`;
  if (raw === '/api') return apiBase;
  if (raw.startsWith('/')) return `${apiBase}${raw}`;
  return `${apiBase}/${raw}`;
}

function normalizeStockItemUrls(item) {
  if (!item || typeof item !== 'object') return item;
  if (!item.scanReportDownloadUrl) return item;
  return {
    ...item,
    scanReportDownloadUrl: resolveApiUrl(item.scanReportDownloadUrl),
  };
}

const ADMIN_ACCESS_TOKEN_KEY = 'biltronix_admin_access_token';
const ADMIN_REFRESH_TOKEN_KEY = 'biltronix_admin_refresh_token';
const INSPECTOR_ACCESS_TOKEN_KEY = 'biltronix_inspector_access_token';
const INSPECTOR_REFRESH_TOKEN_KEY = 'biltronix_inspector_refresh_token';

function toNumber(value, fallback = 0) {
  const parsed = Number.parseInt(String(value), 10);
  return Number.isFinite(parsed) ? parsed : fallback;
}

function readStorage(key) {
  try {
    return window.localStorage.getItem(key) || '';
  } catch {
    return '';
  }
}

function writeStorage(key, value) {
  try {
    if (!value) {
      window.localStorage.removeItem(key);
      return;
    }
    window.localStorage.setItem(key, value);
  } catch {
    // ignore
  }
}

function getAccessToken(auth) {
  return auth === 'admin' ? readStorage(ADMIN_ACCESS_TOKEN_KEY) : readStorage(INSPECTOR_ACCESS_TOKEN_KEY);
}

function getRefreshToken(auth) {
  return auth === 'admin' ? readStorage(ADMIN_REFRESH_TOKEN_KEY) : readStorage(INSPECTOR_REFRESH_TOKEN_KEY);
}

function setTokens(auth, accessToken, refreshToken) {
  if (auth === 'admin') {
    writeStorage(ADMIN_ACCESS_TOKEN_KEY, String(accessToken || ''));
    writeStorage(ADMIN_REFRESH_TOKEN_KEY, String(refreshToken || ''));
    return;
  }
  writeStorage(INSPECTOR_ACCESS_TOKEN_KEY, String(accessToken || ''));
  writeStorage(INSPECTOR_REFRESH_TOKEN_KEY, String(refreshToken || ''));
}

function clearTokens(auth) {
  if (auth === 'admin') {
    writeStorage(ADMIN_ACCESS_TOKEN_KEY, '');
    writeStorage(ADMIN_REFRESH_TOKEN_KEY, '');
    return;
  }
  writeStorage(INSPECTOR_ACCESS_TOKEN_KEY, '');
  writeStorage(INSPECTOR_REFRESH_TOKEN_KEY, '');
}

async function refreshAccessToken(auth) {
  const refreshToken = getRefreshToken(auth);
  if (!refreshToken) return false;

  const response = await fetch(`${apiBase}/auth/refresh`, {
    method: 'POST',
    headers: { 'Content-Type': 'application/json' },
    body: JSON.stringify({ role: auth, refreshToken }),
  });

  const payload = await response.json().catch(() => ({}));
  if (!response.ok || !payload?.accessToken || !payload?.refreshToken) {
    clearTokens(auth);
    return false;
  }

  setTokens(auth, payload.accessToken, payload.refreshToken);
  return true;
}

async function fileToDataUrl(file) {
  if (!file) return '';
  if (typeof file === 'string') return file;
  const rawDataUrl = await new Promise((resolve, reject) => {
    const reader = new FileReader();
    reader.onload = () => resolve(String(reader.result || ''));
    reader.onerror = reject;
    reader.readAsDataURL(file);
  });

  // Compress/resize large photos so multi-image uploads stay fast and under API limits
  if (!rawDataUrl.startsWith('data:image/') || rawDataUrl.length < 320_000) {
    return rawDataUrl;
  }

  try {
    return await new Promise((resolve) => {
      const img = new Image();
      img.onload = () => {
        const maxDim = 1400;
        let { width, height } = img;
        if (width > maxDim || height > maxDim) {
          const scale = Math.min(maxDim / width, maxDim / height);
          width = Math.max(1, Math.round(width * scale));
          height = Math.max(1, Math.round(height * scale));
        }
        const canvas = document.createElement('canvas');
        canvas.width = width;
        canvas.height = height;
        const ctx = canvas.getContext('2d');
        if (!ctx) {
          resolve(rawDataUrl);
          return;
        }
        ctx.drawImage(img, 0, 0, width, height);
        const compressed = canvas.toDataURL('image/jpeg', 0.82);
        resolve(compressed && compressed.length < rawDataUrl.length ? compressed : rawDataUrl);
      };
      img.onerror = () => resolve(rawDataUrl);
      img.src = rawDataUrl;
    });
  } catch {
    return rawDataUrl;
  }
}

async function filesToDataUrls(files) {
  const safeFiles = Array.isArray(files) ? files.filter(Boolean) : [];
  if (safeFiles.length === 0) return [];
  return Promise.all(safeFiles.map((file) => fileToDataUrl(file)));
}

async function api(path, options = {}) {
  if (options.auth) {
    let accessToken = getAccessToken(options.auth);
    if (!accessToken && getRefreshToken(options.auth)) {
      const refreshed = await refreshAccessToken(options.auth);
      accessToken = refreshed ? getAccessToken(options.auth) : '';
    }
    if (accessToken) options = { ...options, headers: { ...(options.headers || {}), Authorization: `Bearer ${accessToken}` } };
  }

  const headers = {
    'Content-Type': 'application/json',
    ...(options.headers || {}),
  };

  const response = await fetch(`${apiBase}${path}`, {
    method: options.method || 'GET',
    headers,
    body: options.body ? JSON.stringify(options.body) : undefined,
  });

  const contentType = response.headers.get('content-type') || '';
  if (contentType.includes('text/html')) {
    throw new Error('API endpoint returned HTML instead of JSON. Set VITE_API_BASE_URL to your deployed backend API URL.');
  }
  const payload = contentType.includes('application/json') ? await response.json() : null;

  if (!response.ok && response.status === 401 && options.auth && !options.retrying) {
    const refreshed = await refreshAccessToken(options.auth);
    if (refreshed) {
      return api(path, { ...options, retrying: true });
    }
    throw new Error('Session expired. Please log in again.');
  }

  if (!response.ok) {
    const message = payload?.error || `Request failed (${response.status})`;
    throw new Error(message);
  }

  return payload;
}

export function hasAuthError(error, kind) {
  if (!(error instanceof Error)) return false;
  if (kind === 'session') return error.message === 'Session expired. Please log in again.';
  return error.message === 'Session expired. Please log in again.' || /token|unauthorized|login/i.test(error.message);
}

export const hasSanityConfig = true;
export const canWriteSanity = true;
export const sanityClient = null;

export function hasAdminSession() {
  return Boolean(readStorage(ADMIN_ACCESS_TOKEN_KEY) || readStorage(ADMIN_REFRESH_TOKEN_KEY));
}

export async function clearAdminSession() {
  const refreshToken = readStorage(ADMIN_REFRESH_TOKEN_KEY);
  clearTokens('admin');
  if (refreshToken) {
    await fetch(`${apiBase}/auth/logout`, {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({ role: 'admin', refreshToken }),
    }).catch(() => undefined);
  }
}

export async function clearInspectorSession() {
  const refreshToken = readStorage(INSPECTOR_REFRESH_TOKEN_KEY);
  clearTokens('inspector');
  if (refreshToken) {
    await fetch(`${apiBase}/auth/logout`, {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({ role: 'inspector', refreshToken }),
    }).catch(() => undefined);
  }
}

export async function adminLogin(email, password) {
  const result = await api('/admin/login', {
    method: 'POST',
    body: {
      email: String(email || '').trim().toLowerCase(),
      password: String(password || ''),
    },
  });
  setTokens('admin', result?.accessToken, result?.refreshToken);
  return Boolean(result?.success && result?.accessToken && result?.refreshToken);
}

export async function fetchAdminDashboardData() {
  const data = await api('/dashboard', { auth: 'admin' });
  return {
    bookings: Array.isArray(data?.bookings) ? data.bookings : [],
    orders: Array.isArray(data?.orders) ? data.orders : [],
    inventory: Array.isArray(data?.inventory) ? data.inventory.map(normalizeStockItemUrls) : [],
  };
}

export async function fetchCarTips(limit = 6) {
  const tips = await api(`/car-tips?limit=${encodeURIComponent(limit)}`);
  return Array.isArray(tips) ? tips : [];
}

export async function createCarTip(payload) {
  const imageUrl = payload.imageFile ? await fileToDataUrl(payload.imageFile) : '';
  return api('/car-tips', {
    method: 'POST',
    auth: 'admin',
    body: { title: payload.title || '', body: payload.body || '', category: payload.category || 'General', imageUrl, order: toNumber(payload.order, 999) },
  });
}

export async function updateCarTip(tipId, updates) {
  const imageUrl = updates.imageFile ? await fileToDataUrl(updates.imageFile) : updates.imageUrl || '';
  return api(`/car-tips/${encodeURIComponent(tipId)}`, {
    method: 'PATCH',
    auth: 'admin',
    body: { title: updates.title || '', body: updates.body || '', category: updates.category || 'General', imageUrl, order: toNumber(updates.order, 999) },
  });
}

export async function deleteCarTip(tipId) {
  await api(`/car-tips/${encodeURIComponent(tipId)}`, { method: 'DELETE', auth: 'admin' });
  return String(tipId);
}

export async function fetchStoreHighlights(limit = 6) {
  const highlights = await api(`/store-highlights?limit=${encodeURIComponent(limit)}`);
  return Array.isArray(highlights) ? highlights : [];
}

export async function fetchStockItems(limit = 300) {
  const items = await api(`/stock-items?limit=${encodeURIComponent(limit)}`);
  return Array.isArray(items) ? items.map(normalizeStockItemUrls) : [];
}

const MAX_SCAN_PDF_BYTES = 8 * 1024 * 1024;

async function pdfFileToDataUrl(file) {
  if (!file) return '';
  if (typeof file === 'string') return file;
  const isPdfType = file.type === 'application/pdf' || String(file.name || '').toLowerCase().endsWith('.pdf');
  if (!isPdfType) {
    throw new Error('Scan report must be a PDF file (.pdf).');
  }
  if (file.size > MAX_SCAN_PDF_BYTES) {
    throw new Error('Scan report PDF must be under 8 MB.');
  }
  const dataUrl = await new Promise((resolve, reject) => {
    const reader = new FileReader();
    reader.onload = () => resolve(String(reader.result || ''));
    reader.onerror = reject;
    reader.readAsDataURL(file);
  });
  if (!dataUrl.startsWith('data:application/pdf;base64,')) {
    // Some browsers emit application/octet-stream for PDFs; normalize prefix safely (server validates %PDF- header)
    const commaIdx = dataUrl.indexOf(',');
    if (commaIdx !== -1) {
      return `data:application/pdf;base64,${dataUrl.slice(commaIdx + 1)}`;
    }
    throw new Error('Could not read scan report PDF.');
  }
  return dataUrl;
}

export async function createStockItem(payload) {
  const [primaryImageUrl, featureImageUrl, newOtherImageUrls, scanReportPdfDataUrl] = await Promise.all([
    payload.primaryImageFile ? fileToDataUrl(payload.primaryImageFile) : Promise.resolve(payload.primaryImageUrl || ''),
    payload.featureImageFile ? fileToDataUrl(payload.featureImageFile) : Promise.resolve(payload.featureImageUrl || ''),
    filesToDataUrls(payload.otherImageFiles),
    payload.scanReportFile ? pdfFileToDataUrl(payload.scanReportFile) : Promise.resolve(''),
  ]);

  const existingOthers = Array.isArray(payload.otherImageUrls) ? payload.otherImageUrls.filter(Boolean) : [];
  const otherImageUrls = [...existingOthers, ...newOtherImageUrls].slice(0, 10);

  return normalizeStockItemUrls(await api('/stock-items', {
    method: 'POST',
    auth: 'admin',
    body: {
      name: payload.name,
      description: payload.description || '',
      primaryImageUrl,
      featureImageUrl,
      otherImageUrls,
      soldOut: Boolean(payload.soldOut),
      category: payload.category,
      stock: toNumber(payload.stock),
      sold: toNumber(payload.sold),
      unitPrice: toNumber(payload.unitPrice),
      offerPrice: payload.offerPrice === undefined ? 0 : toNumber(payload.offerPrice),
      color: payload.color || '',
      mileage: payload.mileage || '',
      make: payload.make || '',
      model: payload.model || '',
      year: toNumber(payload.year),
      compatibleYears: payload.compatibleYears || '',
      partNumber: payload.partNumber || '',
      engineSpec: payload.engineSpec || '',
      warranty: payload.warranty || '',
      condition: payload.condition || '',
      transmission: payload.transmission || '',
      fuelType: payload.fuelType || '',
      vin: String(payload.vin || '').trim().toUpperCase(),
      vinSpecs: payload.vinSpecs || null,
      scanReportPdfDataUrl,
      scanReportFileName: payload.scanReportFile ? payload.scanReportFile.name : (payload.scanReportFileName || ''),
    },
  }));
}

export async function updateStockItem(itemId, updates) {
  const body = { ...updates };
  if (updates.primaryImageFile) {
    body.primaryImageUrl = await fileToDataUrl(updates.primaryImageFile);
  }
  if (updates.featureImageFile) {
    body.featureImageUrl = await fileToDataUrl(updates.featureImageFile);
  }
  if (Array.isArray(updates.otherImageFiles) || Array.isArray(updates.otherImageUrls)) {
    const newUrls = await filesToDataUrls(updates.otherImageFiles || []);
    const keptUrls = Array.isArray(updates.otherImageUrls) ? updates.otherImageUrls.filter(Boolean) : [];
    body.otherImageUrls = [...keptUrls, ...newUrls].slice(0, 10);
  }
  if (updates.scanReportFile) {
    body.scanReportPdfDataUrl = await pdfFileToDataUrl(updates.scanReportFile);
    body.scanReportFileName = updates.scanReportFile.name || updates.scanReportFileName || 'scan-report.pdf';
    body.removeScanReport = false;
  } else if (updates.removeScanReport) {
    body.removeScanReport = true;
    delete body.scanReportPdfDataUrl;
  }
  delete body.primaryImageFile;
  delete body.featureImageFile;
  delete body.otherImageFiles;
  delete body.scanReportFile;
  if (body.vin !== undefined) {
    body.vin = String(body.vin || '').trim().toUpperCase();
  }
  return normalizeStockItemUrls(
    await api(`/stock-items/${encodeURIComponent(itemId)}`, { method: 'PATCH', auth: 'admin', body })
  );
}

export async function setStockItemSoldStatus(itemId, soldOut) {
  return api(`/stock-items/${encodeURIComponent(itemId)}/sold-status`, { method: 'PATCH', auth: 'admin', body: { soldOut: Boolean(soldOut) } });
}

export async function deleteStockItem(itemId) {
  await api(`/stock-items/${encodeURIComponent(itemId)}`, { method: 'DELETE', auth: 'admin' });
  return String(itemId);
}

export async function createBookingRequest(payload) {
  return api('/bookings', {
    method: 'POST',
    body: {
      customer: payload.customer,
      service: payload.service,
      date: payload.date,
      whatsappNumber: payload.whatsappNumber || '',
      vehicle: payload.vehicle || '',
      email: payload.email || '',
      note: payload.note || '',
    },
  });
}

export async function createInspectorAccount(payload) {
  const response = await api('/inspectors/register', {
    method: 'POST',
    body: {
      fullName: payload.fullName,
      email: payload.email,
      password: payload.password,
      phone: payload.phone,
      companyName: payload.companyName,
      companyAddress: payload.companyAddress,
      signatureDataUrl: payload.signatureDataUrl || '',
      companyLogoDataUrl: payload.companyLogoDataUrl || '',
    },
  });
  setTokens('inspector', response?.accessToken, response?.refreshToken);
  return response?.account || null;
}

export async function loginInspectorAccount(email, password) {
  const response = await api('/inspectors/login', {
    method: 'POST',
    body: { email, password },
  });
  setTokens('inspector', response?.accessToken, response?.refreshToken);
  return response?.account || null;
}

export async function requestInspectorPasswordReset(email) {
  return api('/inspectors/password-reset/request', {
    method: 'POST',
    body: { email: String(email || '').trim().toLowerCase() },
  });
}

export async function confirmInspectorPasswordReset(email, otp, newPassword) {
  return api('/inspectors/password-reset/confirm', {
    method: 'POST',
    body: {
      email: String(email || '').trim().toLowerCase(),
      otp: String(otp || '').trim(),
      newPassword: String(newPassword || ''),
    },
  });
}

export async function updateInspectorAccount(accountId, updates) {
  return api(`/inspectors/${encodeURIComponent(accountId)}`, {
    method: 'PATCH',
    auth: 'inspector',
    body: {
      fullName: updates.fullName || '',
      email: updates.email || '',
      phone: updates.phone || '',
      companyName: updates.companyName || '',
      companyAddress: updates.companyAddress || '',
      signatureDataUrl: updates.signatureDataUrl || '',
      companyLogoDataUrl: updates.companyLogoDataUrl || '',
    },
  });
}

export async function decodeVehicleVin(vin, role = 'inspector') {
  return api(`/vin-decode/${encodeURIComponent(String(vin || '').trim().toUpperCase())}`, {
    method: 'GET',
    auth: role === 'admin' ? 'admin' : 'inspector',
  });
}

export async function decodeAdminVehicleVin(vin) {
  return decodeVehicleVin(vin, 'admin');
}

export async function createInspectionReport(payload) {
  return api('/inspection-reports', {
    method: 'POST',
    auth: 'inspector',
    body: {
      accountId: payload.accountId,
      companyName: payload.companyName,
      inspectorName: payload.inspectorName,
      vehicleMake: payload.vehicleMake || '',
      vehicleModel: payload.vehicleModel || '',
      year: payload.year || '',
      color: payload.color || '',
      vehicleLabel: payload.vehicleLabel,
      vehicleRegNo: payload.vehicleRegNo || '',
      vin: payload.vin || '',
      mileage: payload.mileage || '',
      transmission: payload.transmission || '',
      fuelType: payload.fuelType || '',
      inspectedAt: payload.inspectedAt,
      checklist: payload.checklist || [],
      images: payload.images || [],
      overallVerdict: payload.overallVerdict || 'Pending',
      recommendation: payload.recommendation || '',
      vinSpecs: payload.vinSpecs || null,
      vinMatchStatus: payload.vinMatchStatus || 'Not Checked',
      vinDiscrepancyNotes: payload.vinDiscrepancyNotes || '',
    },
  });
}

export async function updateInspectionReport(reportId, payload) {
  return api(`/inspection-reports/${encodeURIComponent(reportId)}`, {
    method: 'PATCH',
    auth: 'inspector',
    body: {
      companyName: payload.companyName,
      inspectorName: payload.inspectorName,
      vehicleMake: payload.vehicleMake || '',
      vehicleModel: payload.vehicleModel || '',
      year: payload.year || '',
      color: payload.color || '',
      vehicleLabel: payload.vehicleLabel,
      vehicleRegNo: payload.vehicleRegNo || '',
      vin: payload.vin || '',
      mileage: payload.mileage || '',
      transmission: payload.transmission || '',
      fuelType: payload.fuelType || '',
      checklist: payload.checklist || [],
      images: payload.images || [],
      overallVerdict: payload.overallVerdict || 'Pending',
      recommendation: payload.recommendation || '',
      vinSpecs: payload.vinSpecs || null,
      vinMatchStatus: payload.vinMatchStatus || 'Not Checked',
      vinDiscrepancyNotes: payload.vinDiscrepancyNotes || '',
    },
  });
}

export async function fetchInspectionReportsByAccount(accountId) {
  const docs = await api(`/inspection-reports?accountId=${encodeURIComponent(accountId)}`, { auth: 'inspector' });
  return Array.isArray(docs) ? docs : [];
}
