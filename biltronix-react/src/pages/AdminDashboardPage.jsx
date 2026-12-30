import React, { useEffect, useMemo, useState } from 'react';
import { Link } from 'react-router-dom';
import {
  adminLogin,
  clearAdminSession,
  createCarTip,
  createStockItem,
  decodeAdminVehicleVin,
  deleteCarTip,
  deleteStockItem,
  fetchAdminDashboardData,
  fetchCarTips,
  hasAdminSession,
  hasAuthError,
  fetchStockItems,
  setStockItemSoldStatus,
  updateCarTip,
  updateStockItem,
} from '../lib/sanityClient.js';
import { OTHER_OPTION, VEHICLE_MAKES, VEHICLE_MODELS_BY_MAKE } from '../lib/vehicleOptions.js';

function toSlug(input) {
  return String(input || '')
    .toLowerCase()
    .trim()
    .replace(/\s+/g, '-');
}

function formatDate(dateString) {
  if (!dateString) return '-';
  const date = new Date(dateString);
  if (Number.isNaN(date.getTime())) return dateString;
  return date.toLocaleDateString(undefined, { month: 'short', day: 'numeric', year: 'numeric' });
}

const STOCK_CATEGORIES = [
  { panel: 'vehicle', value: 'vehicle', label: 'Vehicle', addLabel: 'Add Vehicle' },
  { panel: 'car-parts', value: 'car-parts', label: 'Car Parts', addLabel: 'Add Car Part' },
  { panel: 'accessories', value: 'accessories', label: 'Accessories', addLabel: 'Add Accessories' },
];

const VEHICLE_CONDITIONS = ['New', 'Foreign Used', 'Nigerian Used'];
const VEHICLE_TRANSMISSIONS = ['Automatic', 'Manual'];
const VEHICLE_FUEL_TYPES = ['Petrol', 'Diesel', 'Hybrid', 'Electric'];
const PART_CONDITIONS = ['OEM / Genuine New', 'Aftermarket New', 'Refurbished / Tested Used'];
const UNIVERSAL_MAKE_OPTION = 'Universal / Multi-Make';
const ALL_MODELS_OPTION = 'All Models';
const TIP_CATEGORIES = ['General', 'Maintenance', 'Safety', 'Engine Care', 'Performance', 'Buying Guide'];
const VIN_REGEX = /^[A-HJ-NPR-Z0-9]{17}$/;
const MAX_GALLERY_IMAGES = 10;
const MAX_SCAN_PDF_BYTES = 8 * 1024 * 1024;

function normalizeToken(str) {
  return String(str || '').toLowerCase().replace(/[^a-z0-9]/g, '');
}

function matchVehicleMakeModel(rawMake, rawModel) {
  const cleanMake = String(rawMake || '').trim();
  const cleanModel = String(rawModel || '').trim();
  if (!cleanMake) {
    return { make: '', customMake: '', model: '', customModel: '' };
  }

  const targetMake = normalizeToken(cleanMake);
  const matchedMake = VEHICLE_MAKES.find((m) => normalizeToken(m) === targetMake);

  if (!matchedMake) {
    return {
      make: OTHER_OPTION,
      customMake: cleanMake,
      model: OTHER_OPTION,
      customModel: cleanModel,
    };
  }

  if (!cleanModel) {
    return { make: matchedMake, customMake: '', model: '', customModel: '' };
  }

  const models = VEHICLE_MODELS_BY_MAKE[matchedMake] || [];
  const targetModel = normalizeToken(cleanModel);
  const exactModel = models.find((m) => normalizeToken(m) === targetModel);
  if (exactModel) {
    return { make: matchedMake, customMake: '', model: exactModel, customModel: '' };
  }

  const partialModel = models.find(
    (m) => targetModel.includes(normalizeToken(m)) || normalizeToken(m).includes(targetModel)
  );
  if (partialModel) {
    return { make: matchedMake, customMake: '', model: partialModel, customModel: '' };
  }

  return {
    make: matchedMake,
    customMake: '',
    model: OTHER_OPTION,
    customModel: cleanModel,
  };
}

function mapVinTransmission(raw) {
  const val = String(raw || '').toLowerCase();
  if (!val) return '';
  if (val.includes('manual')) return 'Manual';
  return 'Automatic';
}

function mapVinFuelType(raw) {
  const val = String(raw || '').toLowerCase();
  if (!val) return '';
  if (val.includes('electric') && !val.includes('hybrid')) return 'Electric';
  if (val.includes('hybrid')) return 'Hybrid';
  if (val.includes('diesel')) return 'Diesel';
  if (val.includes('gas') || val.includes('petrol') || val.includes('flex')) return 'Petrol';
  return '';
}

function FilePreviewThumb({ file, onRemove, disabled }) {
  const [previewUrl, setPreviewUrl] = useState('');

  useEffect(() => {
    if (!file) {
      setPreviewUrl('');
      return undefined;
    }
    const url = URL.createObjectURL(file);
    setPreviewUrl(url);
    return () => URL.revokeObjectURL(url);
  }, [file]);

  if (!previewUrl) return null;

  return (
    <div className='group relative aspect-square overflow-hidden rounded-lg border border-glass-border bg-slate-100'>
      <img src={previewUrl} alt={file.name || 'Preview'} className='h-full w-full object-cover' />
      <button
        type='button'
        className='absolute right-0.5 top-0.5 flex h-5 w-5 cursor-pointer items-center justify-center rounded-full bg-slate-900/75 text-[0.6rem] text-white transition hover:bg-error'
        onClick={onRemove}
        disabled={disabled}
        aria-label={`Remove ${file.name || 'image'}`}
      >
        <i className='fas fa-times' aria-hidden='true'></i>
      </button>
    </div>
  );
}

const naira = new Intl.NumberFormat('en-NG', {
  style: 'currency',
  currency: 'NGN',
  maximumFractionDigits: 0,
});

function PriceCell({ item }) {
  const base = item.unitPrice || 0;
  const offer = item.offerPrice || 0;
  if (offer > 0 && offer !== base) {
    return (
      <div className='flex flex-col'>
        <span className='text-text-muted line-through'>{naira.format(base)}</span>
        <span className='font-bold text-success'>{naira.format(offer)}</span>
      </div>
    );
  }
  return <span>{naira.format(base)}</span>;
}

