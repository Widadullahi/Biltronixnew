import React, { useEffect, useMemo, useState } from 'react';
import { Link, useLocation, useNavigate } from 'react-router-dom';
import jsPDF from 'jspdf';
import autoTable from 'jspdf-autotable';
import SiteHeader from '../components/layout/SiteHeader.jsx';
import FloatingWhatsApp from '../components/static/FloatingWhatsApp.jsx';
import {
  clearInspectorSession,
  confirmInspectorPasswordReset,
  createInspectionReport,
  createInspectorAccount,
  decodeVehicleVin,
  fetchInspectionReportsByAccount,
  loginInspectorAccount,
  requestInspectorPasswordReset,
  updateInspectionReport,
  updateInspectorAccount,
} from '../lib/sanityClient.js';
import { OTHER_OPTION, VEHICLE_MAKES, VEHICLE_MODELS_BY_MAKE } from '../lib/vehicleOptions.js';
import { BUSINESS_EMAIL, GOOGLE_BOOKING_FORM_URL } from '../lib/contactConfig.js';

const CHECK_SECTIONS = [
  { title: 'Exterior Inspection', items: ['Body Condition', 'Headlights', 'Glass & Mirrors', 'Tires', 'License Plates'] },
  { title: 'Interior Inspection', items: ['Seatbelts', 'Dashboard', 'Controls', 'Seats & Upholstery', 'Floor Mats'] },
  { title: 'Engine Compartment', items: ['Fluid Levels', 'Belts & Hoses', 'Battery', 'Engine Condition', 'Transmission Condition'] },
  { title: 'Undercarriage Inspection', items: ['Exhaust System', 'Suspension', 'Brakes', 'Steering'] },
  { title: 'Safety Equipment', items: ['Spare Tire & Tools', 'Jack', 'Warning Triangles', 'First Aid Kit'] },
  { title: 'Vehicle Documentation', items: ['Registration', 'Insurance', 'Service Records', 'Owner Manual'] },
  { title: 'Compliance & Emissions', items: ['Emission Control', 'Inspection Sticker', 'Local Compliance'] },
];

const VERDICT_OPTIONS = ['Excellent', 'Good', 'Fair', 'Poor'];
const CHECKLIST_STATUSES = ['Good', 'Needs Attention', 'Poor'];
const VIN_MATCH_STATUS_OPTIONS = [
  'Not Checked',
  'Matches Physical Vehicle',
  'Minor Discrepancy (Repaint / Trim)',
  'Major Discrepancy (Spec / Swap)',
];
const VIN_REGEX = /^[A-HJ-NPR-Z0-9]{17}$/;
const REG_NUMBER_REGEX = /^[A-Z]{3}-?\d{3}-?[A-Z]{2}$/;

function mapNhtsaTransmission(raw) {
  const val = String(raw || '').toLowerCase();
  if (!val) return '';
  if (val.includes('manual')) return 'Manual';
  if (val.includes('auto') || val.includes('cvt') || val.includes('dct') || val.includes('dual')) {
    return 'Automatic';
  }
  return '';
}

function mapNhtsaFuel(raw) {
  const val = String(raw || '').toLowerCase();
  if (!val) return '';
  if (val.includes('hybrid')) return 'Hybrid';
  if (val.includes('electric')) return 'Electric';
  if (val.includes('diesel')) return 'Diesel';
  if (val.includes('gas') || val.includes('petrol') || val.includes('flex')) return 'Petrol';
  return '';
}

const INPUT_CLASS =
  'w-full rounded-xl border border-slate-200 bg-white px-4 py-3 text-sm text-slate-900 placeholder:text-slate-400 outline-none transition focus:border-primary focus:ring-2 focus:ring-primary/15';

function normalizeRegNumber(input) {
  return String(input || '')
    .toUpperCase()
    .trim()
    .replace(/[–—−]/g, '-')
    .replace(/\s+/g, '');
}

function defaultChecklist() {
  return CHECK_SECTIONS.flatMap((section) =>
    section.items.map((label) => ({ section: section.title, label, status: 'Good', note: '' }))
  );
}

function readFileAsDataUrl(file) {
  return new Promise((resolve, reject) => {
    const reader = new FileReader();
    reader.onload = () => resolve(String(reader.result || ''));
    reader.onerror = reject;
    reader.readAsDataURL(file);
  });
}

function imageFormat(dataUrl) {
  if (dataUrl.startsWith('data:image/png')) return 'PNG';
  if (dataUrl.startsWith('data:image/webp')) return 'WEBP';
  return 'JPEG';
}

function verdictBadgeClass(verdict) {
  switch (String(verdict || '').toLowerCase()) {
    case 'excellent':
      return 'bg-emerald-50 text-emerald-700 border-emerald-200';
    case 'good':
      return 'bg-sky-50 text-sky-700 border-sky-200';
    case 'fair':
      return 'bg-amber-50 text-amber-700 border-amber-200';
    case 'poor':
      return 'bg-rose-50 text-rose-700 border-rose-200';
    default:
      return 'bg-slate-100 text-slate-700 border-slate-200';
  }
}

function createReportPdf(report, account) {
  const doc = new jsPDF({ unit: 'pt', format: 'a4' });
  const pageWidth = doc.internal.pageSize.getWidth();
  const pageHeight = doc.internal.pageSize.getHeight();
  const watermarkLabel = String(account.companyName || 'Inspection').trim() || 'Inspection';

  const decoratedPages = new Set();

  const drawDiagonalWatermark = () => {
    doc.setTextColor(232, 238, 248);
    doc.setFontSize(52);
    doc.text(watermarkLabel, pageWidth / 2, pageHeight / 2 + 20, { align: 'center', angle: -30 });
  };

  const drawFrame = (pageNumber = doc.getCurrentPageInfo().pageNumber) => {
    if (decoratedPages.has(pageNumber)) return;
    decoratedPages.add(pageNumber);

    doc.setFillColor(255, 255, 255);
    doc.rect(0, 0, pageWidth, pageHeight, 'F');
    drawDiagonalWatermark();
    doc.setDrawColor(20, 48, 95);
    doc.setLineWidth(1.2);
    doc.roundedRect(20, 20, pageWidth - 40, pageHeight - 40, 10, 10);
    doc.setFillColor(20, 48, 95);
    doc.rect(28, 28, pageWidth - 56, 82, 'F');
    doc.setTextColor(255, 255, 255);
    doc.setFontSize(20);
    doc.text(account.companyName || 'Company Name', 40, 60);
    if (account.companyLogoDataUrl) {
      try {
        doc.setDrawColor(255, 255, 255);
        doc.roundedRect(pageWidth - 112, 38, 68, 52, 8, 8);
        doc.addImage(account.companyLogoDataUrl, imageFormat(account.companyLogoDataUrl), pageWidth - 108, 42, 60, 44);
      } catch {
        // ignore
      }
    }
    doc.setFontSize(10);
    doc.text(account.companyAddress || '', 40, 78, { maxWidth: pageWidth - 180 });
    doc.text(`Inspector: ${account.fullName || ''} | WhatsApp: ${account.phone || ''}`, 40, 98);
  };

  drawFrame(1);

  doc.setTextColor(20, 48, 95);
  doc.setFontSize(16);
  doc.text('Pre-Purchase Vehicle Inspection Report', 30, 134);
  doc.setFontSize(10);
  doc.text(`Date: ${new Date(report.inspectedAt).toLocaleString()}`, 30, 150);
  doc.text(`Vehicle (Physical): ${report.vehicleLabel || '-'}`, 30, 164);
  doc.text(`Exterior Color: ${report.color || '-'}`, 320, 164);
  doc.text(`Registration: ${report.vehicleRegNo || '-'}`, 30, 178);
  doc.text(`VIN: ${report.vin || '-'}`, 30, 192);
  doc.text(`Mileage: ${report.mileage || '-'} km`, 260, 192);
  doc.text(`Transmission: ${report.transmission || '-'}`, 30, 206);
  doc.text(`Fuel Type: ${report.fuelType || '-'}`, 260, 206);
  doc.text(`Overall Verdict: ${report.overallVerdict || '-'}`, 30, 220);

  let nextTableY = 236;

  const vinSpecs = report.vinSpecs && typeof report.vinSpecs === 'object' ? report.vinSpecs : null;
  const hasVinVerification =
    Boolean(vinSpecs) ||
    Boolean(report.vinDiscrepancyNotes) ||
    (report.vinMatchStatus && report.vinMatchStatus !== 'Not Checked');

  if (hasVinVerification) {
    doc.setFontSize(11);
    doc.setTextColor(20, 48, 95);
    doc.text('Factory VIN Specification (NHTSA) vs. Physical Inspection', 30, nextTableY);
    nextTableY += 8;

    const comparisonRows = [];
    if (vinSpecs) {
      comparisonRows.push([
        'Make / Model / Year',
        [vinSpecs.year, vinSpecs.make, vinSpecs.model, vinSpecs.trim].filter(Boolean).join(' ') || '-',
        report.vehicleLabel || '-',
      ]);
      comparisonRows.push([
        'Transmission',
        vinSpecs.transmission || '-',
        report.transmission || '-',
      ]);
      comparisonRows.push([
        'Fuel Type',
        vinSpecs.fuelType || '-',
        report.fuelType || '-',
      ]);
      if (vinSpecs.engine) {
        comparisonRows.push(['Factory Engine', vinSpecs.engine, 'Verified during physical check']);
      }
      if (vinSpecs.bodyClass || vinSpecs.driveType) {
        comparisonRows.push([
          'Body & Drive',
          [vinSpecs.bodyClass, vinSpecs.driveType].filter(Boolean).join(' / ') || '-',
          report.color ? `Observed Color: ${report.color}` : '-',
        ]);
      }
      if (vinSpecs.airbags || vinSpecs.abs) {
        comparisonRows.push([
          'Factory Safety / Airbags',
          [vinSpecs.abs ? `ABS: ${vinSpecs.abs}` : '', vinSpecs.airbags].filter(Boolean).join(' | '),
          'See Safety & Interior checklist',
        ]);
      }
      if (vinSpecs.plantCountry) {
        comparisonRows.push(['Assembly Origin', vinSpecs.plantCountry, '-']);
      }
    }

    comparisonRows.push([
      'VIN Verification Status',
      report.vinMatchStatus || 'Not Checked',
      report.vinDiscrepancyNotes || 'No repaint or spec discrepancies noted.',
    ]);

    autoTable(doc, {
      startY: nextTableY,
      head: [['Attribute', 'Factory VIN Record (NHTSA)', 'Physical Inspection / Notes']],
      body: comparisonRows,
      theme: 'plain',
      styles: {
        fontSize: 8.2,
        cellPadding: 5,
        fillColor: false,
        textColor: [30, 41, 59],
        lineColor: [226, 232, 240],
        lineWidth: 0.4,
      },
      headStyles: { fillColor: [30, 58, 108], textColor: [255, 255, 255], fontStyle: 'bold' },
      margin: { top: 126, bottom: 36, left: 30, right: 30 },
      willDrawPage: (data) => {
        drawFrame(data.pageNumber);
      },
    });

    nextTableY = (doc.lastAutoTable ? doc.lastAutoTable.finalY : nextTableY + 90) + 14;
  }

  autoTable(doc, {
    startY: nextTableY,
    head: [['Section', 'Inspection Item', 'Status', 'Comments']],
    body: (report.checklist || []).map((item) => [item.section || '', item.label || '', item.status || '', item.note || '-']),
    theme: 'plain',
    styles: {
      fontSize: 8.5,
      cellPadding: 5.5,
      fillColor: false,
      textColor: [30, 41, 59],
      lineColor: [226, 232, 240],
      lineWidth: 0.4,
    },
    headStyles: { fillColor: [20, 48, 95], textColor: [255, 255, 255], fontStyle: 'bold' },
    margin: { top: 126, bottom: 36, left: 30, right: 30 },
    willDrawPage: (data) => {
      drawFrame(data.pageNumber);
    },
  });

  let y = (doc.lastAutoTable ? doc.lastAutoTable.finalY : 470) + 16;
  if (y + 50 > pageHeight - 40) {
    doc.addPage();
    drawFrame();
    y = 132;
  }
  doc.setFontSize(11);
  doc.setTextColor(20, 48, 95);
  doc.text('Recommendation', 30, y);
  doc.setFontSize(10);
  doc.setTextColor(60, 72, 94);
  const recommendationLines = doc.splitTextToSize(report.recommendation || 'No recommendation provided.', pageWidth - 70);
  doc.text(recommendationLines, 30, y + 15);
  y += recommendationLines.length * 12 + 26;

  const images = Array.isArray(report.images) ? report.images : [];
  if (images.length > 0) {
    const cardW = 250;
    const cardH = 150;
    const gapX = 18;
    const gapY = 22;
    const startX = 30;

    doc.setFontSize(11);
    doc.setTextColor(20, 48, 95);

    images.forEach((img, index) => {
      const col = index % 2;
      const isNewRow = col === 0;
      if (isNewRow && index > 0) y += cardH + gapY;
      if (y + cardH + 40 > pageHeight - 40) {
        doc.addPage();
        drawFrame();
        y = 138;
      }
      if (col === 0) doc.text('Inspection Image Attachments', 30, y - 10);
      const x = startX + col * (cardW + gapX);
      doc.setDrawColor(216, 224, 240);
      doc.roundedRect(x, y, cardW, cardH, 8, 8);
      try {
        doc.addImage(img, imageFormat(img), x + 6, y + 6, cardW - 12, cardH - 12);
      } catch {
        doc.setTextColor(180, 0, 0);
        doc.text('Image preview unavailable', x + 10, y + 20);
      }
    });

    y += cardH + 24;
  }

  if (y + 70 > pageHeight - 30) {
    doc.addPage();
    drawFrame();
    y = 140;
  }

  doc.setDrawColor(130, 140, 168);
  doc.line(30, y, 230, y);
  if (account.signatureDataUrl) {
    try {
      doc.addImage(account.signatureDataUrl, imageFormat(account.signatureDataUrl), 34, y - 45, 120, 36);
    } catch {
      // ignore
    }
  }

  doc.setTextColor(20, 48, 95);
  doc.setFontSize(10);
  doc.text(account.fullName || 'Inspector', 30, y + 14);
  doc.text(account.companyName || '', 30, y + 28);

  const fileId = (report.vehicleRegNo || report.vehicleLabel || 'vehicle').replace(/\s+/g, '-').toLowerCase();
  doc.save(`prepurchase-inspection-${fileId}.pdf`);
}