export default function AdminDashboardPage() {
  const [activePanel, setActivePanel] = useState('overview');
  const [isAuthenticated, setIsAuthenticated] = useState(() => hasAdminSession());
  const [loginEmail, setLoginEmail] = useState('');
  const [loginPassword, setLoginPassword] = useState('');
  const [loginError, setLoginError] = useState('');
  const [sidebarOpen, setSidebarOpen] = useState(false);
  const [bookingStatus, setBookingStatus] = useState('all');
  const [bookingQuery, setBookingQuery] = useState('');
  const [orderChannel, setOrderChannel] = useState('all');
  const [orderQuery, setOrderQuery] = useState('');
  const [dashboardData, setDashboardData] = useState({ bookings: [], orders: [] });
  const [isLoading, setIsLoading] = useState(true);
  const [error, setError] = useState('');
  const [stockItems, setStockItems] = useState([]);
  const [stockLoading, setStockLoading] = useState(true);
  const [stockError, setStockError] = useState('');
  const [stockMessage, setStockMessage] = useState('');
  const [savingItemId, setSavingItemId] = useState('');
  const [carTips, setCarTips] = useState([]);
  const [tipsLoading, setTipsLoading] = useState(true);
  const [tipsError, setTipsError] = useState('');
  const [tipsMessage, setTipsMessage] = useState('');
  const [savingTipId, setSavingTipId] = useState('');
  const [newTipTitle, setNewTipTitle] = useState('');
  const [newTipBody, setNewTipBody] = useState('');
  const [newTipCategory, setNewTipCategory] = useState('General');
  const [newTipImageFile, setNewTipImageFile] = useState(null);
  const [editingTipId, setEditingTipId] = useState('');
  const [editingItemId, setEditingItemId] = useState('');
  const [newItemName, setNewItemName] = useState('');
  const [newItemDescription, setNewItemDescription] = useState('');
  const [newItemUnitPrice, setNewItemUnitPrice] = useState('');
  const [newItemOfferPrice, setNewItemOfferPrice] = useState('');
  const [newPrimaryImageFile, setNewPrimaryImageFile] = useState(null);
  const [existingPrimaryImageUrl, setExistingPrimaryImageUrl] = useState('');
  const [newOtherImageFiles, setNewOtherImageFiles] = useState([]);
  const [existingOtherImageUrls, setExistingOtherImageUrls] = useState([]);
  const [newVehicleMake, setNewVehicleMake] = useState('');
  const [newVehicleModel, setNewVehicleModel] = useState('');
  const [customNewVehicleMake, setCustomNewVehicleMake] = useState('');
  const [customNewVehicleModel, setCustomNewVehicleModel] = useState('');
  const [newVehicleDescription, setNewVehicleDescription] = useState('');
  const [newVehicleYear, setNewVehicleYear] = useState(String(new Date().getFullYear()));
  const [newVehicleColor, setNewVehicleColor] = useState('');
  const [newVehicleMileage, setNewVehicleMileage] = useState('');
  const [newVehicleCondition, setNewVehicleCondition] = useState(VEHICLE_CONDITIONS[0]);
  const [newVehicleTransmission, setNewVehicleTransmission] = useState(VEHICLE_TRANSMISSIONS[0]);
  const [newVehicleFuelType, setNewVehicleFuelType] = useState(VEHICLE_FUEL_TYPES[0]);
  const [newVehicleVin, setNewVehicleVin] = useState('');
  const [newVehicleVinSpecs, setNewVehicleVinSpecs] = useState(null);
  const [newVehicleScanPdfFile, setNewVehicleScanPdfFile] = useState(null);
  const [existingScanReportFileName, setExistingScanReportFileName] = useState('');
  const [existingScanReportDownloadUrl, setExistingScanReportDownloadUrl] = useState('');
  const [removeExistingScanReport, setRemoveExistingScanReport] = useState(false);
  const [newPartMake, setNewPartMake] = useState('');
  const [customNewPartMake, setCustomNewPartMake] = useState('');
  const [newPartModel, setNewPartModel] = useState('');
  const [customNewPartModel, setCustomNewPartModel] = useState('');
  const [newPartCompatibleYears, setNewPartCompatibleYears] = useState('');
  const [newPartNumber, setNewPartNumber] = useState('');
  const [newPartCondition, setNewPartCondition] = useState(PART_CONDITIONS[0]);
  const [newPartEngineSpec, setNewPartEngineSpec] = useState('');
  const [newPartWarranty, setNewPartWarranty] = useState('');
  const [vinLookupLoading, setVinLookupLoading] = useState(false);
  const [vinLookupError, setVinLookupError] = useState('');
  const [vinLookupSuccess, setVinLookupSuccess] = useState('');
  const [showVehicleForm, setShowVehicleForm] = useState(false);
  const [showCarPartForm, setShowCarPartForm] = useState(false);
  const [showAccessoriesForm, setShowAccessoriesForm] = useState(false);
  const [showTipForm, setShowTipForm] = useState(false);
  const [deleteModal, setDeleteModal] = useState({
    open: false,
    type: '',
    id: '',
    label: '',
    processing: false,
  });

  const todayIso = useMemo(() => new Date().toISOString().split('T')[0], []);

  const loadDashboardData = async () => {
    setIsLoading(true);
    setError('');

    try {
      const data = await fetchAdminDashboardData();
      setDashboardData(data);
    } catch (loadError) {
      if (!handleAuthFailure(loadError)) {
        setDashboardData({ bookings: [], orders: [] });
        setError(loadError instanceof Error ? loadError.message : 'Failed to load dashboard data from API.');
      }
    } finally {
      setIsLoading(false);
    }
  };

  useEffect(() => {
    if (!isAuthenticated) return;
    loadDashboardData();
  }, [isAuthenticated]);

  const loadStockItems = async () => {
    setStockLoading(true);
    setStockError('');

    try {
      const items = await fetchStockItems();
      setStockItems(items);
    } catch (loadError) {
      if (!handleAuthFailure(loadError)) {
        setStockItems([]);
        setStockError(loadError instanceof Error ? loadError.message : 'Failed to load items.');
      }
    } finally {
      setStockLoading(false);
    }
  };

  useEffect(() => {
    if (!isAuthenticated) return;
    loadStockItems();
  }, [isAuthenticated]);

  const loadCarTips = async () => {
    setTipsLoading(true);
    setTipsError('');
    try {
      const tips = await fetchCarTips(200);
      setCarTips(tips);
    } catch (loadError) {
      if (!handleAuthFailure(loadError)) {
        setCarTips([]);
        setTipsError(loadError instanceof Error ? loadError.message : 'Failed to load car tips.');
      }
    } finally {
      setTipsLoading(false);
    }
  };

  useEffect(() => {
    if (!isAuthenticated) return;
    loadCarTips();
  }, [isAuthenticated]);

  const bookings = dashboardData.bookings;
  const orders = dashboardData.orders;

  const filteredBookings = useMemo(() => {
    return bookings.filter((booking) => {
      const statusMatch = bookingStatus === 'all' || toSlug(booking.status) === bookingStatus;
      const query = bookingQuery.trim().toLowerCase();
      const queryMatch =
        !query ||
        booking.id.toLowerCase().includes(query) ||
        booking.customer.toLowerCase().includes(query) ||
        booking.service.toLowerCase().includes(query);
      return statusMatch && queryMatch;
    });
  }, [bookings, bookingStatus, bookingQuery]);

  const filteredOrders = useMemo(() => {
    return orders.filter((order) => {
      const channelMatch = orderChannel === 'all' || order.channel.toLowerCase() === orderChannel;
      const query = orderQuery.trim().toLowerCase();
      const queryMatch =
        !query ||
        order.id.toLowerCase().includes(query) ||
        order.customer.toLowerCase().includes(query) ||
        order.item.toLowerCase().includes(query);
      return channelMatch && queryMatch;
    });
  }, [orders, orderChannel, orderQuery]);

  const metrics = useMemo(() => {
    const vehicleCount = stockItems.filter((item) => item.category === 'vehicle').length;
    const carPartCount = stockItems.filter((item) => item.category === 'car-parts').length;
    const accessoriesCount = stockItems.filter((item) => item.category === 'accessories').length;

    return [
      { label: 'Total Vehicles', value: String(vehicleCount), icon: 'fa-car-side' },
      { label: 'Total Car Parts', value: String(carPartCount), icon: 'fa-cogs' },
      { label: 'Total Accessories', value: String(accessoriesCount), icon: 'fa-toolbox' },
    ];
  }, [stockItems]);

  const overviewKpis = useMemo(() => {
    const totalBookings = bookings.length;
    const pendingBookings = bookings.filter((booking) => booking.status === 'Pending').length;
    const totalOrders = orders.length;
    const totalRevenue = orders.reduce((sum, order) => sum + order.amountValue, 0);
    const recent = (count) => (items) => items.slice(0, count);

    return {
      totalRevenue,
      kpis: [
        { label: 'Total Bookings', value: String(totalBookings), sub: `${pendingBookings} pending review`, icon: 'fa-calendar-check', tone: 'text-primary bg-slate-100' },
        { label: 'Total Orders', value: String(totalOrders), sub: 'All channels combined', icon: 'fa-receipt', tone: 'text-primary bg-slate-100' },
        { label: 'Total Revenue', value: naira.format(totalRevenue), sub: `${orders.length} transactions`, icon: 'fa-sack-dollar', tone: 'text-primary bg-slate-100' },
      ],
    };
  }, [bookings, orders]);

  const revenueByChannel = useMemo(() => {
    const totals = orders.reduce((acc, order) => {
      const key = order.channel;
      const next = (acc[key] || 0) + order.amountValue;
      return { ...acc, [key]: next };
    }, {});

    const overall = Object.values(totals).reduce((sum, value) => sum + value, 0);
    return Object.entries(totals)
      .map(([channel, value]) => ({
        channel,
        value,
        percentage: overall ? Math.round((value / overall) * 100) : 0,
      }))
      .sort((a, b) => b.value - a.value);
  }, [orders]);

  const bookingStatuses = useMemo(() => {
    const unique = Array.from(new Set(bookings.map((booking) => booking.status))).filter(Boolean);
    return unique;
  }, [bookings]);

  const orderChannels = useMemo(() => {
    const unique = Array.from(new Set(orders.map((order) => order.channel))).filter(Boolean);
    return unique;
  }, [orders]);

  const activeStockCategory = useMemo(() => {
    const found = STOCK_CATEGORIES.find((category) => category.panel === activePanel);
    return found ? found.value : '';
  }, [activePanel]);

  const stockItemsByCategory = useMemo(() => {
    return stockItems.filter((item) => item.category === activeStockCategory);
  }, [activeStockCategory, stockItems]);

  const activeStockMeta = useMemo(() => {
    return STOCK_CATEGORIES.find((item) => item.panel === activePanel) || null;
  }, [activePanel]);
  const isTipSaving = savingTipId === 'new' || (Boolean(editingTipId) && savingTipId === editingTipId);

  const vehicleStats = useMemo(() => {
    const vehicles = stockItems.filter((item) => item.category === 'vehicle');
    const newCount = vehicles.filter((item) => item.condition === 'New').length;
    const foreignUsedCount = vehicles.filter((item) => item.condition === 'Foreign Used').length;
    const nigerianUsedCount = vehicles.filter((item) => item.condition === 'Nigerian Used').length;
    return { totalVehicles: vehicles.length, newCount, foreignUsedCount, nigerianUsedCount };
  }, [stockItems]);
  const adminVehicleModelOptions = useMemo(() => {
    if (!newVehicleMake || newVehicleMake === OTHER_OPTION) return [];
    return VEHICLE_MODELS_BY_MAKE[newVehicleMake] || [];
  }, [newVehicleMake]);

  const adminPartModelOptions = useMemo(() => {
    if (!newPartMake || newPartMake === OTHER_OPTION || newPartMake === UNIVERSAL_MAKE_OPTION) return [];
    return VEHICLE_MODELS_BY_MAKE[newPartMake] || [];
  }, [newPartMake]);

  const isItemSaving = savingItemId === 'new' || (Boolean(editingItemId) && savingItemId === editingItemId);
  const totalGalleryCount = existingOtherImageUrls.length + newOtherImageFiles.length;

  const resetStockForm = () => {
    setEditingItemId('');
    setNewItemName('');
    setNewItemDescription('');
    setNewItemUnitPrice('');
    setNewItemOfferPrice('');
    setNewPrimaryImageFile(null);
    setExistingPrimaryImageUrl('');
    setNewOtherImageFiles([]);
    setExistingOtherImageUrls([]);
    setNewVehicleMake('');
    setNewVehicleModel('');
    setCustomNewVehicleMake('');
    setCustomNewVehicleModel('');
    setNewVehicleDescription('');
    setNewVehicleYear(String(new Date().getFullYear()));
    setNewVehicleColor('');
    setNewVehicleMileage('');
    setNewVehicleCondition(VEHICLE_CONDITIONS[0]);
    setNewVehicleTransmission(VEHICLE_TRANSMISSIONS[0]);
    setNewVehicleFuelType(VEHICLE_FUEL_TYPES[0]);
    setNewVehicleVin('');
    setNewVehicleVinSpecs(null);
    setNewVehicleScanPdfFile(null);
    setExistingScanReportFileName('');
    setExistingScanReportDownloadUrl('');
    setRemoveExistingScanReport(false);
    setNewPartMake('');
    setCustomNewPartMake('');
    setNewPartModel('');
    setCustomNewPartModel('');
    setNewPartCompatibleYears('');
    setNewPartNumber('');
    setNewPartCondition(PART_CONDITIONS[0]);
    setNewPartEngineSpec('');
    setNewPartWarranty('');
    setVinLookupError('');
    setVinLookupSuccess('');
  };

  const openAddStockForm = (panel) => {
    resetStockForm();
    setStockError('');
    setShowVehicleForm(panel === 'vehicle');
    setShowCarPartForm(panel === 'car-parts');
    setShowAccessoriesForm(panel === 'accessories');
  };

  const openEditStockForm = (item) => {
    resetStockForm();
    setStockError('');
    setEditingItemId(item._id);
    setNewItemUnitPrice(item.unitPrice ? String(item.unitPrice) : '');
    setNewItemOfferPrice(item.offerPrice ? String(item.offerPrice) : '');
    setExistingPrimaryImageUrl(item.primaryImageUrl || '');
    setExistingOtherImageUrls(Array.isArray(item.otherImageUrls) ? item.otherImageUrls.filter(Boolean) : []);

    if (item.category === 'vehicle') {
      const matched = matchVehicleMakeModel(item.make, item.model);
      setNewVehicleMake(matched.make);
      setCustomNewVehicleMake(matched.customMake);
      setNewVehicleModel(matched.model);
      setCustomNewVehicleModel(matched.customModel);
      setNewVehicleYear(item.year ? String(item.year) : String(new Date().getFullYear()));
      setNewVehicleColor(item.color || '');
      setNewVehicleMileage(item.mileage || '');
      setNewVehicleCondition(VEHICLE_CONDITIONS.includes(item.condition) ? item.condition : VEHICLE_CONDITIONS[0]);
      setNewVehicleTransmission(VEHICLE_TRANSMISSIONS.includes(item.transmission) ? item.transmission : VEHICLE_TRANSMISSIONS[0]);
      setNewVehicleFuelType(VEHICLE_FUEL_TYPES.includes(item.fuelType) ? item.fuelType : VEHICLE_FUEL_TYPES[0]);
      setNewVehicleDescription(item.description || '');
      setNewVehicleVin(item.vin || '');
      setNewVehicleVinSpecs(item.vinSpecs && typeof item.vinSpecs === 'object' ? item.vinSpecs : null);
      setExistingScanReportFileName(item.hasScanReport ? (item.scanReportFileName || 'scan-report.pdf') : '');
      setExistingScanReportDownloadUrl(item.hasScanReport ? (item.scanReportDownloadUrl || '') : '');
      setRemoveExistingScanReport(false);
      setShowVehicleForm(true);
      setShowCarPartForm(false);
      setShowAccessoriesForm(false);
    } else if (item.category === 'car-parts') {
      setNewItemName(item.name || '');
      setNewItemDescription(item.description || '');
      if (item.make === UNIVERSAL_MAKE_OPTION) {
        setNewPartMake(UNIVERSAL_MAKE_OPTION);
        setCustomNewPartMake('');
        setNewPartModel(item.model === ALL_MODELS_OPTION ? ALL_MODELS_OPTION : '');
        setCustomNewPartModel(item.model && item.model !== ALL_MODELS_OPTION ? item.model : '');
      } else {
        const matched = matchVehicleMakeModel(item.make, item.model === ALL_MODELS_OPTION ? '' : item.model);
        setNewPartMake(matched.make);
        setCustomNewPartMake(matched.customMake);
        setNewPartModel(item.model === ALL_MODELS_OPTION ? ALL_MODELS_OPTION : matched.model);
        setCustomNewPartModel(item.model === ALL_MODELS_OPTION ? '' : matched.customModel);
      }
      setNewPartCompatibleYears(item.compatibleYears || (item.year > 0 ? String(item.year) : ''));
      setNewPartNumber(item.partNumber || '');
      setNewPartCondition(PART_CONDITIONS.includes(item.condition) ? item.condition : PART_CONDITIONS[0]);
      setNewPartEngineSpec(item.engineSpec || '');
      setNewPartWarranty(item.warranty || '');
      setShowVehicleForm(false);
      setShowCarPartForm(true);
      setShowAccessoriesForm(false);
    } else {
      setNewItemName(item.name || '');
      setNewItemDescription(item.description || '');
      setShowVehicleForm(false);
      setShowCarPartForm(false);
      setShowAccessoriesForm(true);
    }
  };

  const applyVinSpecsToVehicleForm = (specs) => {
    if (!specs) return;
    if (specs.make || specs.model) {
      const matched = matchVehicleMakeModel(specs.make, specs.model);
      if (matched.make) setNewVehicleMake(matched.make);
      setCustomNewVehicleMake(matched.customMake);
      if (matched.model) setNewVehicleModel(matched.model);
      setCustomNewVehicleModel(matched.customModel);
    }
    if (specs.year) setNewVehicleYear(String(specs.year));
    const mappedTrans = mapVinTransmission(specs.transmission);
    if (mappedTrans) setNewVehicleTransmission(mappedTrans);
    const mappedFuel = mapVinFuelType(specs.fuelType);
    if (mappedFuel) setNewVehicleFuelType(mappedFuel);
  };

  const handleDecodeAdminVin = async (vinOverride) => {
    const cleanVin = String(vinOverride ?? newVehicleVin).trim().toUpperCase();
    setVinLookupError('');
    setVinLookupSuccess('');
    if (!VIN_REGEX.test(cleanVin)) {
      setVinLookupError('Enter a valid 17-character VIN (letters I, O, Q are not used in VINs).');
      return;
    }
    setVinLookupLoading(true);
    try {
      const specs = await decodeAdminVehicleVin(cleanVin);
      setNewVehicleVin(cleanVin);
      setNewVehicleVinSpecs(specs);
      applyVinSpecsToVehicleForm(specs);
      const summary = [specs.year, specs.make, specs.model, specs.trim].filter(Boolean).join(' ');
      setVinLookupSuccess(`Decoded factory specs: ${summary || cleanVin}`);
    } catch (decodeErr) {
      if (!handleAuthFailure(decodeErr)) {
        setVinLookupError(decodeErr instanceof Error ? decodeErr.message : 'Could not decode VIN right now.');
      }
    } finally {
      setVinLookupLoading(false);
    }
  };

  const handleAppendGalleryFiles = (fileList) => {
    const picked = Array.from(fileList || []).filter(Boolean);
    if (!picked.length) return;
    const remainingSlots = Math.max(0, MAX_GALLERY_IMAGES - existingOtherImageUrls.length - newOtherImageFiles.length);
    if (remainingSlots === 0) {
      setStockError(`Maximum of ${MAX_GALLERY_IMAGES} gallery images allowed per listing.`);
      return;
    }
    setStockError('');
    const accepted = picked.slice(0, remainingSlots);
    setNewOtherImageFiles((prev) => [...(Array.isArray(prev) ? prev : []), ...accepted]);
    if (picked.length > remainingSlots) {
      setStockError(`Only ${remainingSlots} more gallery image(s) added (limit is ${MAX_GALLERY_IMAGES}).`);
    }
  };

  const saveStockItem = async () => {
    if (!activeStockCategory) return;

    setStockError('');
    setStockMessage('');
    const targetSavingId = editingItemId || 'new';
    setSavingItemId(targetSavingId);
    try {
      const hasAnyImage = Boolean(
        newPrimaryImageFile ||
        existingPrimaryImageUrl ||
        existingOtherImageUrls.length > 0 ||
        (Array.isArray(newOtherImageFiles) && newOtherImageFiles.length > 0)
      );
      if (!hasAnyImage) {
        throw new Error('Please upload at least one image (Primary or Gallery Images).');
      }

      let payload;
      if (activeStockCategory === 'vehicle') {
        const resolvedVehicleMake = newVehicleMake === OTHER_OPTION ? customNewVehicleMake.trim() : newVehicleMake.trim();
        const resolvedVehicleModel = newVehicleModel === OTHER_OPTION ? customNewVehicleModel.trim() : newVehicleModel.trim();
        const cleanVin = String(newVehicleVin || '').trim().toUpperCase();

        if (!resolvedVehicleMake || !resolvedVehicleModel) {
          throw new Error('Vehicle make and model are required.');
        }
        if (cleanVin && !VIN_REGEX.test(cleanVin)) {
          throw new Error('VIN must be exactly 17 characters and cannot contain I, O, or Q.');
        }
        const vehicleName = `${newVehicleYear} ${resolvedVehicleMake} ${resolvedVehicleModel}`.trim();
        payload = {
          name: vehicleName,
          description: newVehicleDescription.trim(),
          primaryImageFile: newPrimaryImageFile,
          primaryImageUrl: existingPrimaryImageUrl,
          otherImageFiles: newOtherImageFiles,
          otherImageUrls: existingOtherImageUrls,
          category: activeStockCategory,
          unitPrice: newItemUnitPrice,
          offerPrice: newItemOfferPrice,
          color: newVehicleColor,
          mileage: newVehicleMileage,
          make: resolvedVehicleMake,
          model: resolvedVehicleModel,
          year: newVehicleYear,
          condition: newVehicleCondition,
          transmission: newVehicleTransmission,
          fuelType: newVehicleFuelType,
          vin: cleanVin,
          vinSpecs: newVehicleVinSpecs || null,
          scanReportFile: newVehicleScanPdfFile,
          scanReportFileName: newVehicleScanPdfFile ? newVehicleScanPdfFile.name : existingScanReportFileName,
          removeScanReport: removeExistingScanReport && !newVehicleScanPdfFile,
        };
      } else if (activeStockCategory === 'car-parts') {
        if (!newItemName.trim()) {
          throw new Error('Part name is required.');
        }
        const resolvedPartMake = newPartMake === OTHER_OPTION ? customNewPartMake.trim() : newPartMake.trim();
        const resolvedPartModel =
          newPartMake === OTHER_OPTION || newPartModel === OTHER_OPTION
            ? customNewPartModel.trim()
            : newPartModel.trim();
        if (!resolvedPartMake) {
          throw new Error('Compatible vehicle make is required for car parts.');
        }
        if (resolvedPartMake !== UNIVERSAL_MAKE_OPTION && !resolvedPartModel) {
          throw new Error('Compatible vehicle model is required (or choose All Models).');
        }
        const singleYearMatch = /^\d{4}$/.test(newPartCompatibleYears.trim())
          ? Number.parseInt(newPartCompatibleYears.trim(), 10)
          : 0;
        payload = {
          name: newItemName.trim(),
          description: newItemDescription.trim(),
          primaryImageFile: newPrimaryImageFile,
          primaryImageUrl: existingPrimaryImageUrl,
          otherImageFiles: newOtherImageFiles,
          otherImageUrls: existingOtherImageUrls,
          category: activeStockCategory,
          unitPrice: newItemUnitPrice,
          offerPrice: newItemOfferPrice,
          make: resolvedPartMake,
          model: resolvedPartModel,
          year: singleYearMatch,
          compatibleYears: newPartCompatibleYears.trim(),
          partNumber: newPartNumber.trim(),
          condition: newPartCondition,
          engineSpec: newPartEngineSpec.trim(),
          warranty: newPartWarranty.trim(),
        };
      } else {
        if (!newItemName.trim()) {
          throw new Error('Item name is required.');
        }
        payload = {
          name: newItemName.trim(),
          description: newItemDescription.trim(),
          primaryImageFile: newPrimaryImageFile,
          primaryImageUrl: existingPrimaryImageUrl,
          otherImageFiles: newOtherImageFiles,
          otherImageUrls: existingOtherImageUrls,
          category: activeStockCategory,
          unitPrice: newItemUnitPrice,
          offerPrice: newItemOfferPrice,
        };
      }

      if (editingItemId) {
        const updated = await updateStockItem(editingItemId, payload);
        setStockItems((prev) =>
          prev
            .map((entry) => (entry._id === updated._id ? updated : entry))
            .sort((a, b) => a.name.localeCompare(b.name))
        );
        setStockMessage(`${updated.name} updated.`);
      } else {
        const created = await createStockItem({
          ...payload,
          soldOut: false,
        });
        setStockItems((prev) => [...prev, created].sort((a, b) => a.name.localeCompare(b.name)));
        setStockMessage(`${created.name} added.`);
      }

      resetStockForm();
      setShowVehicleForm(false);
      setShowCarPartForm(false);
      setShowAccessoriesForm(false);
    } catch (saveError) {
      const fallbackMessage = editingItemId ? 'Could not update item.' : 'Could not add item.';
      const rawMessage = saveError instanceof Error ? saveError.message : fallbackMessage;
      if (!handleAuthFailure(saveError)) setStockError(rawMessage || fallbackMessage);
    } finally {
      setSavingItemId('');
    }
  };

  const toggleSoldStatus = async (item) => {
    setStockError('');
    setStockMessage('');
    setSavingItemId(item._id);
    try {
      const updated = await setStockItemSoldStatus(item._id, !item.soldOut);
      setStockItems((prev) => prev.map((entry) => (entry._id === updated._id ? updated : entry)));
      setStockMessage(`${updated.name} marked as ${updated.soldOut ? 'Sold' : 'Available'}.`);
    } catch (toggleError) {
      if (!handleAuthFailure(toggleError)) setStockError(toggleError instanceof Error ? toggleError.message : 'Could not update sold status.');
    } finally {
      setSavingItemId('');
    }
  };

  const removeItem = async (itemId, itemName) => {
    setStockError('');
    setStockMessage('');
    setSavingItemId(itemId);
    try {
      await deleteStockItem(itemId);
      setStockItems((prev) => prev.filter((entry) => entry._id !== itemId));
      setStockMessage(`${itemName} deleted.`);
    } catch (deleteError) {
      if (!handleAuthFailure(deleteError)) setStockError(deleteError instanceof Error ? deleteError.message : 'Could not delete item.');
    } finally {
      setSavingItemId('');
    }
  };

  const addCarTip = async () => {
    if (!newTipTitle.trim() || !newTipBody.trim()) {
      setTipsError('Tip title and content are required.');
      return;
    }

    setTipsError('');
    setTipsMessage('');
    setSavingTipId('new');
    try {
      const created = await createCarTip({
        title: newTipTitle.trim(),
        body: newTipBody.trim(),
        category: newTipCategory.trim() || 'General',
        imageFile: newTipImageFile,
      });
      setCarTips((prev) => [...prev, created].sort((a, b) => String(a.title || '').localeCompare(String(b.title || ''))));
      setNewTipTitle('');
      setNewTipBody('');
      setNewTipCategory('General');
      setNewTipImageFile(null);
      setShowTipForm(false);
      setTipsMessage('Car tip added.');
    } catch (saveError) {
      if (!handleAuthFailure(saveError)) setTipsError(saveError instanceof Error ? saveError.message : 'Could not add car tip.');
    } finally {
      setSavingTipId('');
    }
  };

  const saveEditingTip = async () => {
    if (!editingTipId) return;
    if (!newTipTitle.trim() || !newTipBody.trim()) {
      setTipsError('Tip title and content are required.');
      return;
    }
    const existingTip = carTips.find((tip) => tip._id === editingTipId);
    if (!existingTip) return;
    setTipsError('');
    setTipsMessage('');
    setSavingTipId(editingTipId);
    try {
      const updated = await updateCarTip(editingTipId, {
        ...existingTip,
        title: newTipTitle.trim(),
        body: newTipBody.trim(),
        category: newTipCategory.trim() || 'General',
        imageFile: newTipImageFile,
      });
      setCarTips((prev) => prev.map((entry) => (entry._id === updated._id ? updated : entry)));
      setTipsMessage('Car tip updated.');
      setEditingTipId('');
      setNewTipTitle('');
      setNewTipBody('');
      setNewTipCategory('General');
      setNewTipImageFile(null);
      setShowTipForm(false);
    } catch (saveError) {
      if (!handleAuthFailure(saveError)) setTipsError(saveError instanceof Error ? saveError.message : 'Could not update car tip.');
    } finally {
      setSavingTipId('');
    }
  };

  const removeCarTip = async (tipId) => {
    setTipsError('');
    setTipsMessage('');
    setSavingTipId(tipId);
    try {
      await deleteCarTip(tipId);
      setCarTips((prev) => prev.filter((entry) => entry._id !== tipId));
      setTipsMessage('Car tip deleted.');
    } catch (deleteError) {
      if (!handleAuthFailure(deleteError)) setTipsError(deleteError instanceof Error ? deleteError.message : 'Could not delete car tip.');
    } finally {
      setSavingTipId('');
    }
  };

  const openDeleteModal = (type, id, label) => {
    setDeleteModal({
      open: true,
      type,
      id,
      label,
      processing: false,
    });
  };

  const closeDeleteModal = () => {
    if (deleteModal.processing) return;
    setDeleteModal({
      open: false,
      type: '',
      id: '',
      label: '',
      processing: false,
    });
  };

  const confirmDelete = async () => {
    if (!deleteModal.id || !deleteModal.type || deleteModal.processing) return;

    setDeleteModal((prev) => ({ ...prev, processing: true }));
    try {
      if (deleteModal.type === 'stock') {
        await removeItem(deleteModal.id, deleteModal.label);
      } else if (deleteModal.type === 'tip') {
        await removeCarTip(deleteModal.id);
      }
      setDeleteModal({
        open: false,
        type: '',
        id: '',
        label: '',
        processing: false,
      });
    } catch {
      setDeleteModal((prev) => ({ ...prev, processing: false }));
    }
  };

  const handleAdminLogin = async (event) => {
    event.preventDefault();
    setLoginError('');
    try {
      const ok = await adminLogin(loginEmail, loginPassword);
      if (!ok) {
        setLoginError('Invalid admin email or password.');
        return;
      }
      setIsAuthenticated(true);
      setLoginPassword('');
    } catch (loginError) {
      setLoginError(loginError instanceof Error ? loginError.message : 'Could not log in.');
    }
  };

  const handleAdminLogout = () => {
    clearAdminSession();
    setIsAuthenticated(false);
    setLoginEmail('');
    setLoginPassword('');
    setLoginError('');
  };

  const handleAuthFailure = (error) => {
    if (hasAuthError(error) && isAuthenticated) {
      clearAdminSession();
      setIsAuthenticated(false);
      setLoginError('Session expired. Please log in again.');
      return true;
    }
    return false;
  };

  const handlePanelChange = (panel) => {
    setActivePanel(panel);
    if (panel !== 'vehicle') setShowVehicleForm(false);
    if (panel !== 'car-parts') setShowCarPartForm(false);
    if (panel !== 'accessories') setShowAccessoriesForm(false);
    if (panel !== 'car-tips') setShowTipForm(false);
    if (window.matchMedia('(max-width: 960px)').matches) {
      setSidebarOpen(false);
    }
  };

  if (!isAuthenticated) {
    return (
      <main className='relative flex min-h-screen items-center justify-center bg-cover bg-center bg-fixed px-4' style={{ backgroundImage: "url('/new_design/background3.png')" }}>
        <section className='mb-6 w-full max-w-[420px] rounded-glass border border-glass-border bg-glass-surface p-6 shadow-glass backdrop-blur-2xl [&_h2]:mb-4 [&_h2]:text-xl [&_h2]:font-semibold [&_h2]:text-text-primary'>
          <h2>Admin Login</h2>
          <p>Use your admin email and password to access the dashboard.</p>
          <form className='flex flex-col gap-4' onSubmit={handleAdminLogin}>
            <div className='flex flex-col gap-1.5 [&_label]:text-sm [&_label]:font-semibold [&_label]:text-text-secondary [&_input]:rounded-xl [&_input]:border [&_input]:border-glass-border [&_input]:bg-glass-surface [&_input]:px-4 [&_input]:py-3 [&_input]:text-[0.9375rem] [&_input]:text-text-primary [&_input]:outline-none [&_input:focus]:border-primary [&_select]:rounded-xl [&_select]:border [&_select]:border-glass-border [&_select]:bg-glass-surface [&_select]:px-4 [&_select]:py-3 [&_select]:outline-none [&_textarea]:rounded-xl [&_textarea]:border [&_textarea]:border-glass-border [&_textarea]:bg-glass-surface [&_textarea]:px-4 [&_textarea]:py-3 [&_textarea]:outline-none'>
              <label htmlFor='admin-email'>Email</label>
              <input
                id='admin-email'
                type='email'
                value={loginEmail}
                onChange={(event) => setLoginEmail(event.target.value)}
                placeholder='Enter admin email'
                required
              />
            </div>
            <div className='flex flex-col gap-1.5 [&_label]:text-sm [&_label]:font-semibold [&_label]:text-text-secondary [&_input]:rounded-xl [&_input]:border [&_input]:border-glass-border [&_input]:bg-glass-surface [&_input]:px-4 [&_input]:py-3 [&_input]:text-[0.9375rem] [&_input]:text-text-primary [&_input]:outline-none [&_input:focus]:border-primary [&_select]:rounded-xl [&_select]:border [&_select]:border-glass-border [&_select]:bg-glass-surface [&_select]:px-4 [&_select]:py-3 [&_select]:outline-none [&_textarea]:rounded-xl [&_textarea]:border [&_textarea]:border-glass-border [&_textarea]:bg-glass-surface [&_textarea]:px-4 [&_textarea]:py-3 [&_textarea]:outline-none'>
              <label htmlFor='admin-password'>Password</label>
              <input
                id='admin-password'
                type='password'
                value={loginPassword}
                onChange={(event) => setLoginPassword(event.target.value)}
                placeholder='Enter admin password'
                required
              />
            </div>
            {loginError && <p className='mt-2 text-sm text-error'>{loginError}</p>}
            <button className='inline-flex cursor-pointer items-center justify-center gap-2 rounded-xl border-0 bg-primary px-5 py-2.5 text-sm font-semibold text-white shadow-float transition hover:-translate-y-px hover:bg-slate-1000 disabled:cursor-not-allowed disabled:opacity-60 disabled:hover:translate-y-0' type='submit'>Login</button>
          </form>
        </section>
      </main>
    );
  }

  return (
    <div className='flex min-h-screen bg-glass-bg'>
      <aside className={`fixed z-50 h-screen w-[260px] translate-x-0 overflow-y-auto border-r border-glass-border bg-glass-surface px-4 py-6 backdrop-blur-2xl transition-transform duration-300 max-[960px]:-translate-x-full ${sidebarOpen ? 'max-[960px]:translate-x-0' : ''}`}>
        <div className='mb-8 flex items-center justify-between px-3'>
          <div className='font-heading text-xl font-bold text-text-primary'>Biltronix Admin</div>
          <button
            className='flex h-9 w-9 cursor-pointer items-center justify-center rounded-lg border border-glass-border bg-glass-surface text-text-secondary transition hover:bg-slate-100 hover:text-text-primary min-[961px]:hidden'
            type='button'
            onClick={() => setSidebarOpen(false)}
            aria-label='Close navigation'
          >
            <i className='fas fa-xmark' />
          </button>
        </div>
        <button
          className={`mb-1 flex w-full cursor-pointer items-center gap-3 rounded-xl border-0 px-4 py-3 text-left text-[0.9375rem] font-medium transition [&_i]:w-5 [&_i]:text-center ${activePanel === 'overview' ? 'bg-slate-100 text-primary' : 'bg-transparent text-text-secondary hover:bg-slate-100 hover:text-text-primary'}`}
          onClick={() => handlePanelChange('overview')}
        >
          <i className='fas fa-gauge-high' /> Overview
        </button>
        <button
          className={`mb-1 flex w-full cursor-pointer items-center gap-3 rounded-xl border-0 px-4 py-3 text-left text-[0.9375rem] font-medium transition [&_i]:w-5 [&_i]:text-center ${activePanel === 'vehicle' ? 'bg-slate-100 text-primary' : 'bg-transparent text-text-secondary hover:bg-slate-100 hover:text-text-primary'}`}
          onClick={() => handlePanelChange('vehicle')}
        >
          <i className='fas fa-car-side' /> Vehicle
        </button>
        <button
          className={`mb-1 flex w-full cursor-pointer items-center gap-3 rounded-xl border-0 px-4 py-3 text-left text-[0.9375rem] font-medium transition [&_i]:w-5 [&_i]:text-center ${activePanel === 'car-parts' ? 'bg-slate-100 text-primary' : 'bg-transparent text-text-secondary hover:bg-slate-100 hover:text-text-primary'}`}
          onClick={() => handlePanelChange('car-parts')}
        >
          <i className='fas fa-cogs' /> Car Parts
        </button>
        <button
          className={`mb-1 flex w-full cursor-pointer items-center gap-3 rounded-xl border-0 px-4 py-3 text-left text-[0.9375rem] font-medium transition [&_i]:w-5 [&_i]:text-center ${activePanel === 'accessories' ? 'bg-slate-100 text-primary' : 'bg-transparent text-text-secondary hover:bg-slate-100 hover:text-text-primary'}`}
          onClick={() => handlePanelChange('accessories')}
        >
          <i className='fas fa-toolbox' /> Accessories
        </button>
        <button
          className={`mb-1 flex w-full cursor-pointer items-center gap-3 rounded-xl border-0 px-4 py-3 text-left text-[0.9375rem] font-medium transition [&_i]:w-5 [&_i]:text-center ${activePanel === 'car-tips' ? 'bg-slate-100 text-primary' : 'bg-transparent text-text-secondary hover:bg-slate-100 hover:text-text-primary'}`}
          onClick={() => handlePanelChange('car-tips')}
        >
          <i className='fas fa-lightbulb' /> Car Tips
        </button>
        <div className='mt-auto border-t border-slate-200 pt-6'>
          <Link className='mb-2 block rounded-xl px-4 py-2.5 text-sm font-medium text-text-secondary no-underline transition hover:bg-slate-100 hover:text-text-primary' to='/' onClick={() => setSidebarOpen(false)}>
            View Home
          </Link>
          <Link className='mb-2 block rounded-xl px-4 py-2.5 text-sm font-medium text-text-secondary no-underline transition hover:bg-slate-100 hover:text-text-primary' to='/sales' onClick={() => setSidebarOpen(false)}>
            View Store
          </Link>
        </div>
      </aside>
      {sidebarOpen && <button className='fixed inset-0 z-40 bg-slate-950/30 min-[961px]:hidden' onClick={() => setSidebarOpen(false)} aria-label='Close navigation' />}

      <main className='min-h-screen bg-glass-bg p-8 max-[960px]:p-5 min-[961px]:pl-[276px]'>
        <header className='mb-8 [&_h1]:m-0 [&_h1]:flex-1 [&_h1]:text-[1.75rem] [&_h1]:font-bold [&_h1]:text-text-primary [&_p]:m-0 [&_p]:text-[0.9375rem] [&_p]:text-text-secondary'>
          <div className='mb-2 flex items-center gap-4'>
            <button
              className='flex h-10 w-10 cursor-pointer items-center justify-center rounded-xl border border-glass-border bg-glass-surface text-text-secondary transition hover:bg-slate-100 hover:text-text-primary'
              type='button'
              onClick={() => setSidebarOpen((prev) => !prev)}
              aria-label={sidebarOpen ? 'Close navigation' : 'Open navigation'}
            >
              <i className='fas fa-bars' />
            </button>
            <h1>Operations Dashboard</h1>
            <button className='inline-flex cursor-pointer items-center justify-center gap-2 rounded-xl border-0 bg-primary px-5 py-2.5 text-sm font-semibold text-white shadow-float transition hover:-translate-y-px hover:bg-slate-1000 disabled:cursor-not-allowed disabled:opacity-60 disabled:hover:translate-y-0' type='button' onClick={handleAdminLogout}>
              Logout
            </button>
          </div>
          <p>Track bookings, orders, and item listings from one place.</p>
          {error && <p className='mt-2 text-sm text-error'>{error}</p>}
        </header>

        {activePanel === 'overview' && (
          <>
            {/* Inventory metric cards */}
            <section className='mb-6 grid grid-cols-[repeat(auto-fit,minmax(240px,1fr))] gap-5 max-[640px]:grid-cols-1'>
              {metrics.map((metric) => (
                <article key={metric.label} className='mb-6 flex items-center gap-4 rounded-glass border border-glass-border bg-glass-surface p-6 shadow-glass backdrop-blur-glass'>
                  <div className='flex h-12 w-12 items-center justify-center rounded-xl bg-slate-100 text-xl text-primary'>
                    <i className={`fas ${metric.icon}`} />
                  </div>
                  <div>
                    <div className='text-[1.75rem] font-bold text-text-primary'>{metric.value}</div>
                    <div className='text-sm font-medium text-text-muted'>{metric.label}</div>
                  </div>
                </article>
              ))}
            </section>

            {/* KPI + revenue row */}
            <div className='mb-6 grid gap-6 xl:grid-cols-3'>
              {/* Bookings / Orders / Revenue KPIs */}
              <section className='rounded-glass border border-glass-border bg-glass-surface p-6 shadow-glass backdrop-blur-glass [&_h2]:mb-5 [&_h2]:text-xl [&_h2]:font-semibold [&_h2]:text-text-primary'>
                <h2>Activity Snapshot</h2>
                <div className='flex flex-col gap-4'>
                  {overviewKpis.kpis.map((kpi) => (
                    <div key={kpi.label} className='flex items-center gap-4 rounded-xl border border-glass-border bg-glass-bg/40 p-4'>
                      <div className='flex h-11 w-11 shrink-0 items-center justify-center rounded-xl bg-slate-100 text-lg text-primary'>
                        <i className={`fas ${kpi.icon}`} />
                      </div>
                      <div className='min-w-0'>
                        <div className='truncate text-lg font-bold text-text-primary'>{kpi.value}</div>
                        <div className='text-xs font-medium uppercase tracking-wide text-text-muted'>{kpi.label}</div>
                        <div className='text-xs text-text-muted'>{kpi.sub}</div>
                      </div>
                    </div>
                  ))}
                </div>
              </section>

              {/* Revenue by channel */}
              <section className='rounded-glass border border-glass-border bg-glass-surface p-6 shadow-glass backdrop-blur-glass [&_h2]:mb-5 [&_h2]:text-xl [&_h2]:font-semibold [&_h2]:text-text-primary'>
                <h2>Revenue by Channel</h2>
                {revenueByChannel.length === 0 ? (
                  <p className='py-10 text-center text-sm text-text-muted'>No orders yet — revenue will appear here.</p>
                ) : (
                  <div className='flex flex-col gap-5'>
                    {revenueByChannel.map((entry) => (
                      <div key={entry.channel}>
                        <div className='mb-1.5 flex items-center justify-between text-sm'>
                          <span className='font-semibold text-text-primary'>{entry.channel}</span>
                          <span className='font-medium text-text-muted'>{naira.format(entry.value)}</span>
                        </div>
                        <div className='h-2.5 w-full overflow-hidden rounded-full bg-slate-100'>
                          <div className='h-full rounded-full bg-primary transition-all duration-700' style={{ width: `${entry.percentage}%` }} />
                        </div>
                        <div className='mt-1 text-xs text-text-muted'>{entry.percentage}% of total revenue</div>
                      </div>
                    ))}
                  </div>
                )}
              </section>

              {/* Quick actions */}
              <section className='rounded-glass border border-glass-border bg-glass-surface p-6 shadow-glass backdrop-blur-glass [&_h2]:mb-5 [&_h2]:text-xl [&_h2]:font-semibold [&_h2]:text-text-primary'>
                <h2>Quick Actions</h2>
                <div className='flex flex-col gap-3'>
                  <button
                    className='flex cursor-pointer items-center justify-between gap-2 rounded-xl border border-glass-border bg-glass-bg/40 px-4 py-3.5 text-left text-sm font-semibold text-text-primary transition hover:border-primary/40 hover:bg-slate-100'
                    type='button'
                    onClick={() => { setActivePanel('vehicle'); openAddStockForm('vehicle'); }}
                  >
                    Add a Vehicle
                    <i className='fas fa-arrow-right text-xs text-primary' />
                  </button>
                  <button
                    className='flex cursor-pointer items-center justify-between gap-2 rounded-xl border border-glass-border bg-glass-bg/40 px-4 py-3.5 text-left text-sm font-semibold text-text-primary transition hover:border-primary/40 hover:bg-slate-100'
                    type='button'
                    onClick={() => setActivePanel('car-parts')}
                  >
                    Manage Car Parts
                    <i className='fas fa-arrow-right text-xs text-primary' />
                  </button>
                  <button
                    className='flex cursor-pointer items-center justify-between gap-2 rounded-xl border border-glass-border bg-glass-bg/40 px-4 py-3.5 text-left text-sm font-semibold text-text-primary transition hover:border-primary/40 hover:bg-slate-100'
                    type='button'
                    onClick={() => setActivePanel('car-tips')}
                  >
                    Publish a Car Tip
                    <i className='fas fa-arrow-right text-xs text-primary' />
                  </button>
                  <a
                    href='https://wa.me/2347060882711'
                    target='_blank'
                    rel='noreferrer'
                    className='flex items-center justify-between gap-2 rounded-xl border border-glass-border bg-glass-bg/40 px-4 py-3.5 text-left text-sm font-semibold text-text-primary no-underline transition hover:border-primary/40 hover:bg-slate-100'
                  >
                    Contact via WhatsApp
                    <i className='fab fa-whatsapp text-base text-primary' />
                  </a>
                </div>
              </section>
            </div>

            {/* Recent bookings + orders */}
            <div className='grid gap-6 xl:grid-cols-2'>
              <section className='rounded-glass border border-glass-border bg-glass-surface p-6 shadow-glass backdrop-blur-glass [&_h2]:mb-4 [&_h2]:text-xl [&_h2]:font-semibold [&_h2]:text-text-primary'>
                <div className='mb-4 flex items-center justify-between'>
                  <h2>Recent Bookings</h2>
                  <button className='cursor-pointer border-0 bg-transparent p-0 text-sm font-semibold text-primary hover:underline' type='button' onClick={() => setActivePanel('bookings')}>
                    View all
                  </button>
                </div>
                <div className='overflow-x-auto'>
                  <table className='w-full border-separate border-spacing-0 [&_th]:border-b [&_th]:border-slate-200 [&_th]:px-3 [&_th]:py-2.5 [&_th]:text-left [&_th]:text-xs [&_th]:font-semibold [&_th]:uppercase [&_th]:tracking-wide [&_th]:text-text-muted [&_td]:border-b [&_td]:border-slate-100 [&_td]:px-3 [&_td]:py-3 [&_td]:text-sm [&_td]:text-text-primary [&_tbody_tr:hover_td]:bg-slate-50'>
                    <thead>
                      <tr>
                        <th>Customer</th>
                        <th>Service</th>
                        <th>Status</th>
                      </tr>
                    </thead>
                    <tbody>
                      {bookings.slice(0, 5).map((booking) => (
                        <tr key={booking.id}>
                          <td className='font-medium'>{booking.customer}</td>
                          <td>{booking.service}</td>
                          <td>
                            <span className='inline-flex items-center rounded-full bg-slate-100 px-3 py-1 text-xs font-semibold text-primary'>{booking.status}</span>
                          </td>
                        </tr>
                      ))}
                      {bookings.length === 0 && (
                        <tr>
                          <td colSpan={3} className='py-10 text-center text-text-muted'>No bookings yet.</td>
                        </tr>
                      )}
                    </tbody>
                  </table>
                </div>
              </section>

              <section className='rounded-glass border border-glass-border bg-glass-surface p-6 shadow-glass backdrop-blur-glass [&_h2]:mb-4 [&_h2]:text-xl [&_h2]:font-semibold [&_h2]:text-text-primary'>
                <div className='mb-4 flex items-center justify-between'>
                  <h2>Recent Orders</h2>
                  <button className='cursor-pointer border-0 bg-transparent p-0 text-sm font-semibold text-primary hover:underline' type='button' onClick={() => setActivePanel('orders')}>
                    View all
                  </button>
                </div>
                <div className='overflow-x-auto'>
                  <table className='w-full border-separate border-spacing-0 [&_th]:border-b [&_th]:border-slate-200 [&_th]:px-3 [&_th]:py-2.5 [&_th]:text-left [&_th]:text-xs [&_th]:font-semibold [&_th]:uppercase [&_th]:tracking-wide [&_th]:text-text-muted [&_td]:border-b [&_td]:border-slate-100 [&_td]:px-3 [&_td]:py-3 [&_td]:text-sm [&_td]:text-text-primary [&_tbody_tr:hover_td]:bg-slate-50'>
                    <thead>
                      <tr>
                        <th>Item</th>
                        <th>Customer</th>
                        <th>Amount</th>
                      </tr>
                    </thead>
                    <tbody>
                      {orders.slice(0, 5).map((order) => (
                        <tr key={order.id}>
                          <td className='font-medium'>{order.item}</td>
                          <td>{order.customer}</td>
                          <td>{order.amountLabel}</td>
                        </tr>
                      ))}
                      {orders.length === 0 && (
                        <tr>
                          <td colSpan={3} className='py-10 text-center text-text-muted'>No orders yet.</td>
                        </tr>
                      )}
                    </tbody>
                  </table>
                </div>
              </section>
            </div>
          </>
        )}

        {activePanel === 'bookings' && (
          <section className='mb-6 rounded-glass border border-glass-border bg-glass-surface p-6 shadow-glass backdrop-blur-glass [&_h2]:mb-4 [&_h2]:text-xl [&_h2]:font-semibold [&_h2]:text-text-primary'>
            <h2>Recent Bookings</h2>
            <div className='mb-5 flex gap-3 max-[640px]:flex-col [&_input]:flex-1 [&_input]:rounded-xl [&_input]:border [&_input]:border-glass-border [&_input]:bg-glass-surface [&_input]:px-3.5 [&_input]:py-2.5 [&_input]:text-sm [&_input]:outline-none [&_select]:rounded-xl [&_select]:border [&_select]:border-glass-border [&_select]:bg-glass-surface [&_select]:px-3.5 [&_select]:py-2.5 [&_select]:text-sm [&_select]:outline-none'>
              <input
                type='search'
                value={bookingQuery}
                onChange={(event) => setBookingQuery(event.target.value)}
                placeholder='Search by ID, customer, or service'
              />
              <select value={bookingStatus} onChange={(event) => setBookingStatus(event.target.value)}>
                <option value='all'>All Statuses</option>
                {bookingStatuses.map((status) => (
                  <option key={status} value={toSlug(status)}>
                    {status}
                  </option>
                ))}
              </select>
            </div>
            <table className='w-full border-separate border-spacing-0 [&_th]:border-b [&_th]:border-slate-200 [&_th]:px-4 [&_th]:py-3 [&_th]:text-left [&_th]:text-xs [&_th]:font-semibold [&_th]:uppercase [&_th]:tracking-wide [&_th]:text-text-muted [&_td]:border-b [&_td]:border-slate-100 [&_td]:px-4 [&_td]:py-3.5 [&_td]:text-sm [&_td]:text-text-primary [&_tbody_tr:hover_td]:bg-slate-50'>
              <thead>
                <tr>
                  <th>ID</th>
                  <th>Customer</th>
                  <th>Service</th>
                  <th>Date</th>
                  <th>Status</th>
                </tr>
              </thead>
              <tbody>
                {filteredBookings.map((booking) => (
                  <tr key={booking.id}>
                    <td>{booking.id}</td>
                    <td>{booking.customer}</td>
                    <td>{booking.service}</td>
                    <td>{formatDate(booking.date)}</td>
                    <td>
                      <span className='inline-flex items-center rounded-full bg-slate-100 px-3 py-1 text-xs font-semibold text-primary'>{booking.status}</span>
                    </td>
                  </tr>
                ))}
                {filteredBookings.length === 0 && (
                  <tr>
                    <td colSpan={5} className='py-12 text-center text-text-muted'>
                      No bookings found for the selected filters.
                    </td>
                  </tr>
                )}
              </tbody>
            </table>
          </section>
        )}

        {activePanel === 'orders' && (
          <section className='mb-6 rounded-glass border border-glass-border bg-glass-surface p-6 shadow-glass backdrop-blur-glass [&_h2]:mb-4 [&_h2]:text-xl [&_h2]:font-semibold [&_h2]:text-text-primary'>
            <h2>Latest Orders</h2>
            <div className='mb-5 flex gap-3 max-[640px]:flex-col [&_input]:flex-1 [&_input]:rounded-xl [&_input]:border [&_input]:border-glass-border [&_input]:bg-glass-surface [&_input]:px-3.5 [&_input]:py-2.5 [&_input]:text-sm [&_input]:outline-none [&_select]:rounded-xl [&_select]:border [&_select]:border-glass-border [&_select]:bg-glass-surface [&_select]:px-3.5 [&_select]:py-2.5 [&_select]:text-sm [&_select]:outline-none'>
              <input
                type='search'
                value={orderQuery}
                onChange={(event) => setOrderQuery(event.target.value)}
                placeholder='Search by order, customer, or item'
              />
              <select value={orderChannel} onChange={(event) => setOrderChannel(event.target.value)}>
                <option value='all'>All Channels</option>
                {orderChannels.map((channel) => (
                  <option key={channel} value={channel.toLowerCase()}>
                    {channel}
                  </option>
                ))}
              </select>
            </div>
            <table className='w-full border-separate border-spacing-0 [&_th]:border-b [&_th]:border-slate-200 [&_th]:px-4 [&_th]:py-3 [&_th]:text-left [&_th]:text-xs [&_th]:font-semibold [&_th]:uppercase [&_th]:tracking-wide [&_th]:text-text-muted [&_td]:border-b [&_td]:border-slate-100 [&_td]:px-4 [&_td]:py-3.5 [&_td]:text-sm [&_td]:text-text-primary [&_tbody_tr:hover_td]:bg-slate-50'>
              <thead>
                <tr>
                  <th>ID</th>
                  <th>Item</th>
                  <th>Customer</th>
                  <th>Amount</th>
                  <th>Channel</th>
                </tr>
              </thead>
              <tbody>
                {filteredOrders.map((order) => (
                  <tr key={order.id}>
                    <td>{order.id}</td>
                    <td>{order.item}</td>
                    <td>{order.customer}</td>
                    <td>{order.amountLabel}</td>
                    <td>{order.channel}</td>
                  </tr>
                ))}
                {filteredOrders.length === 0 && (
                  <tr>
                    <td colSpan={5} className='py-12 text-center text-text-muted'>
                      No orders found for the selected filters.
                    </td>
                  </tr>
                )}
              </tbody>
            </table>
          </section>
        )}

        {(activePanel === 'vehicle' || activePanel === 'car-parts' || activePanel === 'accessories') && (
          <>
            {/* Inventory category tabs (one row on desktop) */}
            <div className='mb-6 flex flex-row gap-2 overflow-x-auto max-[640px]:flex-nowrap'>
              {STOCK_CATEGORIES.map((category) => (
                <button
                  key={category.panel}
                  type='button'
                  onClick={() => handlePanelChange(category.panel)}
                  className={`inline-flex shrink-0 cursor-pointer items-center gap-2 rounded-xl border px-4 py-2.5 text-sm font-semibold transition ${
                    activePanel === category.panel
                      ? 'border-primary bg-primary text-white shadow-float'
                      : 'border-glass-border bg-glass-surface text-text-secondary hover:border-primary/40 hover:bg-slate-100 hover:text-text-primary'
                  }`}
                >
                  <i className={`fas ${{ vehicle: 'fa-car-side', 'car-parts': 'fa-cogs', accessories: 'fa-toolbox' }[category.panel]}`} />
                  <span className='hidden min-[961px]:inline'>{category.label}</span>
                  <span className='min-[961px]:hidden'>{category.label.split(' ')[0]}</span>
                </button>
              ))}
            </div>

            <div className='mb-6'>
              <h2 className='m-0 text-xl font-semibold text-text-primary'>{activeStockMeta?.label} Manager</h2>
              <p className='mb-0 mt-1 text-[0.9375rem] text-text-secondary'>
                {activePanel === 'vehicle'
                  ? 'Add and manage vehicles in your inventory.'
                  : activePanel === 'car-parts'
                  ? 'Add and manage car parts in your inventory.'
                  : 'Add and manage accessories in your inventory.'}
              </p>
            </div>

            {activePanel === 'vehicle' ? (
              <>
                <div className='mb-5 flex gap-3 max-[640px]:flex-col'>
                  <button
                    className='inline-flex cursor-pointer items-center justify-center gap-2 rounded-xl border-0 bg-primary px-5 py-2.5 text-sm font-semibold text-white shadow-float transition hover:-translate-y-px hover:bg-slate-1000 disabled:cursor-not-allowed disabled:opacity-60 disabled:hover:translate-y-0'
                    type='button'
                    onClick={() => openAddStockForm('vehicle')}
                    disabled={isItemSaving}
                  >
                    Add Vehicle
                  </button>
                  <button className='inline-flex cursor-pointer items-center justify-center gap-2 rounded-xl border-0 bg-primary px-5 py-2.5 text-sm font-semibold text-white shadow-float transition hover:-translate-y-px hover:bg-slate-1000 disabled:cursor-not-allowed disabled:opacity-60 disabled:hover:translate-y-0' type='button' onClick={loadStockItems} disabled={stockLoading}>
                    {stockLoading ? 'Refreshing...' : 'Refresh List'}
                  </button>
                </div>
                <section className='mb-6 grid grid-cols-2 gap-3 lg:grid-cols-4'>
                  <article className='flex items-center gap-3 rounded-lg border border-glass-border bg-glass-surface p-3.5 shadow-sm backdrop-blur-glass'>
                    <div className='flex h-9 w-9 items-center justify-center rounded-lg bg-slate-100 text-sm text-primary'>
                      <i className='fas fa-car-side' />
                    </div>
                    <div>
                      <div className='text-lg font-bold text-text-primary'>{vehicleStats.totalVehicles}</div>
                      <div className='text-xs font-medium text-text-muted'>Number of Vehicles</div>
                    </div>
                  </article>
                  <article className='flex items-center gap-3 rounded-lg border border-glass-border bg-glass-surface p-3.5 shadow-sm backdrop-blur-glass'>
                    <div className='flex h-9 w-9 items-center justify-center rounded-lg bg-slate-100 text-sm text-primary'>
                      <i className='fas fa-certificate' />
                    </div>
                    <div>
                      <div className='text-lg font-bold text-text-primary'>{vehicleStats.newCount}</div>
                      <div className='text-xs font-medium text-text-muted'>New</div>
                    </div>
                  </article>
                  <article className='flex items-center gap-3 rounded-lg border border-glass-border bg-glass-surface p-3.5 shadow-sm backdrop-blur-glass'>
                    <div className='flex h-9 w-9 items-center justify-center rounded-lg bg-slate-100 text-sm text-primary'>
                      <i className='fas fa-globe-africa' />
                    </div>
                    <div>
                      <div className='text-lg font-bold text-text-primary'>{vehicleStats.foreignUsedCount}</div>
                      <div className='text-xs font-medium text-text-muted'>Foreign Used</div>
                    </div>
                  </article>
                  <article className='flex items-center gap-3 rounded-lg border border-glass-border bg-glass-surface p-3.5 shadow-sm backdrop-blur-glass'>
                    <div className='flex h-9 w-9 items-center justify-center rounded-lg bg-slate-100 text-sm text-primary'>
                      <i className='fas fa-flag' />
                    </div>
                    <div>
                      <div className='text-lg font-bold text-text-primary'>{vehicleStats.nigerianUsedCount}</div>
                      <div className='text-xs font-medium text-text-muted'>Nigerian Used</div>
                    </div>
                  </article>
                </section>
              </>
            ) : (
              <div className='mb-5 flex gap-3 max-[640px]:flex-col'>
                <button
                  className='inline-flex cursor-pointer items-center justify-center gap-2 rounded-xl border-0 bg-primary px-5 py-2.5 text-sm font-semibold text-white shadow-float transition hover:-translate-y-px hover:bg-slate-1000 disabled:cursor-not-allowed disabled:opacity-60 disabled:hover:translate-y-0'
                  type='button'
                  onClick={() => openAddStockForm(activePanel)}
                  disabled={isItemSaving}
                >
                  {activeStockMeta?.addLabel || 'Add Item'}
                </button>
                <button className='inline-flex cursor-pointer items-center justify-center gap-2 rounded-xl border-0 bg-primary px-5 py-2.5 text-sm font-semibold text-white shadow-float transition hover:-translate-y-px hover:bg-slate-1000 disabled:cursor-not-allowed disabled:opacity-60 disabled:hover:translate-y-0' type='button' onClick={loadStockItems} disabled={stockLoading}>
                  {stockLoading ? 'Refreshing...' : 'Refresh List'}
                </button>
              </div>
            )}

            {stockMessage && <p className='mt-2 text-sm text-success'>{stockMessage}</p>}
            {stockError && <p className='mt-2 text-sm text-error'>{stockError}</p>}

            <div className='overflow-x-auto'>
              <table className='w-full border-separate border-spacing-0 [&_th]:border-b [&_th]:border-slate-200 [&_th]:px-4 [&_th]:py-3 [&_th]:text-left [&_th]:text-xs [&_th]:font-semibold [&_th]:uppercase [&_th]:tracking-wide [&_th]:text-text-muted [&_td]:border-b [&_td]:border-slate-100 [&_td]:px-4 [&_td]:py-3.5 [&_td]:text-sm [&_td]:text-text-primary [&_tbody_tr:hover_td]:bg-slate-50'>
                <thead>
                  {activePanel === 'vehicle' ? (
                    <tr>
                      <th>Vehicle</th>
                      <th>Details</th>
                      <th>Condition</th>
                      <th>Transmission</th>
                      <th>Fuel</th>
                      <th>Status</th>
                      <th>Price</th>
                      <th>Action</th>
                    </tr>
                  ) : activePanel === 'car-parts' ? (
                    <tr>
                      <th>Part</th>
                      <th>Vehicle Fitment &amp; Specs</th>
                      <th>Status</th>
                      <th>Unit Price</th>
                      <th>Action</th>
                    </tr>
                  ) : (
                    <tr>
                      <th>Item</th>
                      <th>Description</th>
                      <th>Status</th>
                      <th>Unit Price</th>
                      <th>Action</th>
                    </tr>
                  )}
                </thead>
                <tbody>
                  {stockItemsByCategory.map((item) => {
                    const photoList = [item.primaryImageUrl, ...(Array.isArray(item.otherImageUrls) ? item.otherImageUrls : [])].filter(Boolean);
                    const coverThumb = photoList[0] || '';
                    return activePanel === 'vehicle' ? (
                      <tr key={item._id}>
                        <td>
                          <div className='flex items-center gap-3'>
                            <div className='relative h-12 w-16 shrink-0 overflow-hidden rounded-lg border border-slate-200 bg-slate-100'>
                              {coverThumb ? (
                                <img src={coverThumb} alt={item.name} className='h-full w-full object-cover' />
                              ) : (
                                <div className='flex h-full w-full items-center justify-center text-xs text-text-muted'>
                                  <i className='fas fa-car-side' />
                                </div>
                              )}
                              {photoList.length > 1 && (
                                <span className='absolute bottom-0.5 right-0.5 rounded bg-slate-900/80 px-1 py-0.5 font-mono text-[10px] font-semibold text-white'>
                                  +{photoList.length - 1}
                                </span>
                              )}
                            </div>
                            <div className='min-w-0'>
                              <div className='font-semibold'>{item.name}</div>
                              {(item.color || item.mileage || item.year) && (
                                <div className='mt-0.5 flex flex-wrap gap-2 text-xs text-text-muted'>
                                  {item.year > 0 && <span>{item.year}</span>}
                                  {item.color && <span className='inline-flex items-center gap-1'><span className='h-2 w-2 rounded-full ring-1 ring-slate-200' style={{ background: item.color.toLowerCase() }} />{item.color}</span>}
                                  {item.mileage && <span>{item.mileage}</span>}
                                </div>
                              )}
                              <div className='mt-0.5 flex flex-wrap items-center gap-x-3 gap-y-0.5'>
                                {item.vin && (
                                  <span className='font-mono text-[11px] font-semibold text-primary'>
                                    VIN: {item.vin}
                                  </span>
                                )}
                                {item.hasScanReport && item.scanReportDownloadUrl && (
                                  <a
                                    href={item.scanReportDownloadUrl}
                                    download={item.scanReportFileName || 'scan-report.pdf'}
                                    className='inline-flex items-center gap-1 text-[11px] font-semibold text-emerald-700 no-underline hover:underline'
                                  >
                                    <i className='fas fa-file-pdf text-rose-600' aria-hidden='true' />
                                    Scan Report PDF
                                  </a>
                                )}
                              </div>
                            </div>
                          </div>
                        </td>
                        <td className='max-w-[220px] truncate'>{item.description || '-'}</td>
                        <td>{item.condition || '-'}</td>
                        <td>{item.transmission || '-'}</td>
                        <td>{item.fuelType || '-'}</td>
                        <td>
                          <span className={`inline-flex items-center rounded-full px-3 py-1 text-xs font-semibold ${item.soldOut ? 'bg-error-light text-error' : 'bg-success-light text-success'}`}>{item.soldOut ? 'Sold' : 'Available'}</span>
                        </td>
                        <td><PriceCell item={item} /></td>
                        <td>
                          <div className='flex flex-wrap gap-2 max-[640px]:flex-col'>
                            <button
                              className='inline-flex cursor-pointer items-center justify-center gap-1.5 rounded-xl border border-slate-200 bg-white px-3.5 py-2 text-xs font-semibold text-text-primary transition hover:border-primary hover:text-primary disabled:cursor-not-allowed disabled:opacity-60'
                              type='button'
                              onClick={() => openEditStockForm(item)}
                              disabled={savingItemId === item._id}
                            >
                              <i className='fas fa-pen text-[10px]' />
                              Edit
                            </button>
                            <button className='inline-flex cursor-pointer items-center justify-center gap-1.5 rounded-xl border-0 bg-primary px-3.5 py-2 text-xs font-semibold text-white shadow-float transition hover:-translate-y-px hover:bg-slate-1000 disabled:cursor-not-allowed disabled:opacity-60 disabled:hover:translate-y-0' type='button' onClick={() => toggleSoldStatus(item)} disabled={savingItemId === item._id}>
                              {savingItemId === item._id ? 'Saving...' : item.soldOut ? 'Mark Available' : 'Mark Sold'}
                            </button>
                            <button
                              className='inline-flex cursor-pointer items-center justify-center gap-1.5 rounded-xl border-0 bg-error px-3.5 py-2 text-xs font-semibold text-white shadow-[0_4px_12px_rgba(239,68,68,0.2)] transition hover:-translate-y-px hover:bg-red-600 disabled:cursor-not-allowed disabled:opacity-60 disabled:hover:translate-y-0'
                              type='button'
                              onClick={() => openDeleteModal('stock', item._id, item.name || 'this item')}
                              disabled={savingItemId === item._id}
                            >
                              Delete
                            </button>
                          </div>
                        </td>
                      </tr>
                    ) : (
                      <tr key={item._id}>
                        <td>
                          <div className='flex items-center gap-3'>
                            <div className='relative h-11 w-14 shrink-0 overflow-hidden rounded-lg border border-slate-200 bg-slate-100'>
                              {coverThumb ? (
                                <img src={coverThumb} alt={item.name} className='h-full w-full object-cover' />
                              ) : (
                                <div className='flex h-full w-full items-center justify-center text-xs text-text-muted'>
                                  <i className='fas fa-box' />
                                </div>
                              )}
                              {photoList.length > 1 && (
                                <span className='absolute bottom-0.5 right-0.5 rounded bg-slate-900/80 px-1 py-0.5 font-mono text-[10px] font-semibold text-white'>
                                  +{photoList.length - 1}
                                </span>
                              )}
                            </div>
                            <div className='min-w-0'>
                              <div className='font-semibold'>{item.name}</div>
                              {activePanel === 'car-parts' && item.partNumber && (
                                <div className='mt-0.5 font-mono text-[11px] font-semibold text-primary'>
                                  Part #: {item.partNumber}
                                </div>
                              )}
                            </div>
                          </div>
                        </td>
                        <td className='max-w-[280px]'>
                          {activePanel === 'car-parts' ? (
                            <div className='space-y-0.5'>
                              {(item.make || item.model || item.compatibleYears) && (
                                <div className='text-xs font-semibold text-text-primary'>
                                  {[item.make, item.model].filter(Boolean).join(' ')}
                                  {item.compatibleYears ? ` (${item.compatibleYears})` : ''}
                                </div>
                              )}
                              {(item.condition || item.engineSpec || item.warranty) && (
                                <div className='text-[11px] text-text-muted'>
                                  {[item.condition, item.engineSpec, item.warranty].filter(Boolean).join(' · ')}
                                </div>
                              )}
                              {item.description && (
                                <div className='truncate text-xs text-text-secondary'>{item.description}</div>
                              )}
                              {!item.make && !item.model && !item.description && <span>-</span>}
                            </div>
                          ) : (
                            <div className='truncate'>{item.description || '-'}</div>
                          )}
                        </td>
                        <td>
                          <span className={`inline-flex items-center rounded-full px-3 py-1 text-xs font-semibold ${item.soldOut ? 'bg-error-light text-error' : 'bg-success-light text-success'}`}>{item.soldOut ? 'Sold' : 'Available'}</span>
                        </td>
                        <td><PriceCell item={item} /></td>
                        <td>
                          <div className='flex flex-wrap gap-2 max-[640px]:flex-col'>
                            <button
                              className='inline-flex cursor-pointer items-center justify-center gap-1.5 rounded-xl border border-slate-200 bg-white px-3.5 py-2 text-xs font-semibold text-text-primary transition hover:border-primary hover:text-primary disabled:cursor-not-allowed disabled:opacity-60'
                              type='button'
                              onClick={() => openEditStockForm(item)}
                              disabled={savingItemId === item._id}
                            >
                              <i className='fas fa-pen text-[10px]' />
                              Edit
                            </button>
                            <button className='inline-flex cursor-pointer items-center justify-center gap-1.5 rounded-xl border-0 bg-primary px-3.5 py-2 text-xs font-semibold text-white shadow-float transition hover:-translate-y-px hover:bg-slate-1000 disabled:cursor-not-allowed disabled:opacity-60 disabled:hover:translate-y-0' type='button' onClick={() => toggleSoldStatus(item)} disabled={savingItemId === item._id}>
                              {savingItemId === item._id ? 'Saving...' : item.soldOut ? 'Mark Available' : 'Mark Sold'}
                            </button>
                            <button
                              className='inline-flex cursor-pointer items-center justify-center gap-1.5 rounded-xl border-0 bg-error px-3.5 py-2 text-xs font-semibold text-white shadow-[0_4px_12px_rgba(239,68,68,0.2)] transition hover:-translate-y-px hover:bg-red-600 disabled:cursor-not-allowed disabled:opacity-60 disabled:hover:translate-y-0'
                              type='button'
                              onClick={() => openDeleteModal('stock', item._id, item.name || 'this item')}
                              disabled={savingItemId === item._id}
                            >
                              Delete
                            </button>
                          </div>
                        </td>
                      </tr>
                    );
                  })}
                  {stockItemsByCategory.length === 0 && !stockLoading && (
                    <tr>
                      <td colSpan={activePanel === 'vehicle' ? 8 : 5} className='py-12 text-center text-text-muted'>
                        No items yet for this category.
                      </td>
                    </tr>
                  )}
                </tbody>
              </table>
            </div>
          </>
        )}

        {activePanel === 'car-tips' && (
          <section className='mb-6 rounded-glass border border-glass-border bg-glass-surface p-6 shadow-glass backdrop-blur-glass [&_h2]:mb-4 [&_h2]:text-xl [&_h2]:font-semibold [&_h2]:text-text-primary'>
            <h2>Car Tips Manager</h2>
            <p className='mb-5 text-[0.9375rem] text-text-secondary'>Add and update tips shown on the landing page. One image per tip.</p>

            <div className='mb-5 flex gap-3 max-[640px]:flex-col'>
              <button
                className='inline-flex cursor-pointer items-center justify-center gap-2 rounded-xl border-0 bg-primary px-5 py-2.5 text-sm font-semibold text-white shadow-float transition hover:-translate-y-px hover:bg-slate-1000 disabled:cursor-not-allowed disabled:opacity-60 disabled:hover:translate-y-0'
                type='button'
                onClick={() => {
                  setEditingTipId('');
                  setNewTipTitle('');
                  setNewTipBody('');
                  setNewTipCategory('General');
                  setNewTipImageFile(null);
                  setShowTipForm(true);
                }}
                disabled={savingTipId === 'new'}
              >
                Add Tip
              </button>
              <button className='inline-flex cursor-pointer items-center justify-center gap-2 rounded-xl border-0 bg-primary px-5 py-2.5 text-sm font-semibold text-white shadow-float transition hover:-translate-y-px hover:bg-slate-1000 disabled:cursor-not-allowed disabled:opacity-60 disabled:hover:translate-y-0' type='button' onClick={loadCarTips} disabled={tipsLoading}>
                {tipsLoading ? 'Refreshing...' : 'Refresh Tips'}
              </button>
            </div>

            {tipsMessage && <p className='mt-2 text-sm text-success'>{tipsMessage}</p>}
            {tipsError && <p className='mt-2 text-sm text-error'>{tipsError}</p>}

            <table className='w-full border-separate border-spacing-0 [&_th]:border-b [&_th]:border-slate-200 [&_th]:px-4 [&_th]:py-3 [&_th]:text-left [&_th]:text-xs [&_th]:font-semibold [&_th]:uppercase [&_th]:tracking-wide [&_th]:text-text-muted [&_td]:border-b [&_td]:border-slate-100 [&_td]:px-4 [&_td]:py-3.5 [&_td]:text-sm [&_td]:text-text-primary [&_tbody_tr:hover_td]:bg-slate-50'>
              <thead>
                <tr>
                  <th>Title</th>
                  <th>Category</th>
                  <th>Image</th>
                  <th>Content</th>
                  <th>Action</th>
                </tr>
              </thead>
              <tbody>
                {carTips.map((tip) => (
                  <tr key={tip._id}>
                    <td>{tip.title}</td>
                    <td>{tip.category || 'General'}</td>
                    <td>
                      <div className='h-10 w-[60px] overflow-hidden rounded-lg bg-slate-100 [&_img]:h-full [&_img]:w-full [&_img]:object-cover [&_span]:flex [&_span]:h-full [&_span]:items-center [&_span]:justify-center [&_span]:text-[0.625rem] [&_span]:text-text-muted'>
                        {tip.imageUrl ? <img src={tip.imageUrl} alt={tip.title || 'Tip image'} /> : <span>No image</span>}
                      </div>
                    </td>
                    <td>{tip.body ? `${tip.body.slice(0, 90)}${tip.body.length > 90 ? '...' : ''}` : '-'}</td>
                    <td>
                      <div className='flex gap-2 max-[640px]:flex-col'>
                        <button
                          className='inline-flex cursor-pointer items-center justify-center gap-2 rounded-xl border-0 bg-primary px-5 py-2.5 text-sm font-semibold text-white shadow-float transition hover:-translate-y-px hover:bg-slate-1000 disabled:cursor-not-allowed disabled:opacity-60 disabled:hover:translate-y-0'
                          type='button'
                          onClick={() => {
                            setEditingTipId(tip._id);
                            setNewTipTitle(tip.title || '');
                            setNewTipBody(tip.body || '');
                            setNewTipCategory(tip.category || 'General');
                            setNewTipImageFile(null);
                            setShowTipForm(true);
                          }}
                          disabled={savingTipId === tip._id}
                        >
                          Edit
                        </button>
                        <button
                          className='inline-flex cursor-pointer items-center justify-center gap-2 rounded-xl border-0 bg-error px-5 py-2.5 text-sm font-semibold text-white shadow-[0_4px_12px_rgba(239,68,68,0.2)] transition hover:-translate-y-px hover:bg-red-600 disabled:cursor-not-allowed disabled:opacity-60 disabled:hover:translate-y-0'
                          type='button'
                          onClick={() => openDeleteModal('tip', tip._id, tip.title || 'this tip')}
                          disabled={savingTipId === tip._id}
                        >
                          Delete
                        </button>
                      </div>
                    </td>
                  </tr>
                ))}
                {!tipsLoading && carTips.length === 0 && (
                  <tr>
                    <td colSpan={5} className='py-12 text-center text-text-muted'>
                      No car tips yet.
                    </td>
                  </tr>
                )}
              </tbody>
            </table>
          </section>
        )}
      </main>
      {showTipForm && activePanel === 'car-tips' && (
        <div className='fixed inset-0 z-[1000] flex items-center justify-center bg-slate-900/50 p-6 backdrop-blur' onClick={() => (isTipSaving ? null : setShowTipForm(false))}>
          <div className='max-h-[90vh] w-full max-w-[560px] overflow-y-auto rounded-glass-lg border border-glass-border bg-white/95 p-8 shadow-glass-xl backdrop-blur-3xl max-[960px]:p-6' onClick={(event) => event.stopPropagation()}>
            <div className='mb-4 flex items-center justify-between [&_h3]:m-0 [&_h3]:text-xl [&_h3]:font-semibold [&_h3]:text-text-primary'>
              <h3>{editingTipId ? 'Edit Car Tip' : 'Add Car Tip'}</h3>
              <button
                type='button'
                className='flex h-9 w-9 cursor-pointer items-center justify-center rounded-xl border-0 bg-slate-100 text-text-secondary transition hover:bg-slate-200 hover:text-text-primary'
                onClick={() => setShowTipForm(false)}
                disabled={isTipSaving}
                aria-label='Close tip form'
              >
                <i className='fas fa-times' />
              </button>
            </div>
            <p>Enter tip details and optional image.</p>
            <div className='flex flex-col gap-4'>
              <div className='flex flex-col gap-1.5 [&_label]:text-sm [&_label]:font-semibold [&_label]:text-text-secondary [&_input]:rounded-xl [&_input]:border [&_input]:border-glass-border [&_input]:bg-glass-surface [&_input]:px-4 [&_input]:py-3 [&_input]:text-[0.9375rem] [&_input]:text-text-primary [&_input]:outline-none [&_input:focus]:border-primary [&_select]:rounded-xl [&_select]:border [&_select]:border-glass-border [&_select]:bg-glass-surface [&_select]:px-4 [&_select]:py-3 [&_select]:outline-none [&_textarea]:rounded-xl [&_textarea]:border [&_textarea]:border-glass-border [&_textarea]:bg-glass-surface [&_textarea]:px-4 [&_textarea]:py-3 [&_textarea]:outline-none'>
                <label>Title</label>
                <input
                  type='text'
                  placeholder='Tip title'
                  value={newTipTitle}
                  onChange={(event) => setNewTipTitle(event.target.value)}
                  disabled={isTipSaving}
                />
              </div>
              <div className='flex flex-col gap-1.5 [&_label]:text-sm [&_label]:font-semibold [&_label]:text-text-secondary [&_input]:rounded-xl [&_input]:border [&_input]:border-glass-border [&_input]:bg-glass-surface [&_input]:px-4 [&_input]:py-3 [&_input]:text-[0.9375rem] [&_input]:text-text-primary [&_input]:outline-none [&_input:focus]:border-primary [&_select]:rounded-xl [&_select]:border [&_select]:border-glass-border [&_select]:bg-glass-surface [&_select]:px-4 [&_select]:py-3 [&_select]:outline-none [&_textarea]:rounded-xl [&_textarea]:border [&_textarea]:border-glass-border [&_textarea]:bg-glass-surface [&_textarea]:px-4 [&_textarea]:py-3 [&_textarea]:outline-none'>
                <label>Category</label>
                <select
                  value={newTipCategory}
                  onChange={(event) => setNewTipCategory(event.target.value)}
                  disabled={isTipSaving}
                >
                  {TIP_CATEGORIES.map((category) => (
                    <option key={category} value={category}>
                      {category}
                    </option>
                  ))}
                </select>
              </div>
              <div className='flex flex-col gap-1.5 [&_label]:text-sm [&_label]:font-semibold [&_label]:text-text-secondary [&_input]:rounded-xl [&_input]:border [&_input]:border-glass-border [&_input]:bg-glass-surface [&_input]:px-4 [&_input]:py-3 [&_input]:text-[0.9375rem] [&_input]:text-text-primary [&_input]:outline-none [&_input:focus]:border-primary [&_select]:rounded-xl [&_select]:border [&_select]:border-glass-border [&_select]:bg-glass-surface [&_select]:px-4 [&_select]:py-3 [&_select]:outline-none [&_textarea]:rounded-xl [&_textarea]:border [&_textarea]:border-glass-border [&_textarea]:bg-glass-surface [&_textarea]:px-4 [&_textarea]:py-3 [&_textarea]:outline-none'>
                <label>Image</label>
                <input
                  type='file'
                  accept='image/*'
                  onChange={(event) => setNewTipImageFile(event.target.files?.[0] || null)}
                  disabled={isTipSaving}
                />
              </div>
              <div className='flex flex-col gap-1.5 [&_label]:text-sm [&_label]:font-semibold [&_label]:text-text-secondary [&_input]:rounded-xl [&_input]:border [&_input]:border-glass-border [&_input]:bg-glass-surface [&_input]:px-4 [&_input]:py-3 [&_input]:text-[0.9375rem] [&_input]:text-text-primary [&_input]:outline-none [&_input:focus]:border-primary [&_select]:rounded-xl [&_select]:border [&_select]:border-glass-border [&_select]:bg-glass-surface [&_select]:px-4 [&_select]:py-3 [&_select]:outline-none [&_textarea]:rounded-xl [&_textarea]:border [&_textarea]:border-glass-border [&_textarea]:bg-glass-surface [&_textarea]:px-4 [&_textarea]:py-3 [&_textarea]:outline-none'>
                <label>Content</label>
                <textarea
                  placeholder='Tip content'
                  value={newTipBody}
                  onChange={(event) => setNewTipBody(event.target.value)}
                  disabled={isTipSaving}
                />
              </div>
            </div>
            <div className='mt-6 flex gap-3'>
              <button
                className='inline-flex cursor-pointer items-center justify-center gap-2 rounded-xl border-0 bg-primary px-5 py-2.5 text-sm font-semibold text-white shadow-float transition hover:-translate-y-px hover:bg-slate-1000 disabled:cursor-not-allowed disabled:opacity-60 disabled:hover:translate-y-0'
                type='button'
                onClick={editingTipId ? saveEditingTip : addCarTip}
                disabled={isTipSaving}
              >
                {isTipSaving
                  ? editingTipId
                    ? 'Saving...'
                    : 'Adding...'
                  : editingTipId
                  ? 'Save Changes'
                  : 'Add Tip'}
              </button>
              <button className='inline-flex cursor-pointer items-center justify-center gap-2 rounded-xl border-0 bg-primary px-5 py-2.5 text-sm font-semibold text-white shadow-float transition hover:-translate-y-px hover:bg-slate-1000 disabled:cursor-not-allowed disabled:opacity-60 disabled:hover:translate-y-0' type='button' onClick={() => setShowTipForm(false)} disabled={isTipSaving}>
                Cancel
              </button>
            </div>
          </div>
        </div>
      )}
      {showVehicleForm && activePanel === 'vehicle' && (
        <div className='fixed inset-0 z-[1000] flex items-center justify-center bg-slate-900/50 p-6 backdrop-blur' onClick={() => (isItemSaving ? null : setShowVehicleForm(false))}>
          <div className='max-h-[90vh] w-full max-w-[700px] overflow-y-auto rounded-2xl border border-glass-border bg-white/95 shadow-glass-xl backdrop-blur-3xl max-[960px]:p-6' onClick={(event) => event.stopPropagation()}>
            <div className='sticky top-0 z-10 flex items-start justify-between gap-4 border-b border-slate-100 bg-white/95 px-7 py-5 backdrop-blur max-[960px]:px-5'>
              <div className='flex items-center gap-3'>
                <div className='flex h-11 w-11 items-center justify-center rounded-xl bg-primary text-white shadow-float'>
                  <i className='fas fa-car' aria-hidden='true'></i>
                </div>
                <div>
                  <h3 className='m-0 text-lg font-bold leading-tight text-text-primary'>
                    {editingItemId ? 'Edit Vehicle Listing' : 'Add New Vehicle'}
                  </h3>
                  <p className='m-0 mt-0.5 text-[0.8rem] text-text-muted'>Decode VIN for factory specs and upload multiple showroom photos</p>
                </div>
              </div>
              <button
                type='button'
                className='flex h-9 w-9 cursor-pointer items-center justify-center rounded-xl border-0 bg-slate-100 text-text-secondary transition hover:bg-slate-200 hover:text-text-primary'
                onClick={() => setShowVehicleForm(false)}
                disabled={isItemSaving}
                aria-label='Close vehicle form'
              >
                <i className='fas fa-times' />
              </button>
            </div>

            <div className='flex flex-col gap-6 px-7 py-6 max-[960px]:px-5'>
              {/* NHTSA VIN Auto-Fill */}
              <div className='rounded-xl border border-slate-200 bg-slate-50/80 p-4'>
                <div className='mb-2 flex items-center justify-between gap-2'>
                  <h4 className='m-0 flex items-center gap-2 text-[0.8rem] font-bold uppercase tracking-wider text-primary'>
                    <i className='fas fa-barcode' aria-hidden='true'></i> VIN Lookup (Auto-Fill Specs)
                  </h4>
                  <span className='text-[0.72rem] font-medium text-text-muted'>Optional · NHTSA vPIC</span>
                </div>
                <div className='flex gap-2.5 max-[560px]:flex-col'>
                  <input
                    type='text'
                    maxLength={17}
                    placeholder='Enter 17-character VIN (e.g. 1HGCM82633A004352)'
                    value={newVehicleVin}
                    onChange={(event) => {
                      const nextVin = event.target.value.toUpperCase().replace(/[^A-Z0-9]/g, '').slice(0, 17);
                      setNewVehicleVin(nextVin);
                      setVinLookupError('');
                      setVinLookupSuccess('');
                      if (VIN_REGEX.test(nextVin) && nextVin !== newVehicleVinSpecs?.vin) {
                        handleDecodeAdminVin(nextVin);
                      }
                    }}
                    disabled={isItemSaving || vinLookupLoading}
                    className='flex-1 rounded-xl border border-glass-border bg-white px-4 py-2.5 font-mono text-sm uppercase tracking-wider text-text-primary outline-none transition focus:border-primary focus:ring-2 focus:ring-primary/20'
                  />
                  <button
                    type='button'
                    onClick={() => handleDecodeAdminVin()}
                    disabled={isItemSaving || vinLookupLoading || !newVehicleVin}
                    className='inline-flex shrink-0 cursor-pointer items-center justify-center gap-2 rounded-xl border-0 bg-primary px-4 py-2.5 text-xs font-semibold text-white shadow-float transition hover:bg-slate-900 disabled:cursor-not-allowed disabled:opacity-60'
                  >
                    <i className={`fas ${vinLookupLoading ? 'fa-spinner fa-spin' : 'fa-search'}`} aria-hidden='true'></i>
                    {vinLookupLoading ? 'Decoding...' : 'Decode VIN'}
                  </button>
                </div>
                {vinLookupError && <p className='m-0 mt-2 text-xs font-medium text-error'>{vinLookupError}</p>}
                {vinLookupSuccess && <p className='m-0 mt-2 text-xs font-medium text-success'>{vinLookupSuccess}</p>}

                {newVehicleVinSpecs && (
                  <div className='mt-3 rounded-xl border border-slate-200 bg-white p-3.5'>
                    <div className='mb-2 flex flex-wrap items-center justify-between gap-2'>
                      <span className='text-xs font-bold text-text-primary'>
                        Factory Specs · {[newVehicleVinSpecs.year, newVehicleVinSpecs.make, newVehicleVinSpecs.model, newVehicleVinSpecs.trim].filter(Boolean).join(' ') || newVehicleVinSpecs.vin}
                      </span>
                      <div className='flex items-center gap-2'>
                        <button
                          type='button'
                          onClick={() => applyVinSpecsToVehicleForm(newVehicleVinSpecs)}
                          className='cursor-pointer rounded-lg border border-slate-200 bg-slate-50 px-2.5 py-1 text-[11px] font-semibold text-primary hover:border-primary'
                        >
                          Re-apply
                        </button>
                        <button
                          type='button'
                          onClick={() => {
                            setNewVehicleVinSpecs(null);
                            setVinLookupSuccess('');
                          }}
                          className='cursor-pointer rounded-lg border border-slate-200 bg-white px-2.5 py-1 text-[11px] font-semibold text-text-muted hover:text-error'
                        >
                          Clear
                        </button>
                      </div>
                    </div>
                    <div className='grid grid-cols-2 gap-x-4 gap-y-1.5 text-xs sm:grid-cols-3'>
                      {[
                        { label: 'Body', value: newVehicleVinSpecs.bodyClass },
                        { label: 'Engine', value: newVehicleVinSpecs.engine },
                        { label: 'Drive', value: newVehicleVinSpecs.driveType },
                        { label: 'Fuel', value: newVehicleVinSpecs.fuelType },
                        { label: 'Trans', value: newVehicleVinSpecs.transmission },
                        { label: 'Origin', value: newVehicleVinSpecs.plantCountry },
                      ]
                        .filter((entry) => entry.value)
                        .map((entry) => (
                          <div key={entry.label} className='truncate'>
                            <span className='text-text-muted'>{entry.label}: </span>
                            <span className='font-semibold text-text-primary'>{entry.value}</span>
                          </div>
                        ))}
                    </div>
                  </div>
                )}
              </div>

              {/* Vehicle identity */}
              <div>
                <h4 className='mb-3 flex items-center gap-2 text-[0.8rem] font-bold uppercase tracking-wider text-text-muted'>
                  <i className='fas fa-tag text-primary' aria-hidden='true'></i> Vehicle Identity
                </h4>
                <div className='grid grid-cols-2 gap-4 max-[960px]:grid-cols-1'>
                  <div className='flex flex-col gap-1.5'>
                    <label className='text-sm font-semibold text-text-secondary'>Make</label>
                    <select
                      value={newVehicleMake}
                      onChange={(event) => {
                        setNewVehicleMake(event.target.value);
                        setNewVehicleModel('');
                        setCustomNewVehicleMake('');
                        setCustomNewVehicleModel('');
                      }}
                      disabled={isItemSaving}
                      className='rounded-xl border border-glass-border bg-glass-surface px-4 py-3 text-[0.9375rem] text-text-primary outline-none transition focus:border-primary focus:ring-2 focus:ring-primary/20'
                    >
                      <option value=''>Select Make</option>
                      {VEHICLE_MAKES.map((make) => (
                        <option key={make} value={make}>
                          {make}
                        </option>
                      ))}
                      <option value={OTHER_OPTION}>Other</option>
                    </select>
                    {newVehicleMake === OTHER_OPTION && (
                      <input
                        type='text'
                        placeholder='Enter Vehicle Make'
                        value={customNewVehicleMake}
                        onChange={(event) => setCustomNewVehicleMake(event.target.value)}
                        disabled={isItemSaving}
                        className='rounded-xl border border-glass-border bg-glass-surface px-4 py-3 text-[0.9375rem] text-text-primary outline-none transition focus:border-primary focus:ring-2 focus:ring-primary/20'
                      />
                    )}
                  </div>
                  <div className='flex flex-col gap-1.5'>
                    <label className='text-sm font-semibold text-text-secondary'>Model</label>
                    <select
                      value={newVehicleModel}
                      onChange={(event) => {
                        setNewVehicleModel(event.target.value);
                        setCustomNewVehicleModel('');
                      }}
                      disabled={isItemSaving || !newVehicleMake || newVehicleMake === OTHER_OPTION}
                      className='rounded-xl border border-glass-border bg-glass-surface px-4 py-3 text-[0.9375rem] text-text-primary outline-none transition focus:border-primary focus:ring-2 focus:ring-primary/20'
                    >
                      <option value=''>{newVehicleMake ? 'Select Model' : 'Select Make First'}</option>
                      {adminVehicleModelOptions.map((model) => (
                        <option key={model} value={model}>
                          {model}
                        </option>
                      ))}
                      {newVehicleMake && newVehicleMake !== OTHER_OPTION && <option value={OTHER_OPTION}>Other</option>}
                    </select>
                    {(newVehicleMake === OTHER_OPTION || newVehicleModel === OTHER_OPTION) && (
                      <input
                        type='text'
                        placeholder='Enter Vehicle Model'
                        value={customNewVehicleModel}
                        onChange={(event) => setCustomNewVehicleModel(event.target.value)}
                        disabled={isItemSaving}
                        className='rounded-xl border border-glass-border bg-glass-surface px-4 py-3 text-[0.9375rem] text-text-primary outline-none transition focus:border-primary focus:ring-2 focus:ring-primary/20'
                      />
                    )}
                  </div>
                </div>
              </div>

              {/* Specifications */}
              <div>
                <h4 className='mb-3 flex items-center gap-2 text-[0.8rem] font-bold uppercase tracking-wider text-text-muted'>
                  <i className='fas fa-sliders-h text-primary' aria-hidden='true'></i> Specifications
                </h4>
                <div className='grid grid-cols-3 gap-4 max-[960px]:grid-cols-2 max-[460px]:grid-cols-1'>
                  <div className='flex flex-col gap-1.5'>
                    <label className='text-sm font-semibold text-text-secondary'>Year</label>
                    <input
                      type='number'
                      min='1990'
                      max='2100'
                      placeholder='2024'
                      value={newVehicleYear}
                      onChange={(event) => setNewVehicleYear(event.target.value)}
                      disabled={isItemSaving}
                      className='rounded-xl border border-glass-border bg-glass-surface px-4 py-3 text-[0.9375rem] text-text-primary outline-none transition focus:border-primary focus:ring-2 focus:ring-primary/20'
                    />
                  </div>
                  <div className='flex flex-col gap-1.5'>
                    <label className='text-sm font-semibold text-text-secondary'>Color</label>
                    <input
                      type='text'
                      placeholder='e.g. White'
                      value={newVehicleColor}
                      onChange={(event) => setNewVehicleColor(event.target.value)}
                      disabled={isItemSaving}
                      className='rounded-xl border border-glass-border bg-glass-surface px-4 py-3 text-[0.9375rem] text-text-primary outline-none transition focus:border-primary focus:ring-2 focus:ring-primary/20'
                    />
                  </div>
                  <div className='flex flex-col gap-1.5'>
                    <label className='text-sm font-semibold text-text-secondary'>Mileage (km)</label>
                    <input
                      type='text'
                      placeholder='e.g. 45,000 km'
                      value={newVehicleMileage}
                      onChange={(event) => setNewVehicleMileage(event.target.value)}
                      disabled={isItemSaving}
                      className='rounded-xl border border-glass-border bg-glass-surface px-4 py-3 text-[0.9375rem] text-text-primary outline-none transition focus:border-primary focus:ring-2 focus:ring-primary/20'
                    />
                  </div>
                  <div className='flex flex-col gap-1.5'>
                    <label className='text-sm font-semibold text-text-secondary'>Condition</label>
                    <select value={newVehicleCondition} onChange={(event) => setNewVehicleCondition(event.target.value)} disabled={isItemSaving} className='rounded-xl border border-glass-border bg-glass-surface px-4 py-3 text-[0.9375rem] text-text-primary outline-none transition focus:border-primary focus:ring-2 focus:ring-primary/20'>
                      {VEHICLE_CONDITIONS.map((condition) => (
                        <option key={condition} value={condition}>
                          {condition}
                        </option>
                      ))}
                    </select>
                  </div>
                  <div className='flex flex-col gap-1.5'>
                    <label className='text-sm font-semibold text-text-secondary'>Transmission</label>
                    <select value={newVehicleTransmission} onChange={(event) => setNewVehicleTransmission(event.target.value)} disabled={isItemSaving} className='rounded-xl border border-glass-border bg-glass-surface px-4 py-3 text-[0.9375rem] text-text-primary outline-none transition focus:border-primary focus:ring-2 focus:ring-primary/20'>
                      {VEHICLE_TRANSMISSIONS.map((transmission) => (
                        <option key={transmission} value={transmission}>
                          {transmission}
                        </option>
                      ))}
                    </select>
                  </div>
                  <div className='flex flex-col gap-1.5'>
                    <label className='text-sm font-semibold text-text-secondary'>Fuel Type</label>
                    <select value={newVehicleFuelType} onChange={(event) => setNewVehicleFuelType(event.target.value)} disabled={isItemSaving} className='rounded-xl border border-glass-border bg-glass-surface px-4 py-3 text-[0.9375rem] text-text-primary outline-none transition focus:border-primary focus:ring-2 focus:ring-primary/20'>
                      {VEHICLE_FUEL_TYPES.map((fuel) => (
                        <option key={fuel} value={fuel}>
                          {fuel}
                        </option>
                      ))}
                    </select>
                  </div>
                </div>
              </div>

              {/* Pricing */}
              <div>
                <h4 className='mb-3 flex items-center gap-2 text-[0.8rem] font-bold uppercase tracking-wider text-text-muted'>
                  <i className='fas fa-tag text-primary' aria-hidden='true'></i> Pricing
                </h4>
                <div className='grid grid-cols-2 gap-4 max-[460px]:grid-cols-1'>
                  <div className='flex flex-col gap-1.5'>
                    <label className='text-sm font-semibold text-text-secondary'>
                      Unit Price (NGN) <span className='text-error'>*</span>
                    </label>
                    <input
                      type='number'
                      min='0'
                      placeholder='e.g. 45000000'
                      value={newItemUnitPrice}
                      onChange={(event) => setNewItemUnitPrice(event.target.value)}
                      disabled={isItemSaving}
                      className='rounded-xl border border-glass-border bg-glass-surface px-4 py-3 text-[0.9375rem] text-text-primary outline-none transition focus:border-primary focus:ring-2 focus:ring-primary/20'
                    />
                  </div>
                  <div className='flex flex-col gap-1.5'>
                    <label className='text-sm font-semibold text-text-secondary'>
                      New Price (Optional) <span className='text-success'>{newItemOfferPrice ? 'Active' : ''}</span>
                    </label>
                    <input
                      type='number'
                      min='0'
                      placeholder='Leave empty if no discount'
                      value={newItemOfferPrice}
                      onChange={(event) => setNewItemOfferPrice(event.target.value)}
                      disabled={isItemSaving}
                      className='rounded-xl border border-glass-border bg-glass-surface px-4 py-3 text-[0.9375rem] text-text-primary outline-none transition focus:border-success focus:ring-2 focus:ring-success/30'
                    />
                    <p className='text-[0.72rem] leading-snug text-text-muted'>When set, the old price is shown struck-through and the new price appears bold on the site.</p>
                  </div>
                </div>
              </div>

              {/* Description */}
              <div>
                <h4 className='mb-3 flex items-center gap-2 text-[0.8rem] font-bold uppercase tracking-wider text-text-muted'>
                  <i className='fas fa-align-left text-primary' aria-hidden='true'></i> Description
                </h4>
                <textarea
                  rows='3'
                  placeholder='Short description of the vehicle, condition, and any highlights'
                  value={newVehicleDescription}
                  onChange={(event) => setNewVehicleDescription(event.target.value)}
                  disabled={isItemSaving}
                  className='w-full rounded-xl border border-glass-border bg-glass-surface px-4 py-3 text-[0.9375rem] text-text-primary outline-none transition focus:border-primary focus:ring-2 focus:ring-primary/20'
                />
              </div>

              {/* Photos */}
              <div>
                <h4 className='mb-3 flex items-center gap-2 text-[0.8rem] font-bold uppercase tracking-wider text-text-muted'>
                  <i className='fas fa-images text-primary' aria-hidden='true'></i> Photos (Primary + Up to {MAX_GALLERY_IMAGES} Gallery)
                </h4>
                <div className='grid grid-cols-2 gap-4 max-[460px]:grid-cols-1'>
                  <div className='flex flex-col gap-1.5'>
                    <label className='text-sm font-semibold text-text-secondary'>
                      Primary Image <span className='text-error'>*</span>
                    </label>
                    <label className={`flex min-h-[92px] cursor-pointer flex-col items-center justify-center gap-1.5 rounded-xl border-2 border-dashed px-4 py-4 text-center transition ${newPrimaryImageFile || existingPrimaryImageUrl ? 'border-success bg-success-light/30' : 'border-glass-border bg-glass-surface hover:border-primary'}`}>
                      <i className={`fas fa-cloud-upload-alt text-xl ${newPrimaryImageFile || existingPrimaryImageUrl ? 'text-success' : 'text-primary'}`} aria-hidden='true'></i>
                      <span className='max-w-full truncate text-[0.8rem] font-semibold text-text-primary'>
                        {newPrimaryImageFile ? newPrimaryImageFile.name : existingPrimaryImageUrl ? 'Saved cover photo (click to replace)' : 'Click to upload'}
                      </span>
                      <span className='text-[0.72rem] text-text-muted'>Main cover image for the vehicle</span>
                      <input
                        type='file'
                        accept='image/*'
                        className='sr-only'
                        onChange={(event) => setNewPrimaryImageFile(event.target.files?.[0] || null)}
                        disabled={isItemSaving}
                      />
                    </label>
                    {newPrimaryImageFile ? (
                      <div className='mt-1 w-24'>
                        <FilePreviewThumb
                          file={newPrimaryImageFile}
                          onRemove={() => setNewPrimaryImageFile(null)}
                          disabled={isItemSaving}
                        />
                      </div>
                    ) : existingPrimaryImageUrl ? (
                      <div className='relative mt-1 h-20 w-24 overflow-hidden rounded-lg border border-glass-border bg-slate-100'>
                        <img src={existingPrimaryImageUrl} alt='Current cover' className='h-full w-full object-cover' />
                        <button
                          type='button'
                          className='absolute right-0.5 top-0.5 flex h-5 w-5 cursor-pointer items-center justify-center rounded-full bg-slate-900/75 text-[0.6rem] text-white transition hover:bg-error'
                          onClick={() => setExistingPrimaryImageUrl('')}
                          disabled={isItemSaving}
                          aria-label='Remove saved cover image'
                        >
                          <i className='fas fa-times' aria-hidden='true'></i>
                        </button>
                      </div>
                    ) : null}
                  </div>
                  <div className='flex flex-col gap-1.5'>
                    <label className='text-sm font-semibold text-text-secondary'>
                      Gallery Images <span className='text-text-muted'>({totalGalleryCount}/{MAX_GALLERY_IMAGES})</span>
                    </label>
                    <label className={`flex min-h-[92px] cursor-pointer flex-col items-center justify-center gap-1.5 rounded-xl border-2 border-dashed px-4 py-4 text-center transition ${totalGalleryCount ? 'border-success bg-success-light/30' : 'border-glass-border bg-glass-surface hover:border-primary'}`}>
                      <i className={`fas fa-layer-group text-xl ${totalGalleryCount ? 'text-success' : 'text-primary'}`} aria-hidden='true'></i>
                      <span className='text-[0.8rem] font-semibold text-text-primary'>
                        {totalGalleryCount ? `${totalGalleryCount} gallery photo(s) ready` : 'Click to add multiple images'}
                      </span>
                      <span className='text-[0.72rem] text-text-muted'>Select several at once, or click again to add more</span>
                      <input
                        type='file'
                        accept='image/*'
                        multiple
                        className='sr-only'
                        onChange={(event) => {
                          handleAppendGalleryFiles(event.target.files);
                          event.target.value = '';
                        }}
                        disabled={isItemSaving || totalGalleryCount >= MAX_GALLERY_IMAGES}
                      />
                    </label>
                    {totalGalleryCount > 0 && (
                      <div className='mt-1 grid grid-cols-5 gap-2 max-[460px]:grid-cols-3'>
                        {existingOtherImageUrls.map((url, index) => (
                          <div key={`existing-${index}`} className='group relative aspect-square overflow-hidden rounded-lg border border-glass-border bg-slate-100'>
                            <img src={url} alt={`Saved gallery ${index + 1}`} className='h-full w-full object-cover' />
                            <button
                              type='button'
                              className='absolute right-0.5 top-0.5 flex h-5 w-5 cursor-pointer items-center justify-center rounded-full bg-slate-900/75 text-[0.6rem] text-white transition hover:bg-error'
                              onClick={() => setExistingOtherImageUrls((prev) => prev.filter((_, i) => i !== index))}
                              disabled={isItemSaving}
                              aria-label={`Remove saved image ${index + 1}`}
                            >
                              <i className='fas fa-times' aria-hidden='true'></i>
                            </button>
                          </div>
                        ))}
                        {newOtherImageFiles.map((file, index) => (
                          <FilePreviewThumb
                            key={`${file.name}-${file.size}-${index}`}
                            file={file}
                            onRemove={() => setNewOtherImageFiles((prev) => prev.filter((_, i) => i !== index))}
                            disabled={isItemSaving}
                          />
                        ))}
                      </div>
                    )}
                  </div>
                </div>
              </div>

              {/* Diagnostic / Scan Report PDF */}
              <div>
                <h4 className='mb-3 flex items-center gap-2 text-[0.8rem] font-bold uppercase tracking-wider text-text-muted'>
                  <i className='fas fa-file-pdf text-rose-600' aria-hidden='true'></i> Diagnostic / Scan Report (PDF)
                </h4>
                <div className='rounded-xl border border-slate-200 bg-slate-50/70 p-4'>
                  <label className={`flex min-h-[76px] cursor-pointer flex-col items-center justify-center gap-1.5 rounded-xl border-2 border-dashed px-4 py-3.5 text-center transition ${newVehicleScanPdfFile || (existingScanReportFileName && !removeExistingScanReport) ? 'border-success bg-success-light/30' : 'border-glass-border bg-white hover:border-primary'}`}>
                    <i className={`fas fa-file-pdf text-xl ${newVehicleScanPdfFile || (existingScanReportFileName && !removeExistingScanReport) ? 'text-success' : 'text-rose-600'}`} aria-hidden='true'></i>
                    <span className='max-w-full truncate text-[0.8rem] font-semibold text-text-primary'>
                      {newVehicleScanPdfFile
                        ? `${newVehicleScanPdfFile.name} (${(newVehicleScanPdfFile.size / 1024 / 1024).toFixed(2)} MB)`
                        : existingScanReportFileName && !removeExistingScanReport
                        ? `Uploaded: ${existingScanReportFileName} (click to replace)`
                        : 'Click to upload OBD / Inspection Scan Report (PDF)'}
                    </span>
                    <span className='text-[0.72rem] text-text-muted'>Optional · PDF only (max 8 MB) · Interested clients can download it on the storefront</span>
                    <input
                      type='file'
                      accept='application/pdf,.pdf'
                      className='sr-only'
                      onChange={(event) => {
                        const file = event.target.files?.[0] || null;
                        if (file) {
                          const isPdf = file.type === 'application/pdf' || file.name.toLowerCase().endsWith('.pdf');
                          if (!isPdf) {
                            setStockError('Scan report must be a PDF file (.pdf).');
                            event.target.value = '';
                            return;
                          }
                          if (file.size > MAX_SCAN_PDF_BYTES) {
                            setStockError('Scan report PDF must be under 8 MB.');
                            event.target.value = '';
                            return;
                          }
                          setStockError('');
                          setNewVehicleScanPdfFile(file);
                          setRemoveExistingScanReport(false);
                        }
                        event.target.value = '';
                      }}
                      disabled={isItemSaving}
                    />
                  </label>

                  {(newVehicleScanPdfFile || (existingScanReportFileName && !removeExistingScanReport)) && (
                    <div className='mt-2.5 flex flex-wrap items-center justify-between gap-2 rounded-lg border border-slate-200 bg-white px-3 py-2 text-xs'>
                      <span className='inline-flex items-center gap-2 font-semibold text-text-primary'>
                        <i className='fas fa-file-pdf text-rose-600' aria-hidden='true'></i>
                        <span className='max-w-[260px] truncate'>
                          {newVehicleScanPdfFile ? newVehicleScanPdfFile.name : existingScanReportFileName}
                        </span>
                      </span>
                      <div className='flex items-center gap-2'>
                        {!newVehicleScanPdfFile && existingScanReportDownloadUrl && (
                          <a
                            href={existingScanReportDownloadUrl}
                            download={existingScanReportFileName || 'scan-report.pdf'}
                            className='rounded-lg border border-slate-200 bg-slate-50 px-2.5 py-1 text-[11px] font-semibold text-primary no-underline hover:border-primary'
                          >
                            Download
                          </a>
                        )}
                        <button
                          type='button'
                          onClick={() => {
                            if (newVehicleScanPdfFile) {
                              setNewVehicleScanPdfFile(null);
                            } else {
                              setRemoveExistingScanReport(true);
                            }
                          }}
                          disabled={isItemSaving}
                          className='cursor-pointer rounded-lg border border-slate-200 bg-white px-2.5 py-1 text-[11px] font-semibold text-error hover:border-error'
                        >
                          Remove PDF
                        </button>
                      </div>
                    </div>
                  )}
                </div>
              </div>

              {stockError && <p className='m-0 text-sm font-medium text-error'>{stockError}</p>}

              <div className='mt-2 flex justify-end gap-3 border-t border-slate-100 pt-5'>
                <button
                  className='inline-flex cursor-pointer items-center justify-center gap-2 rounded-xl border border-slate-200 bg-white px-5 py-2.5 text-sm font-semibold text-text-secondary transition hover:-translate-y-px hover:bg-slate-50 disabled:cursor-not-allowed disabled:opacity-60 disabled:hover:translate-y-0'
                  type='button'
                  onClick={() => setShowVehicleForm(false)}
                  disabled={isItemSaving}
                >
                  Cancel
                </button>
                <button
                  className='inline-flex cursor-pointer items-center justify-center gap-2 rounded-xl border-0 bg-primary px-6 py-2.5 text-sm font-semibold text-white shadow-float transition hover:-translate-y-px hover:bg-slate-1000 disabled:cursor-not-allowed disabled:opacity-60 disabled:hover:translate-y-0'
                  type='button'
                  onClick={saveStockItem}
                  disabled={isItemSaving}
                >
                  <i className='fas fa-check' aria-hidden='true'></i>
                  {isItemSaving ? (editingItemId ? 'Saving...' : 'Adding...') : editingItemId ? 'Save Changes' : 'Add Vehicle'}
                </button>
              </div>
            </div>
          </div>
        </div>
      )}
      {showCarPartForm && activePanel === 'car-parts' && (
        <div className='fixed inset-0 z-[1000] flex items-center justify-center bg-slate-900/50 p-6 backdrop-blur' onClick={() => (isItemSaving ? null : setShowCarPartForm(false))}>
          <div className='max-h-[90vh] w-full max-w-[680px] overflow-y-auto rounded-2xl border border-glass-border bg-white/95 p-7 shadow-glass-xl backdrop-blur-3xl max-[960px]:p-5' onClick={(event) => event.stopPropagation()}>
            <div className='mb-4 flex items-center justify-between [&_h3]:m-0 [&_h3]:text-xl [&_h3]:font-semibold [&_h3]:text-text-primary'>
              <div>
                <h3>{editingItemId ? 'Edit Car Part' : 'Add Car Part'}</h3>
                <p className='m-0 mt-0.5 text-xs text-text-muted'>Specify the part name, compatible car make/model/years, OEM part number, and pricing.</p>
              </div>
              <button
                type='button'
                className='flex h-9 w-9 cursor-pointer items-center justify-center rounded-xl border-0 bg-slate-100 text-text-secondary transition hover:bg-slate-200 hover:text-text-primary'
                onClick={() => setShowCarPartForm(false)}
                disabled={isItemSaving}
                aria-label='Close car part form'
              >
                <i className='fas fa-times' />
              </button>
            </div>
            <div className='flex flex-col gap-5'>
              {/* Part Identity */}
              <div className='grid grid-cols-2 gap-4 max-[560px]:grid-cols-1'>
                <div className='flex flex-col gap-1.5 [&_label]:text-sm [&_label]:font-semibold [&_label]:text-text-secondary [&_input]:rounded-xl [&_input]:border [&_input]:border-glass-border [&_input]:bg-glass-surface [&_input]:px-4 [&_input]:py-3 [&_input]:text-[0.9375rem] [&_input]:text-text-primary [&_input]:outline-none [&_input:focus]:border-primary'>
                  <label>Part Name <span className='text-error'>*</span></label>
                  <input
                    type='text'
                    placeholder='e.g. Front Ceramic Brake Pad Set'
                    value={newItemName}
                    onChange={(event) => setNewItemName(event.target.value)}
                    disabled={isItemSaving}
                  />
                </div>
                <div className='flex flex-col gap-1.5 [&_label]:text-sm [&_label]:font-semibold [&_label]:text-text-secondary [&_input]:rounded-xl [&_input]:border [&_input]:border-glass-border [&_input]:bg-glass-surface [&_input]:px-4 [&_input]:py-3 [&_input]:font-mono [&_input]:text-[0.9rem] [&_input]:text-text-primary [&_input]:outline-none [&_input:focus]:border-primary'>
                  <label>OEM / Part Number</label>
                  <input
                    type='text'
                    placeholder='e.g. 04465-06100 / A0004206500'
                    value={newPartNumber}
                    onChange={(event) => setNewPartNumber(event.target.value)}
                    disabled={isItemSaving}
                  />
                </div>
              </div>

              {/* Compatible Vehicle Details */}
              <div className='rounded-xl border border-slate-200 bg-slate-50/75 p-4'>
                <h4 className='mb-3 mt-0 flex items-center gap-2 text-[0.78rem] font-bold uppercase tracking-wider text-primary'>
                  <i className='fas fa-car-side' aria-hidden='true'></i> Compatible Vehicle Information
                </h4>
                <div className='grid grid-cols-2 gap-4 max-[560px]:grid-cols-1'>
                  <div className='flex flex-col gap-1.5'>
                    <label className='text-sm font-semibold text-text-secondary'>
                      Car Make <span className='text-error'>*</span>
                    </label>
                    <select
                      value={newPartMake}
                      onChange={(event) => {
                        const val = event.target.value;
                        setNewPartMake(val);
                        setNewPartModel(val === UNIVERSAL_MAKE_OPTION ? ALL_MODELS_OPTION : '');
                        setCustomNewPartMake('');
                        setCustomNewPartModel('');
                      }}
                      disabled={isItemSaving}
                      className='rounded-xl border border-glass-border bg-white px-4 py-3 text-[0.9375rem] text-text-primary outline-none transition focus:border-primary focus:ring-2 focus:ring-primary/20'
                    >
                      <option value=''>Select Compatible Make</option>
                      <option value={UNIVERSAL_MAKE_OPTION}>{UNIVERSAL_MAKE_OPTION}</option>
                      {VEHICLE_MAKES.map((make) => (
                        <option key={make} value={make}>
                          {make}
                        </option>
                      ))}
                      <option value={OTHER_OPTION}>Other</option>
                    </select>
                    {newPartMake === OTHER_OPTION && (
                      <input
                        type='text'
                        placeholder='Enter Car Make (e.g. Peugeot)'
                        value={customNewPartMake}
                        onChange={(event) => setCustomNewPartMake(event.target.value)}
                        disabled={isItemSaving}
                        className='rounded-xl border border-glass-border bg-white px-4 py-2.5 text-sm text-text-primary outline-none transition focus:border-primary'
                      />
                    )}
                  </div>

                  <div className='flex flex-col gap-1.5'>
                    <label className='text-sm font-semibold text-text-secondary'>
                      Car Model {newPartMake !== UNIVERSAL_MAKE_OPTION && <span className='text-error'>*</span>}
                    </label>
                    <select
                      value={newPartModel}
                      onChange={(event) => {
                        setNewPartModel(event.target.value);
                        setCustomNewPartModel('');
                      }}
                      disabled={isItemSaving || !newPartMake || newPartMake === OTHER_OPTION || newPartMake === UNIVERSAL_MAKE_OPTION}
                      className='rounded-xl border border-glass-border bg-white px-4 py-3 text-[0.9375rem] text-text-primary outline-none transition focus:border-primary focus:ring-2 focus:ring-primary/20'
                    >
                      <option value=''>
                        {newPartMake === UNIVERSAL_MAKE_OPTION
                          ? ALL_MODELS_OPTION
                          : newPartMake
                          ? 'Select Model'
                          : 'Select Make First'}
                      </option>
                      {newPartMake && newPartMake !== OTHER_OPTION && newPartMake !== UNIVERSAL_MAKE_OPTION && (
                        <option value={ALL_MODELS_OPTION}>{ALL_MODELS_OPTION}</option>
                      )}
                      {adminPartModelOptions.map((model) => (
                        <option key={model} value={model}>
                          {model}
                        </option>
                      ))}
                      {newPartMake && newPartMake !== OTHER_OPTION && newPartMake !== UNIVERSAL_MAKE_OPTION && (
                        <option value={OTHER_OPTION}>Other</option>
                      )}
                    </select>
                    {(newPartMake === OTHER_OPTION || newPartModel === OTHER_OPTION) && (
                      <input
                        type='text'
                        placeholder='Enter Car Model (e.g. Camry / C300)'
                        value={customNewPartModel}
                        onChange={(event) => setCustomNewPartModel(event.target.value)}
                        disabled={isItemSaving}
                        className='rounded-xl border border-glass-border bg-white px-4 py-2.5 text-sm text-text-primary outline-none transition focus:border-primary'
                      />
                    )}
                  </div>

                  <div className='flex flex-col gap-1.5'>
                    <label className='text-sm font-semibold text-text-secondary'>Compatible Year(s)</label>
                    <input
                      type='text'
                      placeholder='e.g. 2018–2024 or 2020'
                      value={newPartCompatibleYears}
                      onChange={(event) => setNewPartCompatibleYears(event.target.value)}
                      disabled={isItemSaving}
                      className='rounded-xl border border-glass-border bg-white px-4 py-3 text-[0.9375rem] text-text-primary outline-none transition focus:border-primary focus:ring-2 focus:ring-primary/20'
                    />
                  </div>

                  <div className='flex flex-col gap-1.5'>
                    <label className='text-sm font-semibold text-text-secondary'>Engine / Position / Fitment</label>
                    <input
                      type='text'
                      placeholder='e.g. 2.5L 4-Cyl · Front Axle / Left Side'
                      value={newPartEngineSpec}
                      onChange={(event) => setNewPartEngineSpec(event.target.value)}
                      disabled={isItemSaving}
                      className='rounded-xl border border-glass-border bg-white px-4 py-3 text-[0.9375rem] text-text-primary outline-none transition focus:border-primary focus:ring-2 focus:ring-primary/20'
                    />
                  </div>
                </div>
              </div>

              {/* Part Condition & Warranty */}
              <div className='grid grid-cols-2 gap-4 max-[560px]:grid-cols-1'>
                <div className='flex flex-col gap-1.5'>
                  <label className='text-sm font-semibold text-text-secondary'>Part Condition</label>
                  <select
                    value={newPartCondition}
                    onChange={(event) => setNewPartCondition(event.target.value)}
                    disabled={isItemSaving}
                    className='rounded-xl border border-glass-border bg-glass-surface px-4 py-3 text-[0.9375rem] text-text-primary outline-none transition focus:border-primary'
                  >
                    {PART_CONDITIONS.map((cond) => (
                      <option key={cond} value={cond}>
                        {cond}
                      </option>
                    ))}
                  </select>
                </div>
                <div className='flex flex-col gap-1.5'>
                  <label className='text-sm font-semibold text-text-secondary'>Warranty (Optional)</label>
                  <input
                    type='text'
                    placeholder='e.g. 6 Months OEM Warranty'
                    value={newPartWarranty}
                    onChange={(event) => setNewPartWarranty(event.target.value)}
                    disabled={isItemSaving}
                    className='rounded-xl border border-glass-border bg-glass-surface px-4 py-3 text-[0.9375rem] text-text-primary outline-none transition focus:border-primary'
                  />
                </div>
              </div>

              <div className='flex flex-col gap-1.5 [&_label]:text-sm [&_label]:font-semibold [&_label]:text-text-secondary [&_textarea]:rounded-xl [&_textarea]:border [&_textarea]:border-glass-border [&_textarea]:bg-glass-surface [&_textarea]:px-4 [&_textarea]:py-3 [&_textarea]:outline-none'>
                <label>Description &amp; Notes</label>
                <textarea
                  rows='3'
                  placeholder='Additional part specifications, package contents, or workshop fitting notes'
                  value={newItemDescription}
                  onChange={(event) => setNewItemDescription(event.target.value)}
                  disabled={isItemSaving}
                />
              </div>
              <div className='grid grid-cols-2 gap-4 max-[460px]:grid-cols-1'>
                <div className='flex flex-col gap-1.5 [&_label]:text-sm [&_label]:font-semibold [&_label]:text-text-secondary [&_input]:rounded-xl [&_input]:border [&_input]:border-glass-border [&_input]:bg-glass-surface [&_input]:px-4 [&_input]:py-3 [&_input]:text-[0.9375rem] [&_input]:text-text-primary [&_input]:outline-none [&_input:focus]:border-primary'>
                  <label>Unit Price (NGN)</label>
                  <input
                    type='number'
                    min='0'
                    placeholder='e.g. 62000'
                    value={newItemUnitPrice}
                    onChange={(event) => setNewItemUnitPrice(event.target.value)}
                    disabled={isItemSaving}
                  />
                </div>
                <div className='flex flex-col gap-1.5 [&_label]:text-sm [&_label]:font-semibold [&_label]:text-text-secondary [&_input]:rounded-xl [&_input]:border [&_input]:border-glass-border [&_input]:bg-glass-surface [&_input]:px-4 [&_input]:py-3 [&_input]:text-[0.9375rem] [&_input]:text-text-primary [&_input]:outline-none [&_input:focus]:border-success'>
                  <label>Promo Price (Optional)</label>
                  <input
                    type='number'
                    min='0'
                    placeholder='Leave empty if no discount'
                    value={newItemOfferPrice}
                    onChange={(event) => setNewItemOfferPrice(event.target.value)}
                    disabled={isItemSaving}
                  />
                </div>
              </div>
              <div className='grid grid-cols-2 gap-4 max-[460px]:grid-cols-1'>
                <div className='flex flex-col gap-1.5'>
                  <label className='text-sm font-semibold text-text-secondary'>Primary Image</label>
                  <label className={`flex min-h-[82px] cursor-pointer flex-col items-center justify-center gap-1 rounded-xl border-2 border-dashed px-3 py-3 text-center transition ${newPrimaryImageFile || existingPrimaryImageUrl ? 'border-success bg-success-light/30' : 'border-glass-border bg-glass-surface hover:border-primary'}`}>
                    <i className={`fas fa-cloud-upload-alt text-lg ${newPrimaryImageFile || existingPrimaryImageUrl ? 'text-success' : 'text-primary'}`} aria-hidden='true'></i>
                    <span className='max-w-full truncate text-xs font-semibold text-text-primary'>
                      {newPrimaryImageFile ? newPrimaryImageFile.name : existingPrimaryImageUrl ? 'Saved photo (click to replace)' : 'Upload cover photo'}
                    </span>
                    <input
                      type='file'
                      accept='image/*'
                      className='sr-only'
                      onChange={(event) => setNewPrimaryImageFile(event.target.files?.[0] || null)}
                      disabled={isItemSaving}
                    />
                  </label>
                  {newPrimaryImageFile ? (
                    <div className='mt-1 w-20'>
                      <FilePreviewThumb file={newPrimaryImageFile} onRemove={() => setNewPrimaryImageFile(null)} disabled={isItemSaving} />
                    </div>
                  ) : existingPrimaryImageUrl ? (
                    <div className='relative mt-1 h-16 w-20 overflow-hidden rounded-lg border border-glass-border bg-slate-100'>
                      <img src={existingPrimaryImageUrl} alt='Current part cover' className='h-full w-full object-cover' />
                      <button
                        type='button'
                        className='absolute right-0.5 top-0.5 flex h-5 w-5 cursor-pointer items-center justify-center rounded-full bg-slate-900/75 text-[0.6rem] text-white hover:bg-error'
                        onClick={() => setExistingPrimaryImageUrl('')}
                        disabled={isItemSaving}
                        aria-label='Remove saved cover image'
                      >
                        <i className='fas fa-times' aria-hidden='true'></i>
                      </button>
                    </div>
                  ) : null}
                </div>
                <div className='flex flex-col gap-1.5'>
                  <label className='text-sm font-semibold text-text-secondary'>
                    Gallery Images <span className='text-text-muted'>({totalGalleryCount}/{MAX_GALLERY_IMAGES})</span>
                  </label>
                  <label className={`flex min-h-[82px] cursor-pointer flex-col items-center justify-center gap-1 rounded-xl border-2 border-dashed px-3 py-3 text-center transition ${totalGalleryCount ? 'border-success bg-success-light/30' : 'border-glass-border bg-glass-surface hover:border-primary'}`}>
                    <i className={`fas fa-layer-group text-lg ${totalGalleryCount ? 'text-success' : 'text-primary'}`} aria-hidden='true'></i>
                    <span className='text-xs font-semibold text-text-primary'>
                      {totalGalleryCount ? `${totalGalleryCount} image(s) added` : 'Add multiple images'}
                    </span>
                    <input
                      type='file'
                      accept='image/*'
                      multiple
                      className='sr-only'
                      onChange={(event) => {
                        handleAppendGalleryFiles(event.target.files);
                        event.target.value = '';
                      }}
                      disabled={isItemSaving || totalGalleryCount >= MAX_GALLERY_IMAGES}
                    />
                  </label>
                  {totalGalleryCount > 0 && (
                    <div className='mt-1 grid grid-cols-4 gap-2'>
                      {existingOtherImageUrls.map((url, index) => (
                        <div key={`part-existing-${index}`} className='relative aspect-square overflow-hidden rounded-lg border border-glass-border bg-slate-100'>
                          <img src={url} alt={`Gallery ${index + 1}`} className='h-full w-full object-cover' />
                          <button
                            type='button'
                            className='absolute right-0.5 top-0.5 flex h-5 w-5 cursor-pointer items-center justify-center rounded-full bg-slate-900/75 text-[0.6rem] text-white hover:bg-error'
                            onClick={() => setExistingOtherImageUrls((prev) => prev.filter((_, i) => i !== index))}
                            disabled={isItemSaving}
                            aria-label={`Remove image ${index + 1}`}
                          >
                            <i className='fas fa-times' aria-hidden='true'></i>
                          </button>
                        </div>
                      ))}
                      {newOtherImageFiles.map((file, index) => (
                        <FilePreviewThumb
                          key={`part-new-${file.name}-${index}`}
                          file={file}
                          onRemove={() => setNewOtherImageFiles((prev) => prev.filter((_, i) => i !== index))}
                          disabled={isItemSaving}
                        />
                      ))}
                    </div>
                  )}
                </div>
              </div>
              {stockError && <p className='m-0 text-sm font-medium text-error'>{stockError}</p>}
            </div>
            <div className='mt-6 flex justify-end gap-3'>
              <button className='inline-flex cursor-pointer items-center justify-center gap-2 rounded-xl border border-slate-200 bg-white px-5 py-2.5 text-sm font-semibold text-text-secondary transition hover:bg-slate-50 disabled:cursor-not-allowed disabled:opacity-60' type='button' onClick={() => setShowCarPartForm(false)} disabled={isItemSaving}>
                Cancel
              </button>
              <button className='inline-flex cursor-pointer items-center justify-center gap-2 rounded-xl border-0 bg-primary px-5 py-2.5 text-sm font-semibold text-white shadow-float transition hover:-translate-y-px hover:bg-slate-1000 disabled:cursor-not-allowed disabled:opacity-60 disabled:hover:translate-y-0' type='button' onClick={saveStockItem} disabled={isItemSaving}>
                {isItemSaving ? (editingItemId ? 'Saving...' : 'Adding...') : editingItemId ? 'Save Changes' : 'Add Car Part'}
              </button>
            </div>
          </div>
        </div>
      )}
      {showAccessoriesForm && activePanel === 'accessories' && (
        <div className='fixed inset-0 z-[1000] flex items-center justify-center bg-slate-900/50 p-6 backdrop-blur' onClick={() => (isItemSaving ? null : setShowAccessoriesForm(false))}>
          <div className='max-h-[90vh] w-full max-w-[600px] overflow-y-auto rounded-glass-lg border border-glass-border bg-white/95 p-8 shadow-glass-xl backdrop-blur-3xl max-[960px]:p-6' onClick={(event) => event.stopPropagation()}>
            <div className='mb-4 flex items-center justify-between [&_h3]:m-0 [&_h3]:text-xl [&_h3]:font-semibold [&_h3]:text-text-primary'>
              <h3>{editingItemId ? 'Edit Accessory' : 'Add Accessories'}</h3>
              <button
                type='button'
                className='flex h-9 w-9 cursor-pointer items-center justify-center rounded-xl border-0 bg-slate-100 text-text-secondary transition hover:bg-slate-200 hover:text-text-primary'
                onClick={() => setShowAccessoriesForm(false)}
                disabled={isItemSaving}
                aria-label='Close accessories form'
              >
                <i className='fas fa-times' />
              </button>
            </div>
            <p>Enter accessory details, pricing, and up to {MAX_GALLERY_IMAGES} gallery images.</p>
            <div className='flex flex-col gap-4'>
              <div className='flex flex-col gap-1.5 [&_label]:text-sm [&_label]:font-semibold [&_label]:text-text-secondary [&_input]:rounded-xl [&_input]:border [&_input]:border-glass-border [&_input]:bg-glass-surface [&_input]:px-4 [&_input]:py-3 [&_input]:text-[0.9375rem] [&_input]:text-text-primary [&_input]:outline-none [&_input:focus]:border-primary'>
                <label>Accessory Name</label>
                <input
                  type='text'
                  placeholder='Accessory name'
                  value={newItemName}
                  onChange={(event) => setNewItemName(event.target.value)}
                  disabled={isItemSaving}
                />
              </div>
              <div className='flex flex-col gap-1.5 [&_label]:text-sm [&_label]:font-semibold [&_label]:text-text-secondary [&_textarea]:rounded-xl [&_textarea]:border [&_textarea]:border-glass-border [&_textarea]:bg-glass-surface [&_textarea]:px-4 [&_textarea]:py-3 [&_textarea]:outline-none'>
                <label>Description</label>
                <textarea
                  rows='3'
                  placeholder='Accessory description and fitment highlights'
                  value={newItemDescription}
                  onChange={(event) => setNewItemDescription(event.target.value)}
                  disabled={isItemSaving}
                />
              </div>
              <div className='grid grid-cols-2 gap-4 max-[460px]:grid-cols-1'>
                <div className='flex flex-col gap-1.5 [&_label]:text-sm [&_label]:font-semibold [&_label]:text-text-secondary [&_input]:rounded-xl [&_input]:border [&_input]:border-glass-border [&_input]:bg-glass-surface [&_input]:px-4 [&_input]:py-3 [&_input]:text-[0.9375rem] [&_input]:text-text-primary [&_input]:outline-none [&_input:focus]:border-primary'>
                  <label>Unit Price (NGN)</label>
                  <input
                    type='number'
                    min='0'
                    placeholder='e.g. 85000'
                    value={newItemUnitPrice}
                    onChange={(event) => setNewItemUnitPrice(event.target.value)}
                    disabled={isItemSaving}
                  />
                </div>
                <div className='flex flex-col gap-1.5 [&_label]:text-sm [&_label]:font-semibold [&_label]:text-text-secondary [&_input]:rounded-xl [&_input]:border [&_input]:border-glass-border [&_input]:bg-glass-surface [&_input]:px-4 [&_input]:py-3 [&_input]:text-[0.9375rem] [&_input]:text-text-primary [&_input]:outline-none [&_input:focus]:border-success'>
                  <label>Promo Price (Optional)</label>
                  <input
                    type='number'
                    min='0'
                    placeholder='Leave empty if no discount'
                    value={newItemOfferPrice}
                    onChange={(event) => setNewItemOfferPrice(event.target.value)}
                    disabled={isItemSaving}
                  />
                </div>
              </div>
              <div className='grid grid-cols-2 gap-4 max-[460px]:grid-cols-1'>
                <div className='flex flex-col gap-1.5'>
                  <label className='text-sm font-semibold text-text-secondary'>Primary Image</label>
                  <label className={`flex min-h-[82px] cursor-pointer flex-col items-center justify-center gap-1 rounded-xl border-2 border-dashed px-3 py-3 text-center transition ${newPrimaryImageFile || existingPrimaryImageUrl ? 'border-success bg-success-light/30' : 'border-glass-border bg-glass-surface hover:border-primary'}`}>
                    <i className={`fas fa-cloud-upload-alt text-lg ${newPrimaryImageFile || existingPrimaryImageUrl ? 'text-success' : 'text-primary'}`} aria-hidden='true'></i>
                    <span className='max-w-full truncate text-xs font-semibold text-text-primary'>
                      {newPrimaryImageFile ? newPrimaryImageFile.name : existingPrimaryImageUrl ? 'Saved photo (click to replace)' : 'Upload cover photo'}
                    </span>
                    <input
                      type='file'
                      accept='image/*'
                      className='sr-only'
                      onChange={(event) => setNewPrimaryImageFile(event.target.files?.[0] || null)}
                      disabled={isItemSaving}
                    />
                  </label>
                  {newPrimaryImageFile ? (
                    <div className='mt-1 w-20'>
                      <FilePreviewThumb file={newPrimaryImageFile} onRemove={() => setNewPrimaryImageFile(null)} disabled={isItemSaving} />
                    </div>
                  ) : existingPrimaryImageUrl ? (
                    <div className='relative mt-1 h-16 w-20 overflow-hidden rounded-lg border border-glass-border bg-slate-100'>
                      <img src={existingPrimaryImageUrl} alt='Current accessory cover' className='h-full w-full object-cover' />
                      <button
                        type='button'
                        className='absolute right-0.5 top-0.5 flex h-5 w-5 cursor-pointer items-center justify-center rounded-full bg-slate-900/75 text-[0.6rem] text-white hover:bg-error'
                        onClick={() => setExistingPrimaryImageUrl('')}
                        disabled={isItemSaving}
                        aria-label='Remove saved cover image'
                      >
                        <i className='fas fa-times' aria-hidden='true'></i>
                      </button>
                    </div>
                  ) : null}
                </div>
                <div className='flex flex-col gap-1.5'>
                  <label className='text-sm font-semibold text-text-secondary'>
                    Gallery Images <span className='text-text-muted'>({totalGalleryCount}/{MAX_GALLERY_IMAGES})</span>
                  </label>
                  <label className={`flex min-h-[82px] cursor-pointer flex-col items-center justify-center gap-1 rounded-xl border-2 border-dashed px-3 py-3 text-center transition ${totalGalleryCount ? 'border-success bg-success-light/30' : 'border-glass-border bg-glass-surface hover:border-primary'}`}>
                    <i className={`fas fa-layer-group text-lg ${totalGalleryCount ? 'text-success' : 'text-primary'}`} aria-hidden='true'></i>
                    <span className='text-xs font-semibold text-text-primary'>
                      {totalGalleryCount ? `${totalGalleryCount} image(s) added` : 'Add multiple images'}
                    </span>
                    <input
                      type='file'
                      accept='image/*'
                      multiple
                      className='sr-only'
                      onChange={(event) => {
                        handleAppendGalleryFiles(event.target.files);
                        event.target.value = '';
                      }}
                      disabled={isItemSaving || totalGalleryCount >= MAX_GALLERY_IMAGES}
                    />
                  </label>
                  {totalGalleryCount > 0 && (
                    <div className='mt-1 grid grid-cols-4 gap-2'>
                      {existingOtherImageUrls.map((url, index) => (
                        <div key={`acc-existing-${index}`} className='relative aspect-square overflow-hidden rounded-lg border border-glass-border bg-slate-100'>
                          <img src={url} alt={`Gallery ${index + 1}`} className='h-full w-full object-cover' />
                          <button
                            type='button'
                            className='absolute right-0.5 top-0.5 flex h-5 w-5 cursor-pointer items-center justify-center rounded-full bg-slate-900/75 text-[0.6rem] text-white hover:bg-error'
                            onClick={() => setExistingOtherImageUrls((prev) => prev.filter((_, i) => i !== index))}
                            disabled={isItemSaving}
                            aria-label={`Remove image ${index + 1}`}
                          >
                            <i className='fas fa-times' aria-hidden='true'></i>
                          </button>
                        </div>
                      ))}
                      {newOtherImageFiles.map((file, index) => (
                        <FilePreviewThumb
                          key={`acc-new-${file.name}-${index}`}
                          file={file}
                          onRemove={() => setNewOtherImageFiles((prev) => prev.filter((_, i) => i !== index))}
                          disabled={isItemSaving}
                        />
                      ))}
                    </div>
                  )}
                </div>
              </div>
              {stockError && <p className='m-0 text-sm font-medium text-error'>{stockError}</p>}
            </div>
            <div className='mt-6 flex justify-end gap-3'>
              <button className='inline-flex cursor-pointer items-center justify-center gap-2 rounded-xl border border-slate-200 bg-white px-5 py-2.5 text-sm font-semibold text-text-secondary transition hover:bg-slate-50 disabled:cursor-not-allowed disabled:opacity-60' type='button' onClick={() => setShowAccessoriesForm(false)} disabled={isItemSaving}>
                Cancel
              </button>
              <button className='inline-flex cursor-pointer items-center justify-center gap-2 rounded-xl border-0 bg-primary px-5 py-2.5 text-sm font-semibold text-white shadow-float transition hover:-translate-y-px hover:bg-slate-1000 disabled:cursor-not-allowed disabled:opacity-60 disabled:hover:translate-y-0' type='button' onClick={saveStockItem} disabled={isItemSaving}>
                {isItemSaving ? (editingItemId ? 'Saving...' : 'Adding...') : editingItemId ? 'Save Changes' : 'Add Accessories'}
              </button>
            </div>
          </div>
        </div>
      )}
      {deleteModal.open && (
        <div className='fixed inset-0 z-[1000] flex items-center justify-center bg-slate-900/50 p-6 backdrop-blur' onClick={closeDeleteModal}>
          <div className='max-h-[90vh] w-full max-w-[560px] overflow-y-auto rounded-glass-lg border border-glass-border bg-white/95 p-8 shadow-glass-xl backdrop-blur-3xl max-[960px]:p-6' onClick={(event) => event.stopPropagation()}>
            <div className='mb-4 flex items-center justify-between [&_h3]:m-0 [&_h3]:text-xl [&_h3]:font-semibold [&_h3]:text-text-primary'>
              <h3>Confirm Delete</h3>
              <button
                type='button'
                className='flex h-9 w-9 cursor-pointer items-center justify-center rounded-xl border-0 bg-slate-100 text-text-secondary transition hover:bg-slate-200 hover:text-text-primary'
                onClick={closeDeleteModal}
                disabled={deleteModal.processing}
                aria-label='Close delete confirmation'
              >
                <i className='fas fa-times' />
              </button>
            </div>
            <p>
              Delete "{deleteModal.label}"? This action cannot be undone.
            </p>
            <div className='mt-6 flex gap-3'>
              <button className='inline-flex cursor-pointer items-center justify-center gap-2 rounded-xl border-0 bg-error px-5 py-2.5 text-sm font-semibold text-white shadow-[0_4px_12px_rgba(239,68,68,0.2)] transition hover:-translate-y-px hover:bg-red-600 disabled:cursor-not-allowed disabled:opacity-60 disabled:hover:translate-y-0' type='button' onClick={confirmDelete} disabled={deleteModal.processing}>
                {deleteModal.processing ? 'Deleting...' : 'Delete'}
              </button>
              <button className='inline-flex cursor-pointer items-center justify-center gap-2 rounded-xl border-0 bg-primary px-5 py-2.5 text-sm font-semibold text-white shadow-float transition hover:-translate-y-px hover:bg-slate-1000 disabled:cursor-not-allowed disabled:opacity-60 disabled:hover:translate-y-0' type='button' onClick={closeDeleteModal} disabled={deleteModal.processing}>
                Cancel
              </button>
            </div>
          </div>
        </div>
      )}
    </div>
  );
}