function PasswordVisibilityToggle({ visible, onToggle }) {
  return (
    <button
      type="button"
      onClick={onToggle}
      className="absolute right-3 top-1/2 -translate-y-1/2 text-slate-400 transition hover:text-slate-700"
      aria-label={visible ? 'Hide password' : 'Show password'}
    >
      {visible ? (
        <svg viewBox="0 0 24 24" className="h-5 w-5" fill="none" stroke="currentColor" strokeWidth="1.8">
          <path d="M2.5 12s3.5-6 9.5-6 9.5 6 9.5 6-3.5 6-9.5 6S2.5 12 2.5 12Z" />
          <circle cx="12" cy="12" r="3" />
        </svg>
      ) : (
        <svg viewBox="0 0 24 24" className="h-5 w-5" fill="none" stroke="currentColor" strokeWidth="1.8">
          <path d="M3 3l18 18" />
          <path d="M10.6 10.6A3 3 0 0 0 13.4 13.4" />
          <path d="M9.2 5.2A11.7 11.7 0 0 1 12 4c6 0 9.5 6 9.5 8a11.8 11.8 0 0 1-2.6 3.7" />
          <path d="M6.5 7.4A12.2 12.2 0 0 0 2.5 12s3.5 6 9.5 6c1.4 0 2.8-.2 4-.6" />
        </svg>
      )}
    </button>
  );
}

export default function InspectionPortalPage() {
  const inspectorAccountStorageKey = 'biltronix_inspector_account';
  const navigate = useNavigate();
  const location = useLocation();
  const [account, setAccount] = useState(null);
  const [authMode, setAuthMode] = useState('register');
  const [showResetForm, setShowResetForm] = useState(false);
  const [activeTab, setActiveTab] = useState(location.pathname.includes('/dashboard') ? 'dashboard' : 'dashboard');
  const [reports, setReports] = useState([]);
  const [loadingReports, setLoadingReports] = useState(false);
  const [message, setMessage] = useState('');
  const [error, setError] = useState('');

  // Library search & verdict filter
  const [recordQuery, setRecordQuery] = useState('');
  const [recordVerdictFilter, setRecordVerdictFilter] = useState('All');

  // Landing 3D showcase tilt
  const [heroTilt, setHeroTilt] = useState({ rotateX: 0, rotateY: 0 });

  const [registration, setRegistration] = useState({
    fullName: '',
    email: '',
    password: '',
    confirmPassword: '',
    phone: '',
    companyName: '',
    companyAddress: '',
    signatureDataUrl: '',
    companyLogoDataUrl: '',
  });

  const [loginData, setLoginData] = useState({ email: '', password: '' });
  const [resetEmail, setResetEmail] = useState('');
  const [resetOtp, setResetOtp] = useState('');
  const [resetPassword, setResetPassword] = useState('');
  const [resetConfirmPassword, setResetConfirmPassword] = useState('');
  const [showRegistrationPassword, setShowRegistrationPassword] = useState(false);
  const [showRegistrationConfirmPassword, setShowRegistrationConfirmPassword] = useState(false);
  const [showLoginPassword, setShowLoginPassword] = useState(false);
  const [showResetPassword, setShowResetPassword] = useState(false);
  const [showResetConfirmPassword, setShowResetConfirmPassword] = useState(false);
  const [resetBusy, setResetBusy] = useState(false);
  const [savingSettings, setSavingSettings] = useState(false);
  const [settings, setSettings] = useState({
    fullName: '',
    email: '',
    phone: '',
    companyName: '',
    companyAddress: '',
    signatureDataUrl: '',
    companyLogoDataUrl: '',
  });

  const [inspection, setInspection] = useState({
    vehicleMake: '',
    vehicleModel: '',
    year: '',
    color: '',
    vin: '',
    regNo: '',
    mileage: '',
    transmission: '',
    fuelType: '',
    overallVerdict: 'Good',
    recommendation: '',
    vinSpecs: null,
    vinMatchStatus: 'Not Checked',
    vinDiscrepancyNotes: '',
    checklist: defaultChecklist(),
    images: [],
  });
  const [customInspectionMake, setCustomInspectionMake] = useState('');
  const [customInspectionModel, setCustomInspectionModel] = useState('');
  const [decodingVin, setDecodingVin] = useState(false);
  const [vinDecodeError, setVinDecodeError] = useState('');
  const [editingReportId, setEditingReportId] = useState(null);
  const [savingInspection, setSavingInspection] = useState(false);
  const [mobileSidebarOpen, setMobileSidebarOpen] = useState(false);
  const [isAuthModalOpen, setIsAuthModalOpen] = useState(false);

  const groupedChecklist = useMemo(
    () =>
      CHECK_SECTIONS.map((section) => ({
        title: section.title,
        rows: inspection.checklist.filter((item) => item.section === section.title),
      })),
    [inspection.checklist]
  );

  const checklistSummary = useMemo(() => {
    const counts = { Good: 0, 'Needs Attention': 0, Poor: 0 };
    inspection.checklist.forEach((item) => {
      if (counts[item.status] !== undefined) counts[item.status] += 1;
    });
    return counts;
  }, [inspection.checklist]);

  const inspectionModelOptions = useMemo(() => {
    if (!inspection.vehicleMake || inspection.vehicleMake === OTHER_OPTION) return [];
    return VEHICLE_MODELS_BY_MAKE[inspection.vehicleMake] || [];
  }, [inspection.vehicleMake]);

  const verdictBreakdown = useMemo(() => {
    const counts = { Excellent: 0, Good: 0, Fair: 0, Poor: 0 };
    reports.forEach((report) => {
      const key = VERDICT_OPTIONS.find(
        (opt) => opt.toLowerCase() === String(report.overallVerdict || '').toLowerCase()
      );
      if (key) counts[key] += 1;
    });
    return counts;
  }, [reports]);

  const filteredReports = useMemo(() => {
    const q = recordQuery.trim().toLowerCase();
    return reports.filter((report) => {
      const verdictMatch =
        recordVerdictFilter === 'All' ||
        String(report.overallVerdict || '').toLowerCase() === recordVerdictFilter.toLowerCase();
      const queryMatch =
        !q ||
        String(report.vehicleLabel || '').toLowerCase().includes(q) ||
        String(report.vehicleRegNo || '').toLowerCase().includes(q) ||
        String(report.vin || '').toLowerCase().includes(q);
      return verdictMatch && queryMatch;
    });
  }, [recordQuery, recordVerdictFilter, reports]);

  const inspectionCount = reports.length;
  const passedCount = verdictBreakdown.Excellent + verdictBreakdown.Good;

  const brandingStatus = useMemo(() => {
    if (!account) return 'Not configured';
    if (account.companyLogoDataUrl && account.signatureDataUrl) return 'Logo & Signature';
    if (account.companyLogoDataUrl) return 'Logo Only';
    if (account.signatureDataUrl) return 'Signature Only';
    return 'Text Header';
  }, [account]);

  const loadReports = async (accountId) => {
    if (!accountId) return;
    setLoadingReports(true);
    try {
      const remote = await fetchInspectionReportsByAccount(accountId);
      setReports(Array.isArray(remote) ? remote : []);
    } catch (loadError) {
      setReports([]);
      setError(loadError instanceof Error ? loadError.message : 'Could not load inspection reports from API.');
    } finally {
      setLoadingReports(false);
    }
  };

  useEffect(() => {
    try {
      const saved = window.localStorage.getItem(inspectorAccountStorageKey);
      if (!saved) return;
      const parsed = JSON.parse(saved);
      if (parsed && parsed._id) {
        setAccount(parsed);
      }
    } catch {
      // ignore storage parse issues
    }
  }, []);

  useEffect(() => {
    try {
      if (!account) {
        window.localStorage.removeItem(inspectorAccountStorageKey);
        return;
      }
      window.localStorage.setItem(inspectorAccountStorageKey, JSON.stringify(account));
    } catch {
      // ignore storage errors
    }
  }, [account]);

  useEffect(() => {
    if (account?._id) {
      loadReports(account._id);
    }
  }, [account?._id]);

  useEffect(() => {
    if (!account) return;
    setSettings({
      fullName: account.fullName || '',
      email: account.email || '',
      phone: account.phone || '',
      companyName: account.companyName || '',
      companyAddress: account.companyAddress || '',
      signatureDataUrl: account.signatureDataUrl || '',
      companyLogoDataUrl: account.companyLogoDataUrl || '',
    });
  }, [account]);

  useEffect(() => {
    if (!isAuthModalOpen) return undefined;
    const onKeyDown = (event) => {
      if (event.key === 'Escape') closeAuthModal();
    };
    window.addEventListener('keydown', onKeyDown);
    return () => window.removeEventListener('keydown', onKeyDown);
  }, [isAuthModalOpen]);

  const registerAccount = async (event) => {
    event.preventDefault();
    setMessage('');
    setError('');

    if (registration.password.length < 6) {
      setError('Password must be at least 6 characters.');
      return;
    }
    if (registration.password !== registration.confirmPassword) {
      setError('Password confirmation does not match.');
      return;
    }

    const payload = { ...registration };

    try {
      const created = await createInspectorAccount(payload);
      setAccount(created);
      setIsAuthModalOpen(false);
      setActiveTab('dashboard');
      navigate('/inspection-app/dashboard', { replace: true });
      setMessage('Account created. Welcome to your inspection workspace.');
    } catch (createError) {
      setError(createError instanceof Error ? createError.message : 'Could not create account.');
    }
  };

  const loginAccount = async (event) => {
    event.preventDefault();
    setMessage('');
    setError('');

    try {
      const loggedIn = await loginInspectorAccount(loginData.email.trim(), loginData.password);
      setAccount(loggedIn);
      setIsAuthModalOpen(false);
      setActiveTab('dashboard');
      navigate('/inspection-app/dashboard', { replace: true });
      setMessage('Signed in successfully.');
    } catch (loginError) {
      setError(loginError instanceof Error ? loginError.message : 'Invalid email or password.');
    }
  };

  const requestPasswordReset = async () => {
    const email = resetEmail.trim().toLowerCase();
    if (!email) {
      setError('Enter your email to request OTP.');
      return;
    }

    setMessage('');
    setError('');
    setResetBusy(true);
    try {
      const response = await requestInspectorPasswordReset(email);
      if (response?.devOtp) {
        setMessage(`OTP sent (dev mode): ${response.devOtp}`);
      } else {
        setMessage('If this email exists, an OTP has been sent. Check your inbox.');
      }
    } catch (requestError) {
      setError(requestError instanceof Error ? requestError.message : 'Could not request OTP.');
    } finally {
      setResetBusy(false);
    }
  };

  const confirmPasswordReset = async () => {
    const email = resetEmail.trim().toLowerCase();
    if (!email || !resetOtp.trim()) {
      setError('Enter your email and OTP.');
      return;
    }
    if (resetPassword.length < 6) {
      setError('New password must be at least 6 characters.');
      return;
    }
    if (resetPassword !== resetConfirmPassword) {
      setError('Password confirmation does not match.');
      return;
    }

    setMessage('');
    setError('');
    setResetBusy(true);
    try {
      await confirmInspectorPasswordReset(email, resetOtp, resetPassword);
      setMessage('Password reset successful. You can now sign in with your new password.');
      setResetOtp('');
      setResetPassword('');
      setResetConfirmPassword('');
      setShowResetForm(false);
    } catch (confirmError) {
      setError(confirmError instanceof Error ? confirmError.message : 'Could not reset password.');
    } finally {
      setResetBusy(false);
    }
  };

  const uploadSignature = async (file) => {
    if (!file) return;
    const dataUrl = await readFileAsDataUrl(file);
    setRegistration((prev) => ({ ...prev, signatureDataUrl: dataUrl }));
  };

  const uploadCompanyLogo = async (file) => {
    if (!file) return;
    const dataUrl = await readFileAsDataUrl(file);
    setRegistration((prev) => ({ ...prev, companyLogoDataUrl: dataUrl }));
  };

  const uploadSettingsSignature = async (file) => {
    if (!file) return;
    const dataUrl = await readFileAsDataUrl(file);
    setSettings((prev) => ({ ...prev, signatureDataUrl: dataUrl }));
  };

  const uploadSettingsCompanyLogo = async (file) => {
    if (!file) return;
    const dataUrl = await readFileAsDataUrl(file);
    setSettings((prev) => ({ ...prev, companyLogoDataUrl: dataUrl }));
  };

  const saveSettings = async (event) => {
    event.preventDefault();
    if (!account?._id) return;
    setSavingSettings(true);
    setMessage('');
    setError('');
    try {
      const updated = await updateInspectorAccount(account._id, settings);
      setAccount(updated);
      setMessage('Profile and PDF branding updated successfully.');
    } catch (saveError) {
      setError(saveError instanceof Error ? saveError.message : 'Could not update settings.');
    } finally {
      setSavingSettings(false);
    }
  };

  const updateChecklist = (sectionTitle, indexInSection, field, value) => {
    setInspection((prev) => {
      let seen = -1;
      const next = prev.checklist.map((item) => {
        if (item.section !== sectionTitle) return item;
        seen += 1;
        if (seen !== indexInSection) return item;
        return { ...item, [field]: value };
      });
      return { ...prev, checklist: next };
    });
  };

  const uploadInspectionImages = async (files) => {
    const incoming = Array.from(files || []);
    if (!incoming.length) return;
    const dataUrls = await Promise.all(incoming.map((file) => readFileAsDataUrl(file)));
    setInspection((prev) => ({
      ...prev,
      images: [...prev.images, ...dataUrls].slice(0, 10),
    }));
  };

  const removeInspectionImage = (indexToRemove) => {
    setInspection((prev) => ({
      ...prev,
      images: prev.images.filter((_, idx) => idx !== indexToRemove),
    }));
  };

  const applyVinSpecsToPhysicalFields = (specs, { overwrite = false } = {}) => {
    if (!specs) return;
    const rawMake = String(specs.make || '').trim();
    const rawModel = String(specs.model || '').trim();
    const matchedMake = VEHICLE_MAKES.find((m) => m.toLowerCase() === rawMake.toLowerCase());
    const knownModels = matchedMake ? VEHICLE_MODELS_BY_MAKE[matchedMake] || [] : [];
    const matchedModel = matchedMake
      ? knownModels.find((m) => m.toLowerCase() === rawModel.toLowerCase())
      : '';

    const mappedTransmission = mapNhtsaTransmission(specs.transmission);
    const mappedFuel = mapNhtsaFuel(specs.fuelType);

    setInspection((prev) => {
      const shouldSetMake = overwrite || !prev.vehicleMake;
      const shouldSetModel = overwrite || !prev.vehicleModel;
      const nextMake = shouldSetMake
        ? matchedMake || (rawMake ? OTHER_OPTION : prev.vehicleMake)
        : prev.vehicleMake;
      const nextModel =
        shouldSetModel && nextMake !== OTHER_OPTION
          ? matchedModel || (rawModel ? OTHER_OPTION : prev.vehicleModel)
          : nextMake === OTHER_OPTION
            ? ''
            : prev.vehicleModel;

      return {
        ...prev,
        vehicleMake: nextMake,
        vehicleModel: nextModel,
        year: overwrite || !prev.year ? specs.year || prev.year : prev.year,
        transmission:
          overwrite || !prev.transmission
            ? mappedTransmission || prev.transmission
            : prev.transmission,
        fuelType: overwrite || !prev.fuelType ? mappedFuel || prev.fuelType : prev.fuelType,
        vinMatchStatus:
          prev.vinMatchStatus === 'Not Checked' ? 'Matches Physical Vehicle' : prev.vinMatchStatus,
      };
    });

    if (overwrite || !inspection.vehicleMake) {
      setCustomInspectionMake(matchedMake ? '' : rawMake);
    }
    if (overwrite || !inspection.vehicleModel) {
      setCustomInspectionModel(matchedModel ? '' : rawModel);
    }
  };

  const handleDecodeVin = async (vinOverride) => {
    const vinValue = String(vinOverride ?? inspection.vin ?? '').trim().toUpperCase();
    setVinDecodeError('');
    if (!VIN_REGEX.test(vinValue)) {
      setVinDecodeError('Enter a valid 17-character VIN (letters I, O, and Q are not allowed).');
      return;
    }

    setDecodingVin(true);
    try {
      const specs = await decodeVehicleVin(vinValue);
      setInspection((prev) => ({
        ...prev,
        vin: vinValue,
        vinSpecs: specs,
      }));
      applyVinSpecsToPhysicalFields(specs, { overwrite: false });
    } catch (decodeErr) {
      setVinDecodeError(
        decodeErr instanceof Error ? decodeErr.message : 'Could not decode this VIN.'
      );
    } finally {
      setDecodingVin(false);
    }
  };

  const vinDiscrepancies = useMemo(() => {
    const specs = inspection.vinSpecs;
    if (!specs) return [];
    const diffs = [];

    const currentMake =
      inspection.vehicleMake === OTHER_OPTION
        ? customInspectionMake.trim()
        : inspection.vehicleMake.trim();
    const currentModel =
      inspection.vehicleMake === OTHER_OPTION || inspection.vehicleModel === OTHER_OPTION
        ? customInspectionModel.trim()
        : inspection.vehicleModel.trim();

    if (specs.make && currentMake && specs.make.toLowerCase() !== currentMake.toLowerCase()) {
      diffs.push(`Make: Physical "${currentMake}" vs. VIN "${specs.make}"`);
    }
    if (specs.model && currentModel && specs.model.toLowerCase() !== currentModel.toLowerCase()) {
      diffs.push(`Model: Physical "${currentModel}" vs. VIN "${specs.model}"`);
    }
    if (specs.year && inspection.year && String(specs.year) !== String(inspection.year).trim()) {
      diffs.push(`Year: Physical "${inspection.year}" vs. VIN "${specs.year}"`);
    }
    const vinTrans = mapNhtsaTransmission(specs.transmission);
    if (vinTrans && inspection.transmission && vinTrans !== inspection.transmission) {
      diffs.push(`Transmission: Physical "${inspection.transmission}" vs. VIN "${specs.transmission}"`);
    }
    const vinFuel = mapNhtsaFuel(specs.fuelType);
    if (vinFuel && inspection.fuelType && vinFuel !== inspection.fuelType) {
      diffs.push(`Fuel Type: Physical "${inspection.fuelType}" vs. VIN "${specs.fuelType}"`);
    }
    return diffs;
  }, [
    customInspectionMake,
    customInspectionModel,
    inspection.fuelType,
    inspection.transmission,
    inspection.vehicleMake,
    inspection.vehicleModel,
    inspection.vinSpecs,
    inspection.year,
  ]);

  const resetInspectionForm = () => {
    setInspection({
      vehicleMake: '',
      vehicleModel: '',
      year: '',
      color: '',
      vin: '',
      regNo: '',
      mileage: '',
      transmission: '',
      fuelType: '',
      overallVerdict: 'Good',
      recommendation: '',
      vinSpecs: null,
      vinMatchStatus: 'Not Checked',
      vinDiscrepancyNotes: '',
      checklist: defaultChecklist(),
      images: [],
    });
    setCustomInspectionMake('');
    setCustomInspectionModel('');
    setVinDecodeError('');
    setEditingReportId(null);
  };

  const startNewInspection = () => {
    resetInspectionForm();
    setMessage('');
    setError('');
    setActiveTab('new');
    setMobileSidebarOpen(false);
    navigate('/inspection-app', { replace: false });
  };

  const startEditingReport = (report) => {
    if (!report?._id) return;
    let rawMake = String(report.vehicleMake || '').trim();
    let rawModel = String(report.vehicleModel || '').trim();
    let rawYear = String(report.year || '').trim();

    if (!rawMake || !rawModel) {
      const label = String(report.vehicleLabel || '').trim();
      const yearMatch = label.match(/^(\d{4})\s+(.*)$/);
      const rest = yearMatch ? yearMatch[2].trim() : label;
      if (!rawYear && yearMatch) rawYear = yearMatch[1];

      const matchedMake = VEHICLE_MAKES.find((m) =>
        rest.toLowerCase().startsWith(m.toLowerCase())
      );
      if (matchedMake) {
        if (!rawMake) rawMake = matchedMake;
        if (!rawModel) rawModel = rest.slice(matchedMake.length).trim();
      } else {
        const parts = rest.split(/\s+/).filter(Boolean);
        if (!rawMake && parts.length > 0) rawMake = parts[0];
        if (!rawModel && parts.length > 1) rawModel = parts.slice(1).join(' ');
      }
    }

    const isKnownMake = VEHICLE_MAKES.includes(rawMake);
    const knownModels = isKnownMake ? VEHICLE_MODELS_BY_MAKE[rawMake] || [] : [];
    const isKnownModel = isKnownMake && knownModels.includes(rawModel);

    const savedMap = new Map();
    (Array.isArray(report.checklist) ? report.checklist : []).forEach((item) => {
      savedMap.set(`${item.section}::${item.label}`, item);
    });
    const mergedChecklist = defaultChecklist().map((baseItem) => {
      const saved = savedMap.get(`${baseItem.section}::${baseItem.label}`);
      return saved
        ? {
            ...baseItem,
            status: CHECKLIST_STATUSES.includes(saved.status) ? saved.status : baseItem.status,
            note: String(saved.note || ''),
          }
        : baseItem;
    });

    setInspection({
      vehicleMake: isKnownMake ? rawMake : rawMake ? OTHER_OPTION : '',
      vehicleModel: isKnownMake
        ? isKnownModel
          ? rawModel
          : rawModel
            ? OTHER_OPTION
            : ''
        : '',
      year: rawYear,
      color: String(report.color || ''),
      vin: String(report.vin || ''),
      regNo: String(report.vehicleRegNo || ''),
      mileage: String(report.mileage || ''),
      transmission: String(report.transmission || ''),
      fuelType: String(report.fuelType || ''),
      overallVerdict: VERDICT_OPTIONS.includes(report.overallVerdict)
        ? report.overallVerdict
        : 'Good',
      recommendation: String(report.recommendation || ''),
      vinSpecs: report.vinSpecs && typeof report.vinSpecs === 'object' ? report.vinSpecs : null,
      vinMatchStatus: VIN_MATCH_STATUS_OPTIONS.includes(report.vinMatchStatus)
        ? report.vinMatchStatus
        : 'Not Checked',
      vinDiscrepancyNotes: String(report.vinDiscrepancyNotes || ''),
      checklist: mergedChecklist,
      images: Array.isArray(report.images) ? [...report.images] : [],
    });
    setCustomInspectionMake(isKnownMake ? '' : rawMake);
    setCustomInspectionModel(isKnownModel ? '' : rawModel);
    setVinDecodeError('');
    setEditingReportId(report._id);
    setMessage('');
    setError('');
    setActiveTab('new');
    setMobileSidebarOpen(false);
    navigate('/inspection-app', { replace: false });
    window.scrollTo({ top: 0, behavior: 'smooth' });
  };

  const submitInspection = async (event, { downloadPdf = true } = {}) => {
    event.preventDefault();
    if (!account || savingInspection) return;
    setMessage('');
    setError('');

    const resolvedInspectionMake =
      inspection.vehicleMake === OTHER_OPTION ? customInspectionMake.trim() : inspection.vehicleMake.trim();
    const resolvedInspectionModel =
      inspection.vehicleMake === OTHER_OPTION || inspection.vehicleModel === OTHER_OPTION
        ? customInspectionModel.trim()
        : inspection.vehicleModel.trim();

    if (!resolvedInspectionMake || !resolvedInspectionModel) {
      setError('Vehicle make and model are required.');
      return;
    }

    const vinValue = String(inspection.vin || '').trim().toUpperCase();
    const regValue = normalizeRegNumber(inspection.regNo);

    if (vinValue && !VIN_REGEX.test(vinValue)) {
      setError('VIN must be exactly 17 characters and should not contain I, O, or Q.');
      return;
    }

    if (regValue && !REG_NUMBER_REGEX.test(regValue)) {
      setError('Registration number must follow format: ABC-123-DE (letters and numbers only).');
      return;
    }

    const reportPayload = {
      accountId: account._id,
      companyName: account.companyName,
      inspectorName: account.fullName,
      vehicleMake: resolvedInspectionMake,
      vehicleModel: resolvedInspectionModel,
      year: String(inspection.year || '').trim(),
      color: String(inspection.color || '').trim(),
      vehicleLabel: `${inspection.year} ${resolvedInspectionMake} ${resolvedInspectionModel}`.trim(),
      vehicleRegNo: regValue,
      vin: vinValue,
      mileage: inspection.mileage,
      transmission: inspection.transmission,
      fuelType: inspection.fuelType,
      inspectedAt: new Date().toISOString(),
      checklist: inspection.checklist,
      images: inspection.images,
      overallVerdict: inspection.overallVerdict,
      recommendation: inspection.recommendation,
      vinSpecs: inspection.vinSpecs,
      vinMatchStatus: inspection.vinMatchStatus,
      vinDiscrepancyNotes: inspection.vinDiscrepancyNotes,
    };

    setSavingInspection(true);
    try {
      if (editingReportId) {
        const updated = await updateInspectionReport(editingReportId, reportPayload);
        setReports((prev) =>
          prev.map((item) => (item._id === editingReportId ? updated : item))
        );
        if (downloadPdf) {
          createReportPdf(updated, account);
          setMessage('Inspection report updated and refreshed PDF downloaded.');
        } else {
          setMessage('Inspection report updated successfully.');
        }
      } else {
        const saved = await createInspectionReport(reportPayload);
        setReports((prev) => [saved, ...prev]);
        if (downloadPdf) {
          createReportPdf(saved, account);
          setMessage('Inspection report saved and PDF downloaded.');
        } else {
          setMessage('Inspection report saved to your library.');
        }
      }
      setError('');
      resetInspectionForm();
      setActiveTab('records');
    } catch (saveError) {
      setError(saveError instanceof Error ? saveError.message : 'Could not save inspection report.');
    } finally {
      setSavingInspection(false);
    }
  };

  const logout = () => {
    clearInspectorSession();
    setAccount(null);
    setReports([]);
    resetInspectionForm();
    setActiveTab('dashboard');
    setMobileSidebarOpen(false);
    navigate('/inspection-app', { replace: true });
    setMessage('');
    setError('');
  };

  const handleTabChange = (tab) => {
    if (tab !== 'new') {
      setEditingReportId(null);
    }
    setActiveTab(tab);
    setMobileSidebarOpen(false);
    setError('');
    if (tab === 'dashboard') {
      navigate('/inspection-app/dashboard', { replace: false });
      return;
    }
    navigate('/inspection-app', { replace: false });
  };

  const openAuth = (mode) => {
    setAuthMode(mode);
    setShowResetForm(false);
    setIsAuthModalOpen(true);
    setError('');
    setMessage('');
  };

  const closeAuthModal = () => {
    setIsAuthModalOpen(false);
    setShowResetForm(false);
    setError('');
    setMessage('');
  };

  const handleHeroMouseMove = (event) => {
    const rect = event.currentTarget.getBoundingClientRect();
    const x = (event.clientX - rect.left) / rect.width - 0.5;
    const y = (event.clientY - rect.top) / rect.height - 0.5;
    setHeroTilt({
      rotateX: Number((-y * 5.5).toFixed(2)),
      rotateY: Number((x * 6.5).toFixed(2)),
    });
  };

  const resetHeroTilt = () => setHeroTilt({ rotateX: 0, rotateY: 0 });

  const renderAuthContent = () => (
    <>
      <div className="mb-6 flex rounded-xl border border-slate-200 bg-slate-100 p-1">
        <button
          className={`flex-1 rounded-lg px-4 py-2.5 text-sm font-semibold transition ${
            authMode === 'register'
              ? 'bg-white text-slate-900 shadow-sm'
              : 'text-slate-500 hover:text-slate-800'
          }`}
          onClick={() => {
            setAuthMode('register');
            setShowResetForm(false);
            setError('');
          }}
          type="button"
        >
          Create Account
        </button>
        <button
          className={`flex-1 rounded-lg px-4 py-2.5 text-sm font-semibold transition ${
            authMode === 'login'
              ? 'bg-white text-slate-900 shadow-sm'
              : 'text-slate-500 hover:text-slate-800'
          }`}
          onClick={() => {
            setAuthMode('login');
            setError('');
          }}
          type="button"
        >
          Sign In
        </button>
      </div>

      <h3 className="font-heading text-2xl font-bold text-slate-900">
        {authMode === 'register' ? 'Set up your inspector workspace' : 'Sign in to your workspace'}
      </h3>
      <p className="mt-1.5 mb-6 text-sm leading-6 text-slate-500">
        {authMode === 'register'
          ? 'Your company name, logo, and signature automatically brand every exported PDF report.'
          : 'Access your saved vehicle inspections, PDF archive, and company branding.'}
      </p>

      {authMode === 'register' ? (
        <form className="space-y-3.5" onSubmit={registerAccount}>
          <div className="grid gap-3.5 sm:grid-cols-2">
            <input
              className={INPUT_CLASS}
              required
              placeholder="Full Name"
              value={registration.fullName}
              onChange={(e) => setRegistration((p) => ({ ...p, fullName: e.target.value }))}
            />
            <input
              className={INPUT_CLASS}
              required
              type="email"
              placeholder="Work Email"
              value={registration.email}
              onChange={(e) => setRegistration((p) => ({ ...p, email: e.target.value }))}
            />
          </div>

          <div className="grid gap-3.5 sm:grid-cols-2">
            <div className="relative">
              <input
                className={`${INPUT_CLASS} pr-11`}
                required
                type={showRegistrationPassword ? 'text' : 'password'}
                placeholder="Password (min 6 chars)"
                value={registration.password}
                onChange={(e) => setRegistration((p) => ({ ...p, password: e.target.value }))}
              />
              <PasswordVisibilityToggle
                visible={showRegistrationPassword}
                onToggle={() => setShowRegistrationPassword((prev) => !prev)}
              />
            </div>
            <div className="relative">
              <input
                className={`${INPUT_CLASS} pr-11`}
                required
                type={showRegistrationConfirmPassword ? 'text' : 'password'}
                placeholder="Confirm Password"
                value={registration.confirmPassword}
                onChange={(e) => setRegistration((p) => ({ ...p, confirmPassword: e.target.value }))}
              />
              <PasswordVisibilityToggle
                visible={showRegistrationConfirmPassword}
                onToggle={() => setShowRegistrationConfirmPassword((prev) => !prev)}
              />
            </div>
          </div>

          <div className="grid gap-3.5 sm:grid-cols-2">
            <input
              className={INPUT_CLASS}
              required
              placeholder="WhatsApp / Phone Number"
              value={registration.phone}
              onChange={(e) => setRegistration((p) => ({ ...p, phone: e.target.value }))}
            />
            <input
              className={INPUT_CLASS}
              required
              placeholder="Company or Workshop Name"
              value={registration.companyName}
              onChange={(e) => setRegistration((p) => ({ ...p, companyName: e.target.value }))}
            />
          </div>

          <textarea
            className={INPUT_CLASS}
            rows={2}
            required
            placeholder="Company Address (shown on PDF report header)"
            value={registration.companyAddress}
            onChange={(e) => setRegistration((p) => ({ ...p, companyAddress: e.target.value }))}
          />

          <div className="grid gap-3.5 sm:grid-cols-2">
            <label className="flex cursor-pointer items-center justify-between gap-3 rounded-xl border border-dashed border-slate-300 bg-slate-50 px-4 py-3 text-xs font-semibold text-slate-600 transition hover:border-primary hover:bg-primary/5">
              <span>
                <i className="fas fa-image mr-2 text-primary" aria-hidden="true" />
                {registration.companyLogoDataUrl ? 'Logo Uploaded ✓' : 'Company Logo (Optional)'}
              </span>
              <input
                type="file"
                accept="image/*"
                onChange={(e) => uploadCompanyLogo(e.target.files?.[0])}
                className="hidden"
              />
              {registration.companyLogoDataUrl && (
                <img
                  className="h-9 w-9 rounded-lg border border-slate-200 bg-white object-contain p-0.5"
                  src={registration.companyLogoDataUrl}
                  alt="Company logo preview"
                />
              )}
            </label>

            <label className="flex cursor-pointer items-center justify-between gap-3 rounded-xl border border-dashed border-slate-300 bg-slate-50 px-4 py-3 text-xs font-semibold text-slate-600 transition hover:border-primary hover:bg-primary/5">
              <span>
                <i className="fas fa-signature mr-2 text-primary" aria-hidden="true" />
                {registration.signatureDataUrl ? 'Signature Uploaded ✓' : 'Signature (Optional)'}
              </span>
              <input
                type="file"
                accept="image/*"
                onChange={(e) => uploadSignature(e.target.files?.[0])}
                className="hidden"
              />
              {registration.signatureDataUrl && (
                <img
                  className="h-9 w-16 rounded-lg border border-slate-200 bg-white object-contain p-0.5"
                  src={registration.signatureDataUrl}
                  alt="Signature preview"
                />
              )}
            </label>
          </div>

          <button
            className="btn-shimmer mt-2 w-full rounded-xl bg-primary px-5 py-3.5 text-sm font-semibold text-white shadow-[0_10px_26px_rgba(0,31,63,0.18)] transition hover:bg-brand-navy-deep"
            type="submit"
          >
            Create Inspector Account
          </button>
        </form>
      ) : (
        <>
          <form className="space-y-3.5" onSubmit={loginAccount}>
            <input
              className={INPUT_CLASS}
              required
              type="email"
              placeholder="Work Email"
              value={loginData.email}
              onChange={(e) => setLoginData((p) => ({ ...p, email: e.target.value }))}
            />
            <div className="relative">
              <input
                className={`${INPUT_CLASS} pr-11`}
                required
                type={showLoginPassword ? 'text' : 'password'}
                placeholder="Password"
                value={loginData.password}
                onChange={(e) => setLoginData((p) => ({ ...p, password: e.target.value }))}
              />
              <PasswordVisibilityToggle
                visible={showLoginPassword}
                onToggle={() => setShowLoginPassword((prev) => !prev)}
              />
            </div>
            <button
              className="btn-shimmer w-full rounded-xl bg-primary px-5 py-3.5 text-sm font-semibold text-white shadow-[0_10px_26px_rgba(0,31,63,0.18)] transition hover:bg-brand-navy-deep"
              type="submit"
            >
              Sign In to Workspace
            </button>
          </form>

          <div className="mt-5 border-t border-slate-100 pt-4">
            <button
              type="button"
              onClick={() => setShowResetForm((prev) => !prev)}
              className="text-xs font-semibold text-primary hover:underline"
            >
              {showResetForm ? 'Hide Password Reset' : 'Forgot your password? Reset via OTP'}
            </button>

            {showResetForm && (
              <div className="mt-4 space-y-3 rounded-2xl border border-slate-200 bg-slate-50 p-4">
                <p className="text-xs font-semibold uppercase tracking-[0.14em] text-slate-600">
                  Reset Password with Email OTP
                </p>
                <div className="flex flex-col gap-2 sm:flex-row">
                  <input
                    className={INPUT_CLASS}
                    type="email"
                    placeholder="Account email"
                    value={resetEmail}
                    onChange={(e) => setResetEmail(e.target.value)}
                    disabled={resetBusy}
                  />
                  <button
                    className="shrink-0 rounded-xl border border-primary bg-white px-4 py-3 text-xs font-semibold text-primary transition hover:bg-primary hover:text-white disabled:opacity-60 whitespace-nowrap"
                    type="button"
                    onClick={requestPasswordReset}
                    disabled={resetBusy}
                  >
                    {resetBusy ? 'Sending…' : 'Request OTP'}
                  </button>
                </div>
                <input
                  className={INPUT_CLASS}
                  type="text"
                  placeholder="Enter OTP code"
                  value={resetOtp}
                  onChange={(e) => setResetOtp(e.target.value)}
                  disabled={resetBusy}
                />
                <div className="grid gap-3 sm:grid-cols-2">
                  <div className="relative">
                    <input
                      className={`${INPUT_CLASS} pr-11`}
                      type={showResetPassword ? 'text' : 'password'}
                      placeholder="New password"
                      value={resetPassword}
                      onChange={(e) => setResetPassword(e.target.value)}
                      disabled={resetBusy}
                    />
                    <PasswordVisibilityToggle
                      visible={showResetPassword}
                      onToggle={() => setShowResetPassword((prev) => !prev)}
                    />
                  </div>
                  <div className="relative">
                    <input
                      className={`${INPUT_CLASS} pr-11`}
                      type={showResetConfirmPassword ? 'text' : 'password'}
                      placeholder="Confirm password"
                      value={resetConfirmPassword}
                      onChange={(e) => setResetConfirmPassword(e.target.value)}
                      disabled={resetBusy}
                    />
                    <PasswordVisibilityToggle
                      visible={showResetConfirmPassword}
                      onToggle={() => setShowResetConfirmPassword((prev) => !prev)}
                    />
                  </div>
                </div>
                <button
                  className="w-full rounded-xl bg-slate-900 px-4 py-3 text-xs font-semibold text-white transition hover:bg-primary disabled:opacity-60"
                  type="button"
                  onClick={confirmPasswordReset}
                  disabled={resetBusy}
                >
                  {resetBusy ? 'Updating…' : 'Confirm New Password'}
                </button>
              </div>
            )}
          </div>
        </>
      )}

      {message && (
        <p className="mt-4 rounded-xl border border-emerald-200 bg-emerald-50 px-4 py-3 text-sm font-medium text-emerald-800">
          {message}
        </p>
      )}
      {error && (
        <p className="mt-4 rounded-xl border border-rose-200 bg-rose-50 px-4 py-3 text-sm font-medium text-rose-700">
          {error}
        </p>
      )}
    </>
  );

  /* ─────────────────────────────────────────────────────────────── */
  /*  UNAUTHENTICATED LANDING VIEW — LUMINOUS LIGHT MODE            */
  /* ─────────────────────────────────────────────────────────────── */
  if (!account) {
    const totalCheckpoints = CHECK_SECTIONS.reduce((sum, sec) => sum + sec.items.length, 0);

    return (
      <div className="min-h-screen bg-[#f4f7fb] text-slate-900">
        <SiteHeader variant="light" />

        {/* ── Hero Section ── */}
        <section className="glass-ambient-light relative overflow-hidden border-b border-slate-200/80">
          <div className="relative z-10 w-full px-4 py-12 sm:px-6 lg:px-10 lg:py-16 xl:px-14 2xl:px-20">
            <div className="grid items-center gap-10 lg:grid-cols-12 lg:gap-12">
              {/* Left Copy — Placed Directly on Clean Page Canvas */}
              <div className="lg:col-span-5">
                <p className="text-xs font-semibold uppercase tracking-[0.22em] text-brand-copper-dark">
                  Biltronix Digital Inspection Portal
                </p>

                <h1 className="mt-4 font-heading text-[clamp(2.25rem,3.6vw,3.55rem)] font-bold leading-[1.06] tracking-[-0.03em] text-slate-900">
                  Pre-Purchase Vehicle Audits &amp; Branded PDF Reports
                </h1>

                <p className="mt-5 max-w-xl text-base leading-7 text-slate-600">
                  Run structured 7-system vehicle evaluations, attach up to 10 evidence photos, and
                  generate signed, watermarked PDF reports branded with your workshop identity.
                </p>

                {/* Direct-on-canvas capability metrics */}
                <div className="mt-7 flex flex-wrap items-center gap-x-6 gap-y-2 border-y border-slate-200/90 py-3.5 text-sm text-slate-600">
                  <span className="font-mono font-semibold text-slate-900 tabular-nums">
                    {totalCheckpoints} Checkpoints
                  </span>
                  <span className="hidden h-3.5 w-px bg-slate-300 sm:inline-block" aria-hidden="true" />
                  <span className="font-mono font-semibold text-slate-900 tabular-nums">
                    10 Photo Slots
                  </span>
                  <span className="hidden h-3.5 w-px bg-slate-300 sm:inline-block" aria-hidden="true" />
                  <span className="font-medium text-slate-700">Instant Branded PDF</span>
                </div>

                {/* Actions */}
                <div className="mt-8 flex flex-wrap items-center gap-3.5">
                  <button
                    type="button"
                    onClick={() => openAuth('register')}
                    className="btn-shimmer inline-flex items-center gap-2 rounded-xl bg-primary px-6 py-3.5 text-sm font-semibold text-white shadow-[0_10px_26px_rgba(0,31,63,0.18)] transition hover:-translate-y-0.5 hover:bg-brand-navy-deep whitespace-nowrap"
                  >
                    Create Inspector Account
                    <i className="fas fa-arrow-right text-xs" aria-hidden="true" />
                  </button>
                  <button
                    type="button"
                    onClick={() => openAuth('login')}
                    className="inline-flex items-center gap-2 rounded-xl border border-slate-300 bg-white px-6 py-3.5 text-sm font-semibold text-slate-800 transition hover:-translate-y-0.5 hover:border-primary hover:text-primary whitespace-nowrap"
                  >
                    Sign In
                  </button>
                </div>

                <p className="mt-6 text-sm text-slate-500">
                  Buying a car and want Biltronix engineers to inspect it for you?{' '}
                  <a
                    href={GOOGLE_BOOKING_FORM_URL}
                    target="_blank"
                    rel="noopener noreferrer"
                    className="font-semibold text-primary underline decoration-primary/40 underline-offset-4 hover:decoration-primary"
                  >
                    Book a Pre-Purchase Inspection ↗
                  </a>
                </p>
              </div>

              {/* Right Column — Human-Free Inspection Showcase with 3D Pointer Tilt */}
              <div
                className="lg:col-span-7"
                onMouseMove={handleHeroMouseMove}
                onMouseLeave={resetHeroTilt}
              >
                <div
                  className="overflow-hidden rounded-3xl border border-white/80 bg-white shadow-[0_24px_64px_rgba(15,23,42,0.11)] transition-transform duration-300 ease-out"
                  style={{
                    transform: `perspective(1100px) rotateX(${heroTilt.rotateX}deg) rotateY(${heroTilt.rotateY}deg)`,
                  }}
                >
                  <div className="relative aspect-[16/10] w-full overflow-hidden bg-slate-100">
                    <img
                      src="/studio/electrical-diag-car.jpg"
                      alt="Automotive diagnostic scan tool and oscilloscope inspection bench"
                      referrerPolicy="no-referrer"
                      className="h-full w-full object-cover"
                    />
                    <div
                      className="pointer-events-none absolute inset-0 bg-gradient-to-t from-slate-950/85 via-slate-950/25 to-transparent"
                      aria-hidden="true"
                    />
                    <div className="absolute inset-x-0 bottom-0 p-6 sm:p-8">
                      <p className="text-xs font-semibold uppercase tracking-[0.2em] text-brand-copper-light">
                        Client-Ready Report Architecture
                      </p>
                      <h2 className="mt-2 font-heading text-xl font-bold text-white sm:text-2xl">
                        Every system graded, photographed, and signed in one PDF.
                      </h2>
                    </div>
                  </div>

                  {/* Clean Structured Preview Strip Below Photo */}
                  <div className="grid divide-y divide-slate-100 bg-white sm:grid-cols-3 sm:divide-x sm:divide-y-0">
                    <div className="p-5">
                      <p className="font-mono text-xs font-semibold uppercase tracking-[0.14em] text-brand-copper-dark">
                        01 / Identity
                      </p>
                      <p className="mt-1.5 text-sm font-semibold text-slate-900">
                        VIN &amp; Plate Validation
                      </p>
                      <p className="mt-1 text-xs leading-relaxed text-slate-500">
                        Automatic 17-character VIN &amp; registration format verification.
                      </p>
                    </div>
                    <div className="p-5">
                      <p className="font-mono text-xs font-semibold uppercase tracking-[0.14em] text-brand-copper-dark">
                        02 / Audit
                      </p>
                      <p className="mt-1.5 text-sm font-semibold text-slate-900">
                        7 Vehicle Systems
                      </p>
                      <p className="mt-1 text-xs leading-relaxed text-slate-500">
                        Exterior, cabin, engine bay, undercarriage, safety, docs &amp; emissions.
                      </p>
                    </div>
                    <div className="p-5">
                      <p className="font-mono text-xs font-semibold uppercase tracking-[0.14em] text-brand-copper-dark">
                        03 / Handoff
                      </p>
                      <p className="mt-1.5 text-sm font-semibold text-slate-900">
                        Branded A4 PDF
                      </p>
                      <p className="mt-1 text-xs leading-relaxed text-slate-500">
                        Exported with your logo, watermark, photo grid, and signature.
                      </p>
                    </div>
                  </div>
                </div>
              </div>
            </div>
          </div>
        </section>

        {/* ── 7-System Inspection Coverage Grid ── */}
        <main className="w-full px-4 py-14 sm:px-6 lg:px-10 lg:py-20 xl:px-14 2xl:px-20">
          <div className="mb-10 max-w-2xl">
            <p className="text-xs font-semibold uppercase tracking-[0.22em] text-brand-copper-dark">
              Standardized Checklist Coverage
            </p>
            <h2 className="mt-2.5 font-heading text-3xl font-bold tracking-tight text-slate-900 sm:text-4xl">
              7 systems inspected on every vehicle
            </h2>
            <p className="mt-3 text-base leading-7 text-slate-600">
              Every report follows the same transparent layout so buyers, dealers, and fleet
              managers can compare condition grades at a glance.
            </p>
          </div>

          <div className="grid gap-5 sm:grid-cols-2 lg:grid-cols-4">
            {CHECK_SECTIONS.map((section, idx) => (
              <div
                key={section.title}
                className="flex flex-col rounded-2xl border border-slate-200/90 bg-white p-6 shadow-[0_6px_22px_rgba(15,23,42,0.03)]"
              >
                <span className="font-mono text-xs font-semibold text-brand-copper-dark tabular-nums">
                  {String(idx + 1).padStart(2, '0')}
                </span>
                <h3 className="mt-2 font-heading text-lg font-bold text-slate-900">
                  {section.title}
                </h3>
                <ul className="mt-4 space-y-2 text-sm text-slate-600">
                  {section.items.map((item) => (
                    <li key={item} className="flex items-center gap-2.5">
                      <span className="h-1.5 w-1.5 shrink-0 rounded-full bg-primary" aria-hidden="true" />
                      <span>{item}</span>
                    </li>
                  ))}
                </ul>
              </div>
            ))}

            {/* 8th Card — Visual Calibration Studio Preview */}
            <div className="relative flex min-h-[240px] flex-col justify-end overflow-hidden rounded-2xl border border-slate-200 bg-slate-900 shadow-sm">
              <img
                src="/studio/adas-calibration.jpg"
                alt="Precision automotive ADAS calibration bay"
                referrerPolicy="no-referrer"
                className="absolute inset-0 h-full w-full object-cover"
              />
              <div
                className="pointer-events-none absolute inset-0 bg-gradient-to-t from-slate-950/90 via-slate-950/45 to-slate-950/15"
                aria-hidden="true"
              />
              <div className="relative p-6 text-white">
                <p className="text-xs font-semibold uppercase tracking-[0.18em] text-brand-copper-light">
                  Ready to Start?
                </p>
                <p className="mt-1.5 font-heading text-lg font-bold">
                  Launch your workspace in under a minute.
                </p>
                <button
                  type="button"
                  onClick={() => openAuth('register')}
                  className="mt-4 inline-flex items-center gap-2 rounded-xl bg-white px-4 py-2.5 text-xs font-bold text-slate-950 transition hover:bg-brand-copper-light"
                >
                  Create Account
                  <i className="fas fa-arrow-right text-[11px]" aria-hidden="true" />
                </button>
              </div>
            </div>
          </div>

          {/* Bottom CTA Band */}
          <section className="mt-14 rounded-3xl border border-slate-200/90 bg-white p-8 shadow-[0_14px_40px_rgba(15,23,42,0.05)] sm:p-10">
            <div className="flex flex-col gap-6 lg:flex-row lg:items-center lg:justify-between">
              <div className="max-w-2xl">
                <p className="text-xs font-semibold uppercase tracking-[0.2em] text-brand-copper-dark">
                  For Independent Inspectors &amp; Workshops
                </p>
                <h2 className="mt-2 font-heading text-2xl font-bold text-slate-900 sm:text-3xl">
                  Keep every report archived, searchable, and ready to re-download.
                </h2>
                <p className="mt-2 text-sm leading-7 text-slate-600">
                  Sign in from any browser to start a new inspection or retrieve past client PDFs.
                </p>
              </div>
              <div className="flex flex-wrap items-center gap-3">
                <button
                  type="button"
                  onClick={() => openAuth('register')}
                  className="btn-shimmer rounded-xl bg-primary px-6 py-3.5 text-sm font-semibold text-white shadow-[0_10px_24px_rgba(0,31,63,0.18)] transition hover:bg-brand-navy-deep whitespace-nowrap"
                >
                  Create Account
                </button>
                <button
                  type="button"
                  onClick={() => openAuth('login')}
                  className="rounded-xl border border-slate-300 bg-white px-6 py-3.5 text-sm font-semibold text-slate-800 transition hover:border-primary hover:text-primary whitespace-nowrap"
                >
                  Sign In
                </button>
              </div>
            </div>
          </section>
        </main>

        <FloatingWhatsApp />

        {/* ── Light Frosted Auth Modal ── */}
        {isAuthModalOpen && (
          <div
            className="fixed inset-0 z-[150] flex items-center justify-center bg-slate-950/60 p-4 backdrop-blur-sm"
            onClick={closeAuthModal}
            role="dialog"
            aria-modal="true"
            aria-label="Inspector account authentication"
          >
            <div
              className="relative w-full max-w-xl overflow-hidden rounded-3xl border border-slate-200 bg-white p-6 text-slate-900 shadow-2xl sm:p-8"
              onClick={(e) => e.stopPropagation()}
            >
              <button
                type="button"
                onClick={closeAuthModal}
                aria-label="Close authentication modal"
                className="absolute right-5 top-5 flex h-9 w-9 items-center justify-center rounded-xl border border-slate-200 bg-white text-slate-500 transition hover:bg-slate-50 hover:text-slate-900"
              >
                <i className="fas fa-times text-sm" aria-hidden="true" />
              </button>
              <div className="max-h-[82vh] overflow-y-auto pr-1">{renderAuthContent()}</div>
            </div>
          </div>
        )}

        {/* ── Footer ── */}
        <footer className="border-t border-slate-200/80 bg-white py-10 text-sm text-slate-500">
          <div className="flex w-full flex-col gap-6 px-4 sm:px-6 md:flex-row md:items-center md:justify-between lg:px-10 xl:px-14 2xl:px-20">
            <div>
              <p className="font-heading text-base font-bold tracking-[0.14em] text-primary">
                BILTRONIX AUTOMOBILE
              </p>
              <p className="mt-1 text-xs text-slate-500">
                Mon – Sat, 9:00 AM – 6:00 PM &middot; {BUSINESS_EMAIL}
              </p>
            </div>
            <div className="flex flex-wrap items-center gap-5 text-xs font-medium text-slate-600">
              <Link to="/" className="no-underline hover:text-primary">
                Repairs
              </Link>
              <Link to="/sales" className="no-underline hover:text-primary">
                Store
              </Link>
              <Link to="/car-tips" className="no-underline hover:text-primary">
                Car Tips
              </Link>
              <a
                href={GOOGLE_BOOKING_FORM_URL}
                target="_blank"
                rel="noopener noreferrer"
                className="no-underline hover:text-primary"
              >
                Book Appointment
              </a>
              <span className="text-slate-400">
                © {new Date().getFullYear()} Biltronix Automobile
              </span>
            </div>
          </div>
        </footer>
      </div>
    );
  }

  /* ─────────────────────────────────────────────────────────────── */
  /*  AUTHENTICATED INSPECTOR WORKSPACE — CLEAN SAAS LIGHT MODE      */
  /* ─────────────────────────────────────────────────────────────── */
  const workspaceTabs = [
    { id: 'dashboard', label: 'Overview', icon: 'fa-chart-pie' },
    { id: 'new', label: 'New Inspection', icon: 'fa-plus-circle' },
    { id: 'records', label: 'Report Library', icon: 'fa-folder-open', badge: inspectionCount },
    { id: 'settings', label: 'Brand & Signature', icon: 'fa-sliders' },
  ];

  const sidebarContent = (
    <div className="flex h-full flex-col justify-between p-5">
      <div>
        {/* Brand + Site Return */}
        <div className="flex items-center justify-between gap-2 border-b border-slate-100 pb-4">
          <Link
            to="/"
            className="flex items-center gap-2.5 text-slate-900 no-underline"
          >
            <img
              src="/logo.jpg"
              alt="Biltronix"
              referrerPolicy="no-referrer"
              className="logo-brand-tint h-8 w-8 rounded-lg border border-slate-200 object-cover"
            />
            <span className="font-heading text-sm font-bold tracking-[0.16em] text-primary">
              BILTRONIX
            </span>
          </Link>
          <button
            type="button"
            onClick={() => setMobileSidebarOpen(false)}
            className="flex h-8 w-8 items-center justify-center rounded-lg border border-slate-200 text-slate-500 md:hidden"
            aria-label="Close sidebar"
          >
            <i className="fas fa-times text-xs" aria-hidden="true" />
          </button>
        </div>

        {/* Company Identity Card */}
        <div className="mt-5 flex items-center gap-3 rounded-xl border border-slate-200/80 bg-slate-50/80 p-3">
          {account.companyLogoDataUrl ? (
            <img
              src={account.companyLogoDataUrl}
              alt={account.companyName || 'Company logo'}
              className="h-10 w-10 shrink-0 rounded-lg border border-slate-200 bg-white object-contain p-1"
            />
          ) : (
            <div className="flex h-10 w-10 shrink-0 items-center justify-center rounded-lg bg-primary font-heading text-sm font-bold text-white">
              {String(account.companyName || account.fullName || 'I').charAt(0).toUpperCase()}
            </div>
          )}
          <div className="min-w-0">
            <p className="truncate text-xs font-bold text-slate-900">
              {account.companyName || 'Inspector Studio'}
            </p>
            <p className="truncate text-[11px] text-slate-500">
              {account.fullName || account.email}
            </p>
          </div>
        </div>

        {/* Primary CTA */}
        <button
          type="button"
          onClick={startNewInspection}
          className="btn-shimmer mt-4 flex w-full items-center justify-center gap-2 rounded-xl bg-primary px-4 py-2.5 text-xs font-semibold text-white shadow-sm transition hover:bg-brand-navy-deep whitespace-nowrap"
        >
          <i className="fas fa-plus text-[11px]" aria-hidden="true" />
          New Inspection
        </button>

        {/* Vertical Sidebar Navigation */}
        <p className="mt-6 mb-2 px-3 text-[11px] font-semibold uppercase tracking-[0.16em] text-slate-400">
          Workspace
        </p>
        <nav className="space-y-1" aria-label="Workspace sidebar navigation">
          {workspaceTabs.map((tab) => {
            const active = activeTab === tab.id;
            const label =
              tab.id === 'new' && editingReportId ? 'Editing Report' : tab.label;
            return (
              <button
                key={tab.id}
                type="button"
                onClick={() => (tab.id === 'new' ? startNewInspection() : handleTabChange(tab.id))}
                className={`flex w-full items-center justify-between gap-2 rounded-xl px-3.5 py-2.5 text-left text-sm font-semibold transition whitespace-nowrap ${
                  active
                    ? 'bg-primary text-white shadow-sm'
                    : 'text-slate-600 hover:bg-slate-100/80 hover:text-slate-900'
                }`}
              >
                <span className="flex items-center gap-3 truncate">
                  <i className={`fas ${tab.icon} w-4 text-center text-xs`} aria-hidden="true" />
                  <span className="truncate">{label}</span>
                </span>
                {typeof tab.badge === 'number' && (
                  <span
                    className={`rounded-md px-1.5 py-0.5 font-mono text-[11px] tabular-nums ${
                      active ? 'bg-white/20 text-white' : 'bg-slate-100 text-slate-600'
                    }`}
                  >
                    {tab.badge}
                  </span>
                )}
              </button>
            );
          })}
        </nav>
      </div>

      {/* Bottom Footer Links */}
      <div className="mt-6 space-y-2 border-t border-slate-100 pt-4">
        <Link
          to="/"
          className="flex w-full items-center gap-2.5 rounded-xl px-3.5 py-2 text-xs font-semibold text-slate-600 no-underline transition hover:bg-slate-100 hover:text-slate-900"
        >
          <i className="fas fa-arrow-left w-4 text-center text-[11px]" aria-hidden="true" />
          Back to Main Site
        </Link>
        <button
          type="button"
          onClick={logout}
          className="flex w-full items-center gap-2.5 rounded-xl px-3.5 py-2 text-xs font-semibold text-rose-600 transition hover:bg-rose-50 hover:text-rose-700"
        >
          <i className="fas fa-right-from-bracket w-4 text-center text-[11px]" aria-hidden="true" />
          Sign Out
        </button>
      </div>
    </div>
  );

  return (
    <div className="flex min-h-screen bg-[#f4f7fb] text-slate-900">
      {/* ── Permanent Full-Height Left Sidebar (Laptop & Desktop: md+) ── */}
      <aside className="hidden md:sticky md:top-0 md:flex md:h-screen md:w-[260px] md:shrink-0 md:flex-col lg:w-[276px] border-r border-slate-200/90 bg-white">
        {sidebarContent}
      </aside>

      {/* ── Mobile Slide-Over Sidebar Drawer (< md) ── */}
      {mobileSidebarOpen && (
        <div
          className="fixed inset-0 z-50 flex md:hidden"
          role="dialog"
          aria-modal="true"
          aria-label="Workspace menu"
        >
          <div
            className="animate-scrim-in fixed inset-0 bg-[#001326]/55 backdrop-blur-[5px]"
            onClick={() => setMobileSidebarOpen(false)}
          />
          <aside className="animate-drawer-in-left relative z-10 flex h-full w-72 max-w-[85vw] flex-col bg-white shadow-[20px_0_60px_rgba(0,19,38,0.22)]">
            {sidebarContent}
          </aside>
        </div>
      )}

      {/* ── Right Content Column ── */}
      <div className="flex min-w-0 flex-1 flex-col">
        {/* Mobile Top Bar (< md only) */}
        <header className="sticky top-0 z-30 flex items-center justify-between gap-3 border-b border-slate-200/80 bg-white/95 px-4 py-3 backdrop-blur-xl md:hidden">
          <button
            type="button"
            onClick={() => setMobileSidebarOpen(true)}
            className="inline-flex items-center gap-2 rounded-xl border border-slate-200 bg-white px-3 py-2 text-xs font-semibold text-slate-700"
            aria-label="Open navigation sidebar"
          >
            <i className="fas fa-bars" aria-hidden="true" />
            Menu
          </button>
          <p className="truncate font-heading text-sm font-bold text-slate-900">
            {account.companyName || 'Inspection Portal'}
          </p>
          <button
            type="button"
            onClick={startNewInspection}
            className="inline-flex items-center gap-1.5 rounded-xl bg-primary px-3 py-2 text-xs font-semibold text-white whitespace-nowrap"
          >
            <i className="fas fa-plus text-[10px]" aria-hidden="true" />
            New
          </button>
        </header>

        {/* Main Workspace Canvas */}
        <main className="min-w-0 flex-1 space-y-6 px-4 py-6 sm:px-6 lg:px-10 lg:py-8">
            {message && (
              <div className="flex items-center justify-between gap-4 rounded-xl border border-emerald-200 bg-emerald-50 px-4 py-3 text-sm font-medium text-emerald-800">
                <span>{message}</span>
                <button
                  type="button"
                  onClick={() => setMessage('')}
                  className="text-xs font-semibold text-emerald-700 hover:underline"
                >
                  Dismiss
                </button>
              </div>
            )}
            {error && (
              <div className="flex items-center justify-between gap-4 rounded-xl border border-rose-200 bg-rose-50 px-4 py-3 text-sm font-medium text-rose-700">
                <span>{error}</span>
                <button
                  type="button"
                  onClick={() => setError('')}
                  className="text-xs font-semibold text-rose-700 hover:underline"
                >
                  Dismiss
                </button>
              </div>
            )}

            {/* ── TAB 1: OVERVIEW (100% Real Data) ── */}
            {activeTab === 'dashboard' && (
              <div className="space-y-6">
                {/* Workspace Title Header */}
                <div className="flex flex-col gap-4 rounded-2xl border border-slate-200/90 bg-white p-6 shadow-[0_8px_24px_rgba(15,23,42,0.03)] sm:flex-row sm:items-center sm:justify-between">
                  <div>
                    <p className="text-xs font-semibold uppercase tracking-[0.2em] text-brand-copper-dark">
                      Operations Overview
                    </p>
                    <h1 className="mt-1.5 font-heading text-2xl font-bold text-slate-900">
                      {account.companyName || 'Inspection Workspace'}
                    </h1>
                    <p className="mt-1 text-sm text-slate-500">
                      Manage pre-purchase vehicle audits, review past grades, and export branded PDFs.
                    </p>
                  </div>
                  <div className="flex flex-wrap gap-2.5">
                    <button
                      type="button"
                      onClick={startNewInspection}
                      className="rounded-xl bg-primary px-5 py-2.5 text-sm font-semibold text-white shadow-sm transition hover:bg-brand-navy-deep whitespace-nowrap"
                    >
                      Start New Inspection
                    </button>
                    <button
                      type="button"
                      onClick={() => handleTabChange('records')}
                      className="rounded-xl border border-slate-200 bg-white px-5 py-2.5 text-sm font-semibold text-slate-700 transition hover:border-primary hover:text-primary whitespace-nowrap"
                    >
                      View Library
                    </button>
                  </div>
                </div>

                {/* 4 Real Computed KPI Cards */}
                <div className="grid gap-4 sm:grid-cols-2 lg:grid-cols-4">
                  <div className="rounded-2xl border border-slate-200/90 bg-white p-5 shadow-[0_6px_18px_rgba(15,23,42,0.03)]">
                    <p className="text-xs font-semibold uppercase tracking-[0.14em] text-slate-500">
                      Completed Reports
                    </p>
                    <p className="mt-3 font-heading text-3xl font-bold text-slate-900 tabular-nums">
                      {inspectionCount}
                    </p>
                    <p className="mt-1.5 text-xs text-slate-500">
                      Saved to your inspection library
                    </p>
                  </div>

                  <div className="rounded-2xl border border-slate-200/90 bg-white p-5 shadow-[0_6px_18px_rgba(15,23,42,0.03)]">
                    <p className="text-xs font-semibold uppercase tracking-[0.14em] text-slate-500">
                      Audit Checkpoints
                    </p>
                    <p className="mt-3 font-heading text-3xl font-bold text-slate-900 tabular-nums">
                      {inspection.checklist.length}
                    </p>
                    <p className="mt-1.5 text-xs text-slate-500">
                      Across {CHECK_SECTIONS.length} vehicle systems
                    </p>
                  </div>

                  <div className="rounded-2xl border border-slate-200/90 bg-white p-5 shadow-[0_6px_18px_rgba(15,23,42,0.03)]">
                    <p className="text-xs font-semibold uppercase tracking-[0.14em] text-slate-500">
                      Excellent / Good
                    </p>
                    <p className="mt-3 font-heading text-3xl font-bold text-slate-900 tabular-nums">
                      {passedCount}
                    </p>
                    <p className="mt-1.5 text-xs text-slate-500 tabular-nums">
                      {inspectionCount > 0
                        ? `${Math.round((passedCount / inspectionCount) * 100)}% of completed audits`
                        : 'No completed audits yet'}
                    </p>
                  </div>

                  <div className="rounded-2xl border border-slate-200/90 bg-white p-5 shadow-[0_6px_18px_rgba(15,23,42,0.03)]">
                    <p className="text-xs font-semibold uppercase tracking-[0.14em] text-slate-500">
                      PDF Branding
                    </p>
                    <p className="mt-3 font-heading text-xl font-bold text-slate-900">
                      {brandingStatus}
                    </p>
                    <button
                      type="button"
                      onClick={() => handleTabChange('settings')}
                      className="mt-2 text-xs font-semibold text-primary hover:underline"
                    >
                      Configure logo &amp; signature →
                    </button>
                  </div>
                </div>

                {/* Real Recent Reports + Real Verdict Breakdown */}
                <div className="grid gap-6 lg:grid-cols-12">
                  {/* Recent Reports Table */}
                  <div className="rounded-2xl border border-slate-200/90 bg-white p-6 shadow-[0_6px_18px_rgba(15,23,42,0.03)] lg:col-span-7">
                    <div className="flex items-center justify-between gap-3 border-b border-slate-100 pb-4">
                      <div>
                        <h2 className="font-heading text-lg font-bold text-slate-900">
                          Recent Inspection Reports
                        </h2>
                        <p className="mt-0.5 text-xs text-slate-500">
                          Latest vehicles evaluated under this account
                        </p>
                      </div>
                      <button
                        type="button"
                        onClick={() => handleTabChange('records')}
                        className="text-xs font-semibold text-primary hover:underline whitespace-nowrap"
                      >
                        View all →
                      </button>
                    </div>

                    {loadingReports ? (
                      <p className="py-10 text-center text-sm text-slate-500">Loading reports…</p>
                    ) : reports.length === 0 ? (
                      <div className="py-10 text-center">
                        <p className="text-sm font-semibold text-slate-700">No inspection reports yet</p>
                        <p className="mt-1 text-xs text-slate-500">
                          Complete your first {inspection.checklist.length}-point inspection to generate a branded client PDF.
                        </p>
                        <button
                          type="button"
                          onClick={() => handleTabChange('new')}
                          className="mt-4 inline-flex items-center gap-2 rounded-xl bg-primary px-4 py-2.5 text-xs font-semibold text-white transition hover:bg-brand-navy-deep"
                        >
                          Start First Inspection
                        </button>
                      </div>
                    ) : (
                      <div className="mt-4 divide-y divide-slate-100">
                        {reports.slice(0, 5).map((report) => (
                          <div
                            key={report._id}
                            className="flex flex-col gap-3 py-3.5 sm:flex-row sm:items-center sm:justify-between"
                          >
                            <div className="min-w-0">
                              <p className="truncate text-sm font-semibold text-slate-900">
                                {report.vehicleLabel}
                              </p>
                              <p className="mt-0.5 text-xs text-slate-500 tabular-nums">
                                {report.vehicleRegNo || report.vin || 'No plate recorded'} &middot;{' '}
                                {new Date(report.inspectedAt).toLocaleDateString()}
                              </p>
                            </div>
                            <div className="flex items-center gap-2">
                              <span
                                className={`inline-flex rounded-lg border px-2.5 py-1 text-xs font-semibold ${verdictBadgeClass(
                                  report.overallVerdict
                                )}`}
                              >
                                {report.overallVerdict}
                              </span>
                              <button
                                type="button"
                                onClick={() => startEditingReport(report)}
                                className="inline-flex items-center gap-1.5 rounded-lg border border-slate-200 bg-white px-3 py-1.5 text-xs font-semibold text-slate-700 transition hover:border-primary hover:text-primary whitespace-nowrap"
                              >
                                <i className="fas fa-pen text-[10px]" aria-hidden="true" />
                                Edit
                              </button>
                              <button
                                type="button"
                                onClick={() => createReportPdf(report, account)}
                                className="rounded-lg border border-slate-200 bg-white px-3 py-1.5 text-xs font-semibold text-slate-700 transition hover:border-primary hover:text-primary whitespace-nowrap"
                              >
                                PDF
                              </button>
                            </div>
                          </div>
                        ))}
                      </div>
                    )}
                  </div>

                  {/* Real Verdict Distribution */}
                  <div className="rounded-2xl border border-slate-200/90 bg-white p-6 shadow-[0_6px_18px_rgba(15,23,42,0.03)] lg:col-span-5">
                    <div className="border-b border-slate-100 pb-4">
                      <h2 className="font-heading text-lg font-bold text-slate-900">
                        Verdict Breakdown
                      </h2>
                      <p className="mt-0.5 text-xs text-slate-500">
                        Distribution across your saved inspection reports
                      </p>
                    </div>

                    <div className="mt-5 space-y-4">
                      {VERDICT_OPTIONS.map((verdict) => {
                        const count = verdictBreakdown[verdict] || 0;
                        const pct = inspectionCount > 0 ? Math.round((count / inspectionCount) * 100) : 0;
                        const barColor =
                          verdict === 'Excellent'
                            ? 'bg-emerald-500'
                            : verdict === 'Good'
                              ? 'bg-sky-600'
                              : verdict === 'Fair'
                                ? 'bg-amber-500'
                                : 'bg-rose-500';
                        return (
                          <div key={verdict}>
                            <div className="flex items-center justify-between text-xs font-semibold">
                              <span className="text-slate-700">{verdict}</span>
                              <span className="font-mono text-slate-500 tabular-nums">
                                {count} ({pct}%)
                              </span>
                            </div>
                            <div className="mt-1.5 h-2 w-full overflow-hidden rounded-full bg-slate-100">
                              <div
                                className={`h-full rounded-full transition-all duration-500 ${barColor}`}
                                style={{ width: `${pct}%` }}
                              />
                            </div>
                          </div>
                        );
                      })}
                    </div>
                  </div>
                </div>
              </div>
            )}

            {/* ── TAB 2: NEW INSPECTION ── */}
            {activeTab === 'new' && (
              <form className="space-y-6" onSubmit={submitInspection}>
                {/* Header */}
                <div className="flex flex-col gap-4 rounded-2xl border border-slate-200/90 bg-white p-6 shadow-[0_8px_24px_rgba(15,23,42,0.03)] sm:flex-row sm:items-end sm:justify-between">
                  <div>
                    <p className="text-xs font-semibold uppercase tracking-[0.2em] text-brand-copper-dark">
                      {editingReportId ? 'Edit Recorded Inspection' : 'Create Report'}
                    </p>
                    <h1 className="mt-1.5 font-heading text-2xl font-bold text-slate-900">
                      {editingReportId
                        ? 'Update Vehicle Inspection Record'
                        : 'New Pre-Purchase Vehicle Inspection'}
                    </h1>
                    <p className="mt-1 text-sm text-slate-500">
                      {editingReportId
                        ? 'Modify vehicle specifications, checklist grades, notes, recommendation, or photo attachments, then save your changes.'
                        : `Enter vehicle details, grade all ${inspection.checklist.length} checkpoints, attach evidence photos, and export a signed PDF.`}
                    </p>
                  </div>
                  <div className="flex flex-wrap items-center gap-4 text-xs font-semibold tabular-nums">
                    <span className="text-emerald-700">Good: {checklistSummary.Good}</span>
                    <span className="text-amber-700">
                      Attention: {checklistSummary['Needs Attention']}
                    </span>
                    <span className="text-rose-700">Poor: {checklistSummary.Poor}</span>
                    {editingReportId && (
                      <button
                        type="button"
                        onClick={() => {
                          resetInspectionForm();
                          handleTabChange('records');
                        }}
                        className="rounded-lg border border-slate-200 bg-white px-3 py-1.5 text-xs font-semibold text-slate-600 transition hover:border-slate-400 hover:text-slate-900 whitespace-nowrap"
                      >
                        Cancel Edit
                      </button>
                    )}
                  </div>
                </div>

                {/* Step 01: VIN Lookup + Physical Vehicle Details */}
                <section className="rounded-2xl border border-slate-200/90 bg-white p-6 shadow-[0_6px_18px_rgba(15,23,42,0.03)]">
                  <div className="mb-5 border-b border-slate-100 pb-4">
                    <p className="font-mono text-xs font-semibold uppercase tracking-[0.16em] text-brand-copper-dark">
                      Step 01
                    </p>
                    <h2 className="mt-1 font-heading text-lg font-bold text-slate-900">
                      VIN Lookup &amp; Physical Vehicle Verification
                    </h2>
                    <p className="mt-1 text-xs text-slate-500">
                      Decode the 17-character VIN via NHTSA to view factory specifications, then
                      verify or record what you physically observe on the vehicle.
                    </p>
                  </div>

                  {/* NHTSA VIN Lookup Bar */}
                  <div className="mb-6 rounded-2xl border border-slate-200 bg-slate-50/80 p-4 sm:p-5">
                    <div className="flex flex-col gap-3 sm:flex-row sm:items-end">
                      <div className="flex-1">
                        <div className="mb-1.5 flex items-center justify-between gap-2">
                          <label className="text-xs font-semibold text-slate-700">
                            Vehicle Identification Number (VIN — 17 characters)
                          </label>
                          <span className="font-mono text-[11px] text-slate-400 tabular-nums">
                            {inspection.vin.length}/17
                          </span>
                        </div>
                        <input
                          className={`${INPUT_CLASS} font-mono uppercase tracking-wider`}
                          placeholder="e.g. 4T1B11HK5JU123456"
                          value={inspection.vin}
                          maxLength={17}
                          pattern="[A-HJ-NPR-Z0-9]{17}"
                          title="VIN must be 17 characters. Letters I, O, and Q are not allowed."
                          onChange={(e) => {
                            const nextVin = e.target.value.toUpperCase().replace(/[^A-HJ-NPR-Z0-9]/g, '');
                            setInspection((p) => ({ ...p, vin: nextVin }));
                            setVinDecodeError('');
                            if (VIN_REGEX.test(nextVin) && nextVin !== inspection.vinSpecs?.vin) {
                              handleDecodeVin(nextVin);
                            }
                          }}
                        />
                      </div>

                      <button
                        type="button"
                        disabled={decodingVin || inspection.vin.length !== 17}
                        onClick={() => handleDecodeVin()}
                        className="inline-flex items-center justify-center gap-2 rounded-xl bg-primary px-5 py-3 text-xs font-semibold text-white shadow-sm transition hover:bg-brand-navy-deep disabled:cursor-not-allowed disabled:opacity-50 whitespace-nowrap"
                      >
                        <i
                          className={`fas ${decodingVin ? 'fa-spinner fa-spin' : 'fa-magnifying-glass'} text-[11px]`}
                          aria-hidden="true"
                        />
                        {decodingVin ? 'Decoding VIN…' : 'Decode VIN (NHTSA)'}
                      </button>
                    </div>

                    {vinDecodeError && (
                      <p className="mt-3 rounded-xl border border-amber-200 bg-amber-50 px-3.5 py-2.5 text-xs font-medium text-amber-800">
                        {vinDecodeError}
                      </p>
                    )}

                    {/* Decoded Factory VIN Specification Panel */}
                    {inspection.vinSpecs && (
                      <div className="mt-4 rounded-xl border border-slate-200 bg-white p-4">
                        <div className="flex flex-wrap items-center justify-between gap-2 border-b border-slate-100 pb-3">
                          <div>
                            <p className="font-mono text-[11px] font-semibold uppercase tracking-[0.14em] text-primary">
                              Factory VIN Record &middot; NHTSA vPIC
                            </p>
                            <p className="mt-0.5 font-heading text-base font-bold text-slate-900">
                              {[
                                inspection.vinSpecs.year,
                                inspection.vinSpecs.make,
                                inspection.vinSpecs.model,
                                inspection.vinSpecs.trim,
                              ]
                                .filter(Boolean)
                                .join(' ') || inspection.vinSpecs.vin}
                            </p>
                          </div>
                          <div className="flex flex-wrap items-center gap-2">
                            <button
                              type="button"
                              onClick={() =>
                                applyVinSpecsToPhysicalFields(inspection.vinSpecs, { overwrite: true })
                              }
                              className="rounded-lg border border-slate-200 bg-slate-50 px-3 py-1.5 text-[11px] font-semibold text-slate-700 transition hover:border-primary hover:text-primary whitespace-nowrap"
                            >
                              Copy to Physical Fields
                            </button>
                            <button
                              type="button"
                              onClick={() =>
                                setInspection((p) => ({
                                  ...p,
                                  vinSpecs: null,
                                  vinMatchStatus: 'Not Checked',
                                }))
                              }
                              className="rounded-lg border border-slate-200 bg-white px-2.5 py-1.5 text-[11px] font-semibold text-slate-500 transition hover:text-rose-600"
                            >
                              Clear
                            </button>
                          </div>
                        </div>

                        <div className="mt-3 grid gap-3 sm:grid-cols-2 lg:grid-cols-4">
                          {[
                            { label: 'Body Class', value: inspection.vinSpecs.bodyClass },
                            { label: 'Engine', value: inspection.vinSpecs.engine },
                            { label: 'Factory Fuel', value: inspection.vinSpecs.fuelType },
                            { label: 'Factory Transmission', value: inspection.vinSpecs.transmission },
                            { label: 'Drive Type', value: inspection.vinSpecs.driveType },
                            { label: 'Assembly Plant', value: inspection.vinSpecs.plantCountry },
                            { label: 'ABS / Safety', value: inspection.vinSpecs.abs },
                            { label: 'Airbags', value: inspection.vinSpecs.airbags },
                          ]
                            .filter((spec) => spec.value)
                            .map((spec) => (
                              <div
                                key={spec.label}
                                className="rounded-lg border border-slate-100 bg-slate-50/70 px-3 py-2"
                              >
                                <p className="text-[10px] font-semibold uppercase tracking-[0.12em] text-slate-400">
                                  {spec.label}
                                </p>
                                <p className="mt-0.5 text-xs font-semibold text-slate-800">
                                  {spec.value}
                                </p>
                              </div>
                            ))}
                        </div>

                        {vinDiscrepancies.length > 0 && (
                          <div className="mt-3 rounded-xl border border-amber-200 bg-amber-50/90 px-3.5 py-3">
                            <p className="text-xs font-bold text-amber-900">
                              <i className="fas fa-triangle-exclamation mr-1.5" aria-hidden="true" />
                              Physical vs. Factory VIN Differences Detected
                            </p>
                            <ul className="mt-1.5 space-y-1 text-xs text-amber-800">
                              {vinDiscrepancies.map((diff) => (
                                <li key={diff}>• {diff}</li>
                              ))}
                            </ul>
                          </div>
                        )}
                      </div>
                    )}
                  </div>

                  {/* Physical Vehicle Fields */}
                  <p className="mb-3 text-xs font-semibold uppercase tracking-[0.14em] text-slate-500">
                    Physical Inspection Details (As Observed On Site)
                  </p>
                  <div className="grid gap-4 sm:grid-cols-2 lg:grid-cols-3">
                    <div>
                      <label className="mb-1.5 block text-xs font-semibold text-slate-600">
                        Vehicle Make *
                      </label>
                      <select
                        className={INPUT_CLASS}
                        required
                        value={inspection.vehicleMake}
                        onChange={(e) => {
                          setInspection((p) => ({
                            ...p,
                            vehicleMake: e.target.value,
                            vehicleModel: '',
                          }));
                          setCustomInspectionMake('');
                          setCustomInspectionModel('');
                        }}
                      >
                        <option value="" disabled>
                          Select Make
                        </option>
                        {VEHICLE_MAKES.map((make) => (
                          <option key={make} value={make}>
                            {make}
                          </option>
                        ))}
                        <option value={OTHER_OPTION}>Other</option>
                      </select>
                    </div>

                    {inspection.vehicleMake === OTHER_OPTION && (
                      <div>
                        <label className="mb-1.5 block text-xs font-semibold text-slate-600">
                          Custom Make *
                        </label>
                        <input
                          className={INPUT_CLASS}
                          required
                          placeholder="Enter Vehicle Make"
                          value={customInspectionMake}
                          onChange={(e) => setCustomInspectionMake(e.target.value)}
                        />
                      </div>
                    )}

                    <div>
                      <label className="mb-1.5 block text-xs font-semibold text-slate-600">
                        Vehicle Model *
                      </label>
                      <select
                        className={INPUT_CLASS}
                        required
                        value={inspection.vehicleModel}
                        onChange={(e) => {
                          setInspection((p) => ({ ...p, vehicleModel: e.target.value }));
                          setCustomInspectionModel('');
                        }}
                        disabled={!inspection.vehicleMake || inspection.vehicleMake === OTHER_OPTION}
                      >
                        <option value="" disabled>
                          {inspection.vehicleMake ? 'Select Model' : 'Select Make First'}
                        </option>
                        {inspectionModelOptions.map((model) => (
                          <option key={model} value={model}>
                            {model}
                          </option>
                        ))}
                        {inspection.vehicleMake && inspection.vehicleMake !== OTHER_OPTION && (
                          <option value={OTHER_OPTION}>Other</option>
                        )}
                      </select>
                    </div>

                    {(inspection.vehicleMake === OTHER_OPTION ||
                      inspection.vehicleModel === OTHER_OPTION) && (
                      <div>
                        <label className="mb-1.5 block text-xs font-semibold text-slate-600">
                          Custom Model *
                        </label>
                        <input
                          className={INPUT_CLASS}
                          required
                          placeholder="Enter Vehicle Model"
                          value={customInspectionModel}
                          onChange={(e) => setCustomInspectionModel(e.target.value)}
                        />
                      </div>
                    )}

                    <div>
                      <label className="mb-1.5 block text-xs font-semibold text-slate-600">
                        Model Year *
                      </label>
                      <input
                        className={INPUT_CLASS}
                        required
                        type="number"
                        placeholder="e.g. 2019"
                        value={inspection.year}
                        onChange={(e) => setInspection((p) => ({ ...p, year: e.target.value }))}
                      />
                    </div>

                    <div>
                      <label className="mb-1.5 block text-xs font-semibold text-slate-600">
                        Observed Exterior Color
                      </label>
                      <input
                        className={INPUT_CLASS}
                        placeholder="e.g. Pearl White (or Repainted Black)"
                        value={inspection.color}
                        onChange={(e) => setInspection((p) => ({ ...p, color: e.target.value }))}
                      />
                    </div>

                    <div>
                      <label className="mb-1.5 block text-xs font-semibold text-slate-600">
                        Registration Plate
                      </label>
                      <input
                        className={`${INPUT_CLASS} font-mono uppercase`}
                        placeholder="ABC-123-DE"
                        value={inspection.regNo}
                        maxLength={12}
                        pattern="[A-Za-z]{3}-?[0-9]{3}-?[A-Za-z]{2}"
                        title="Use format like ABC-123-DE."
                        onChange={(e) =>
                          setInspection((p) => ({ ...p, regNo: e.target.value.toUpperCase() }))
                        }
                      />
                    </div>

                    <div>
                      <label className="mb-1.5 block text-xs font-semibold text-slate-600">
                        Odometer Mileage (km)
                      </label>
                      <input
                        className={`${INPUT_CLASS} tabular-nums`}
                        placeholder="e.g. 64500"
                        value={inspection.mileage}
                        onChange={(e) => setInspection((p) => ({ ...p, mileage: e.target.value }))}
                      />
                    </div>

                    <div>
                      <label className="mb-1.5 block text-xs font-semibold text-slate-600">
                        Observed Transmission *
                      </label>
                      <select
                        className={INPUT_CLASS}
                        required
                        value={inspection.transmission}
                        onChange={(e) =>
                          setInspection((p) => ({ ...p, transmission: e.target.value }))
                        }
                      >
                        <option value="" disabled>
                          Select Transmission
                        </option>
                        <option value="Automatic">Automatic</option>
                        <option value="Manual">Manual</option>
                      </select>
                    </div>

                    <div>
                      <label className="mb-1.5 block text-xs font-semibold text-slate-600">
                        Observed Fuel Type *
                      </label>
                      <select
                        className={INPUT_CLASS}
                        required
                        value={inspection.fuelType}
                        onChange={(e) => setInspection((p) => ({ ...p, fuelType: e.target.value }))}
                      >
                        <option value="" disabled>
                          Select Fuel Type
                        </option>
                        <option value="Petrol">Petrol</option>
                        <option value="Diesel">Diesel</option>
                        <option value="Hybrid">Hybrid</option>
                        <option value="Electric">Electric</option>
                      </select>
                    </div>

                    <div>
                      <label className="mb-1.5 block text-xs font-semibold text-slate-600">
                        Overall Verdict
                      </label>
                      <select
                        className={INPUT_CLASS}
                        value={inspection.overallVerdict}
                        onChange={(e) =>
                          setInspection((p) => ({ ...p, overallVerdict: e.target.value }))
                        }
                      >
                        {VERDICT_OPTIONS.map((option) => (
                          <option key={option} value={option}>
                            {option}
                          </option>
                        ))}
                      </select>
                    </div>
                  </div>

                  {/* VIN vs. Physical Verification & Repaint Notes */}
                  <div className="mt-6 grid gap-4 border-t border-slate-100 pt-5 lg:grid-cols-3">
                    <div>
                      <label className="mb-1.5 block text-xs font-semibold text-slate-600">
                        VIN vs. Physical Match Status
                      </label>
                      <select
                        className={INPUT_CLASS}
                        value={inspection.vinMatchStatus}
                        onChange={(e) =>
                          setInspection((p) => ({ ...p, vinMatchStatus: e.target.value }))
                        }
                      >
                        {VIN_MATCH_STATUS_OPTIONS.map((option) => (
                          <option key={option} value={option}>
                            {option}
                          </option>
                        ))}
                      </select>
                    </div>
                    <div className="lg:col-span-2">
                      <label className="mb-1.5 block text-xs font-semibold text-slate-600">
                        Repaint, Conversion, or VIN Discrepancy Notes
                      </label>
                      <input
                        className={INPUT_CLASS}
                        placeholder="e.g. Repainted silver over original white, aftermarket LED headlights, or engine/gearbox matches factory spec…"
                        value={inspection.vinDiscrepancyNotes}
                        onChange={(e) =>
                          setInspection((p) => ({ ...p, vinDiscrepancyNotes: e.target.value }))
                        }
                      />
                    </div>
                  </div>
                </section>

                {/* Step 02: 7-System Checklist */}
                <section className="rounded-2xl border border-slate-200/90 bg-white p-6 shadow-[0_6px_18px_rgba(15,23,42,0.03)]">
                  <div className="mb-5 border-b border-slate-100 pb-4">
                    <p className="font-mono text-xs font-semibold uppercase tracking-[0.16em] text-brand-copper-dark">
                      Step 02
                    </p>
                    <h2 className="mt-1 font-heading text-lg font-bold text-slate-900">
                      7-System Inspection Checklist
                    </h2>
                    <p className="mt-1 text-xs text-slate-500">
                      Tap a condition grade for each item and record notes wherever faults or wear
                      are observed.
                    </p>
                  </div>

                  <div className="space-y-5">
                    {groupedChecklist.map((group, groupIdx) => (
                      <div
                        key={group.title}
                        className="rounded-2xl border border-slate-200/80 bg-slate-50/70 p-4 sm:p-5"
                      >
                        <h3 className="mb-3.5 flex items-center gap-2 font-heading text-sm font-bold text-slate-900">
                          <span className="font-mono text-xs text-brand-copper-dark tabular-nums">
                            {String(groupIdx + 1).padStart(2, '0')}
                          </span>
                          <span>{group.title}</span>
                        </h3>

                        <div className="space-y-2.5">
                          {group.rows.map((item, idx) => (
                            <div
                              key={`${group.title}-${item.label}`}
                              className="grid gap-3 rounded-xl border border-slate-200/80 bg-white p-3 lg:grid-cols-[180px_auto_1fr] lg:items-center"
                            >
                              <span className="text-sm font-semibold text-slate-800">
                                {item.label}
                              </span>

                              {/* Interactive Segmented Status Buttons */}
                              <div className="inline-flex rounded-lg border border-slate-200 bg-slate-50 p-0.5">
                                {CHECKLIST_STATUSES.map((statusOption) => {
                                  const selected = item.status === statusOption;
                                  const activeStyle =
                                    statusOption === 'Good'
                                      ? 'bg-emerald-600 text-white shadow-xs'
                                      : statusOption === 'Needs Attention'
                                        ? 'bg-amber-500 text-white shadow-xs'
                                        : 'bg-rose-600 text-white shadow-xs';
                                  return (
                                    <button
                                      key={statusOption}
                                      type="button"
                                      onClick={() =>
                                        updateChecklist(group.title, idx, 'status', statusOption)
                                      }
                                      className={`rounded-md px-2.5 py-1.5 text-xs font-semibold transition whitespace-nowrap ${
                                        selected
                                          ? activeStyle
                                          : 'text-slate-600 hover:text-slate-900'
                                      }`}
                                    >
                                      {statusOption}
                                    </button>
                                  );
                                })}
                              </div>

                              <input
                                className="w-full rounded-lg border border-slate-200 bg-slate-50/60 px-3 py-2 text-xs text-slate-800 placeholder:text-slate-400 outline-none transition focus:border-primary focus:bg-white"
                                placeholder="Add inspector note (optional)"
                                value={item.note}
                                onChange={(e) =>
                                  updateChecklist(group.title, idx, 'note', e.target.value)
                                }
                              />
                            </div>
                          ))}
                        </div>
                      </div>
                    ))}
                  </div>
                </section>

                {/* Step 03: Recommendation & Photo Evidence */}
                <section className="rounded-2xl border border-slate-200/90 bg-white p-6 shadow-[0_6px_18px_rgba(15,23,42,0.03)]">
                  <div className="mb-5 border-b border-slate-100 pb-4">
                    <p className="font-mono text-xs font-semibold uppercase tracking-[0.16em] text-brand-copper-dark">
                      Step 03
                    </p>
                    <h2 className="mt-1 font-heading text-lg font-bold text-slate-900">
                      Final Recommendation &amp; Photo Evidence
                    </h2>
                  </div>

                  <label className="mb-1.5 block text-xs font-semibold text-slate-600">
                    Summary Recommendation for Buyer / Client
                  </label>
                  <textarea
                    className={INPUT_CLASS}
                    rows={4}
                    placeholder="Summarize key mechanical, electrical, or body findings and whether the vehicle is recommended for purchase…"
                    value={inspection.recommendation}
                    onChange={(e) =>
                      setInspection((p) => ({ ...p, recommendation: e.target.value }))
                    }
                  />

                  <div className="mt-5">
                    <label className="flex cursor-pointer flex-col items-center justify-center gap-2 rounded-2xl border border-dashed border-slate-300 bg-slate-50 px-6 py-7 text-center transition hover:border-primary hover:bg-primary/5">
                      <i className="fas fa-camera text-xl text-primary" aria-hidden="true" />
                      <span className="text-sm font-semibold text-slate-800">
                        Upload Inspection Photos ({inspection.images.length}/10)
                      </span>
                      <span className="text-xs text-slate-500">
                        Capture clear photos of VIN plate, dashboard warning lights, engine bay,
                        tires, and any defects.
                      </span>
                      <input
                        type="file"
                        accept="image/*"
                        multiple
                        onChange={(e) => uploadInspectionImages(e.target.files)}
                        className="hidden"
                      />
                    </label>

                    {inspection.images.length > 0 && (
                      <div className="mt-4 grid grid-cols-2 gap-3 sm:grid-cols-4 md:grid-cols-5">
                        {inspection.images.map((img, idx) => (
                          <div
                            key={`preview-${idx}`}
                            className="group relative overflow-hidden rounded-xl border border-slate-200 bg-slate-100"
                          >
                            <img
                              src={img}
                              alt={`Inspection evidence ${idx + 1}`}
                              className="aspect-square w-full object-cover"
                            />
                            <button
                              type="button"
                              onClick={() => removeInspectionImage(idx)}
                              aria-label={`Remove photo ${idx + 1}`}
                              className="absolute right-1.5 top-1.5 flex h-7 w-7 items-center justify-center rounded-lg bg-slate-950/75 text-xs text-white transition hover:bg-rose-600"
                            >
                              <i className="fas fa-times" aria-hidden="true" />
                            </button>
                          </div>
                        ))}
                      </div>
                    )}
                  </div>
                </section>

                {/* Submit Bar */}
                <div className="flex flex-col gap-3 rounded-2xl border border-slate-200 bg-white p-5 sm:flex-row sm:items-center sm:justify-between">
                  <p className="text-xs text-slate-500">
                    {editingReportId
                      ? 'Save your updated information to the library or re-export a refreshed branded PDF.'
                      : 'Submitting saves this report to your library and automatically downloads the branded A4 PDF.'}
                  </p>
                  <div className="flex flex-wrap items-center gap-2.5">
                    {editingReportId && (
                      <button
                        type="button"
                        disabled={savingInspection}
                        onClick={(e) => submitInspection(e, { downloadPdf: false })}
                        className="inline-flex items-center justify-center gap-2 rounded-xl border border-slate-300 bg-white px-5 py-3.5 text-sm font-semibold text-slate-800 transition hover:border-primary hover:text-primary disabled:opacity-60 whitespace-nowrap"
                      >
                        <i className="fas fa-check text-xs" aria-hidden="true" />
                        {savingInspection ? 'Saving…' : 'Save Changes Only'}
                      </button>
                    )}
                    <button
                      className="btn-shimmer inline-flex items-center justify-center gap-2 rounded-xl bg-primary px-7 py-3.5 text-sm font-semibold text-white shadow-[0_10px_26px_rgba(0,31,63,0.18)] transition hover:bg-brand-navy-deep disabled:opacity-60 whitespace-nowrap"
                      type="submit"
                      disabled={savingInspection}
                    >
                      <i className="fas fa-file-pdf text-sm" aria-hidden="true" />
                      {savingInspection
                        ? 'Saving…'
                        : editingReportId
                          ? 'Save Changes & Download PDF'
                          : 'Save Inspection & Download PDF'}
                    </button>
                  </div>
                </div>
              </form>
            )}

            {/* ── TAB 3: REPORT LIBRARY ── */}
            {activeTab === 'records' && (
              <section className="rounded-2xl border border-slate-200/90 bg-white p-6 shadow-[0_8px_24px_rgba(15,23,42,0.03)]">
                <div className="flex flex-col gap-4 border-b border-slate-100 pb-5 lg:flex-row lg:items-center lg:justify-between">
                  <div>
                    <p className="text-xs font-semibold uppercase tracking-[0.2em] text-brand-copper-dark">
                      Archive
                    </p>
                    <h1 className="mt-1 font-heading text-2xl font-bold text-slate-900">
                      Inspection Report Library
                    </h1>
                  </div>

                  {/* Search + Verdict Filter */}
                  <div className="flex flex-col gap-3 sm:flex-row sm:items-center">
                    <div className="flex items-center gap-2 rounded-xl border border-slate-200 bg-slate-50 px-3.5 py-2">
                      <i className="fas fa-search text-xs text-slate-400" aria-hidden="true" />
                      <input
                        type="search"
                        value={recordQuery}
                        onChange={(e) => setRecordQuery(e.target.value)}
                        placeholder="Search vehicle, plate, VIN…"
                        className="w-full border-0 bg-transparent text-xs text-slate-900 outline-none placeholder:text-slate-400 sm:w-52"
                      />
                    </div>

                    <div className="flex flex-wrap gap-1.5">
                      {['All', ...VERDICT_OPTIONS].map((opt) => (
                        <button
                          key={opt}
                          type="button"
                          onClick={() => setRecordVerdictFilter(opt)}
                          className={`rounded-lg px-3 py-1.5 text-xs font-semibold transition whitespace-nowrap ${
                            recordVerdictFilter === opt
                              ? 'bg-primary text-white'
                              : 'border border-slate-200 bg-white text-slate-600 hover:text-slate-900'
                          }`}
                        >
                          {opt}
                        </button>
                      ))}
                    </div>
                  </div>
                </div>

                {loadingReports ? (
                  <p className="py-12 text-center text-sm text-slate-500">Loading records…</p>
                ) : filteredReports.length === 0 ? (
                  <div className="py-12 text-center">
                    <p className="text-sm font-semibold text-slate-700">
                      {reports.length === 0 ? 'No inspections recorded yet' : 'No matching reports'}
                    </p>
                    <p className="mt-1 text-xs text-slate-500">
                      {reports.length === 0
                        ? 'Create your first pre-purchase vehicle report to populate your library.'
                        : 'Adjust your search keyword or verdict filter.'}
                    </p>
                    {reports.length === 0 && (
                      <button
                        type="button"
                        onClick={() => handleTabChange('new')}
                        className="mt-4 inline-flex items-center gap-2 rounded-xl bg-primary px-5 py-2.5 text-xs font-semibold text-white transition hover:bg-brand-navy-deep"
                      >
                        Start New Inspection
                      </button>
                    )}
                  </div>
                ) : (
                  <div className="mt-4 divide-y divide-slate-100">
                    {filteredReports.map((report) => (
                      <article
                        key={report._id}
                        className="flex flex-col gap-4 py-4 md:flex-row md:items-center md:justify-between"
                      >
                        <div className="min-w-0">
                          <h3 className="text-base font-bold text-slate-900">
                            {report.vehicleLabel}
                          </h3>
                          <div className="mt-1 flex flex-wrap items-center gap-x-4 gap-y-1 text-xs text-slate-500 tabular-nums">
                            <span>{new Date(report.inspectedAt).toLocaleString()}</span>
                            {report.vehicleRegNo && (
                              <span className="font-mono text-slate-700">
                                Plate: {report.vehicleRegNo}
                              </span>
                            )}
                            {report.vin && (
                              <span className="font-mono text-slate-700">VIN: {report.vin}</span>
                            )}
                          </div>
                        </div>

                        <div className="flex flex-wrap items-center gap-2.5">
                          <span
                            className={`inline-flex rounded-lg border px-3 py-1 text-xs font-semibold ${verdictBadgeClass(
                              report.overallVerdict
                            )}`}
                          >
                            {report.overallVerdict}
                          </span>
                          <button
                            className="inline-flex items-center gap-2 rounded-xl border border-slate-200 bg-white px-4 py-2 text-xs font-semibold text-slate-700 transition hover:border-primary hover:text-primary whitespace-nowrap"
                            type="button"
                            onClick={() => startEditingReport(report)}
                          >
                            <i className="fas fa-pen text-[11px]" aria-hidden="true" />
                            Edit
                          </button>
                          <button
                            className="inline-flex items-center gap-2 rounded-xl bg-primary px-4 py-2 text-xs font-semibold text-white transition hover:bg-brand-navy-deep whitespace-nowrap"
                            type="button"
                            onClick={() => createReportPdf(report, account)}
                          >
                            <i className="fas fa-download text-[11px]" aria-hidden="true" />
                            Download PDF
                          </button>
                        </div>
                      </article>
                    ))}
                  </div>
                )}
              </section>
            )}

            {/* ── TAB 4: BRAND & SIGNATURE SETTINGS ── */}
            {activeTab === 'settings' && (
              <section className="rounded-2xl border border-slate-200/90 bg-white p-6 shadow-[0_8px_24px_rgba(15,23,42,0.03)]">
                <div className="mb-6 border-b border-slate-100 pb-4">
                  <p className="text-xs font-semibold uppercase tracking-[0.2em] text-brand-copper-dark">
                    Account &amp; PDF Branding
                  </p>
                  <h1 className="mt-1 font-heading text-2xl font-bold text-slate-900">
                    Workshop Identity &amp; Signature
                  </h1>
                  <p className="mt-1 text-sm text-slate-500">
                    These details, logo, and digital signature appear on every PDF inspection report
                    you export.
                  </p>
                </div>

                <form className="grid gap-4 md:grid-cols-2" onSubmit={saveSettings}>
                  <div>
                    <label className="mb-1.5 block text-xs font-semibold text-slate-600">
                      Inspector Full Name
                    </label>
                    <input
                      className={INPUT_CLASS}
                      required
                      placeholder="Full Name"
                      value={settings.fullName}
                      onChange={(e) =>
                        setSettings((prev) => ({ ...prev, fullName: e.target.value }))
                      }
                    />
                  </div>
                  <div>
                    <label className="mb-1.5 block text-xs font-semibold text-slate-600">
                      Email Address
                    </label>
                    <input
                      className={INPUT_CLASS}
                      required
                      type="email"
                      placeholder="Email"
                      value={settings.email}
                      onChange={(e) => setSettings((prev) => ({ ...prev, email: e.target.value }))}
                    />
                  </div>
                  <div>
                    <label className="mb-1.5 block text-xs font-semibold text-slate-600">
                      WhatsApp / Contact Number
                    </label>
                    <input
                      className={INPUT_CLASS}
                      required
                      placeholder="WhatsApp Number"
                      value={settings.phone}
                      onChange={(e) => setSettings((prev) => ({ ...prev, phone: e.target.value }))}
                    />
                  </div>
                  <div>
                    <label className="mb-1.5 block text-xs font-semibold text-slate-600">
                      Company Name
                    </label>
                    <input
                      className={INPUT_CLASS}
                      required
                      placeholder="Company Name"
                      value={settings.companyName}
                      onChange={(e) =>
                        setSettings((prev) => ({ ...prev, companyName: e.target.value }))
                      }
                    />
                  </div>
                  <div className="md:col-span-2">
                    <label className="mb-1.5 block text-xs font-semibold text-slate-600">
                      Company Address
                    </label>
                    <textarea
                      className={INPUT_CLASS}
                      rows={2}
                      required
                      placeholder="Company Address"
                      value={settings.companyAddress}
                      onChange={(e) =>
                        setSettings((prev) => ({ ...prev, companyAddress: e.target.value }))
                      }
                    />
                  </div>

                  {/* Logo Upload Card */}
                  <div className="rounded-2xl border border-slate-200 bg-slate-50 p-4">
                    <div className="flex items-center justify-between gap-3">
                      <div>
                        <p className="text-sm font-semibold text-slate-900">Company Logo</p>
                        <p className="mt-0.5 text-xs text-slate-500">
                          Shown in the PDF report header
                        </p>
                      </div>
                      {settings.companyLogoDataUrl && (
                        <img
                          className="h-14 w-16 rounded-xl border border-slate-200 bg-white object-contain p-1"
                          src={settings.companyLogoDataUrl}
                          alt="Company logo preview"
                        />
                      )}
                    </div>
                    <label className="mt-4 flex cursor-pointer items-center justify-center gap-2 rounded-xl border border-dashed border-slate-300 bg-white px-4 py-3 text-xs font-semibold text-slate-700 transition hover:border-primary hover:text-primary">
                      <i className="fas fa-upload" aria-hidden="true" />
                      Upload New Logo
                      <input
                        type="file"
                        accept="image/*"
                        onChange={(e) => uploadSettingsCompanyLogo(e.target.files?.[0])}
                        className="hidden"
                      />
                    </label>
                  </div>

                  {/* Signature Upload Card */}
                  <div className="rounded-2xl border border-slate-200 bg-slate-50 p-4">
                    <div className="flex items-center justify-between gap-3">
                      <div>
                        <p className="text-sm font-semibold text-slate-900">Inspector Signature</p>
                        <p className="mt-0.5 text-xs text-slate-500">
                          Placed above your name at the bottom of PDFs
                        </p>
                      </div>
                      {settings.signatureDataUrl && (
                        <img
                          className="h-14 w-24 rounded-xl border border-slate-200 bg-white object-contain p-1"
                          src={settings.signatureDataUrl}
                          alt="Inspector signature preview"
                        />
                      )}
                    </div>
                    <label className="mt-4 flex cursor-pointer items-center justify-center gap-2 rounded-xl border border-dashed border-slate-300 bg-white px-4 py-3 text-xs font-semibold text-slate-700 transition hover:border-primary hover:text-primary">
                      <i className="fas fa-signature" aria-hidden="true" />
                      Upload New Signature
                      <input
                        type="file"
                        accept="image/*"
                        onChange={(e) => uploadSettingsSignature(e.target.files?.[0])}
                        className="hidden"
                      />
                    </label>
                  </div>

                  <div className="flex justify-end pt-2 md:col-span-2">
                    <button
                      className="btn-shimmer rounded-xl bg-primary px-7 py-3.5 text-sm font-semibold text-white shadow-[0_10px_24px_rgba(0,31,63,0.18)] transition hover:bg-brand-navy-deep disabled:opacity-60"
                      type="submit"
                      disabled={savingSettings}
                    >
                      {savingSettings ? 'Saving Changes…' : 'Save Settings'}
                    </button>
                  </div>
                </form>
              </section>
            )}
          </main>
      </div>
    </div>
  );
}
