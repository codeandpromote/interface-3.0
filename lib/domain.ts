import {
  AttendanceRecord,
  Employee,
  OrderItem,
  OrderRecord,
  OrderStatus,
  QrcTicket,
  RoleAccess,
  RoutePoint,
  UserRole,
  WarehouseStock,
} from './types';

export const IS1786_KG_PER_METER: Record<string, number> = {
  '6 mm': 0.222,
  '8 mm': 0.395,
  '10 mm': 0.617,
  '12 mm': 0.888,
  '16 mm': 1.578,
  '20 mm': 2.466,
  '25 mm': 3.853,
  '32 mm': 6.313,
};

export const FORM_ACCESS_CATALOG = [
  { group: 'Master', items: ['Position', 'Employee', 'State', 'District', 'Channel Partner Type', 'Channel Partner'] },
  { group: 'WorkPlace', items: ['Holiday', 'Notice', 'Expense Type'] },
  { group: 'oTRACK', items: ['Live GPS Feed', 'Route Replay', 'Odometer Verification'] },
  { group: 'onSALES', items: ['Product Type', 'Product', 'Stock South', 'Stock North', 'Order', 'Confirmed Order', 'Partial Orders', 'Loading Order', 'Loaded Order', 'All Orders', 'Visit Purpose', 'Visit Plan'] },
  { group: 'Report', items: ['Current Location', 'Route Draw', 'Attendance Details', 'New Channel Partner Details', 'Visit Details', 'Expense Details', 'QRC Connect'] },
  { group: 'Config', items: ['Interface Form Access', 'Interface App Access', 'System Config', 'Branding'] },
];

export const APP_ACCESS_CATALOG = [
  'Attendance & Odometer',
  'Visit Plan',
  'Site / Dealer Check-In',
  'Order Placement',
  'New Partner Onboarding',
  'Expense Claims',
  'QRC Ticket Resolution',
  'Holiday & Notices',
];

export const FUNCTION_ACCESS_CATALOG = [
  'Bulk CSV Upload',
  'Export to CSV',
  'Confirm / Reject Order',
  'Partial Loading Dispatch',
  'Cancel Order',
  'Edit Warehouse Stock',
  'Approve / Reject Expense',
  'Delete Master Records',
  'Manage Branding',
];

export function roundNum(value: number, decimals = 3): number {
  const factor = Math.pow(10, decimals);
  return Math.round((value + Number.EPSILON) * factor) / factor;
}

export function superlinksBundlesToMt(bundles: number, estKgPerBundle: number): number {
  if (!Number.isFinite(bundles) || bundles <= 0 || !Number.isFinite(estKgPerBundle) || estKgPerBundle <= 0) {
    return 0;
  }
  return roundNum((bundles * estKgPerBundle) / 1000, 3);
}

export function computeOrderTotals(items: OrderItem[]): { tmtWeightMt: number; superlinksBundles: number } {
  let tmtWeightMt = 0;
  let superlinksBundles = 0;
  for (const item of items) {
    if (item.uom === 'MT') {
      tmtWeightMt += Number(item.orderedQty) || 0;
    } else if (item.uom === 'Bundle') {
      superlinksBundles += Number(item.orderedQty) || 0;
    }
  }
  return {
    tmtWeightMt: roundNum(tmtWeightMt, 3),
    superlinksBundles: roundNum(superlinksBundles, 3),
  };
}

export function confirmOrderTransition(
  order: OrderRecord,
  warehouseId: string,
  warehouseName: string,
  remarks: string
): OrderRecord {
  if (order.status !== 'ORDERED') {
    throw new Error(`Only ORDERED items can be confirmed (current: ${order.status}).`);
  }
  if (!warehouseId) {
    throw new Error('Select a warehouse before confirming the order.');
  }
  return {
    ...order,
    status: 'CONFIRMED',
    warehouseId,
    warehouseName,
    remarks: remarks.trim() || order.remarks,
    isUpdated: true,
    items: order.items.map((item) => ({
      ...item,
      pendingQty: item.orderedQty,
      loadedQty: 0,
    })),
  };
}

export function rejectOrderTransition(order: OrderRecord, remarks: string): OrderRecord {
  if (order.status !== 'ORDERED') {
    throw new Error(`Only ORDERED items can be rejected (current: ${order.status}).`);
  }
  return {
    ...order,
    status: 'REJECTED',
    remarks: remarks.trim() || 'Rejected by admin',
    isUpdated: true,
  };
}

export function computeOrderCompletionPct(items: Pick<OrderItem, 'orderedQty' | 'loadedQty' | 'uom'>[]): number {
  const valid = items.filter((i) => Number(i.orderedQty) > 0);
  if (valid.length === 0) return 0;
  const uniqueUoms = new Set(valid.map((i) => i.uom));
  if (uniqueUoms.size === 1) {
    const totalOrdered = valid.reduce((sum, i) => sum + Number(i.orderedQty || 0), 0);
    const totalLoaded = valid.reduce((sum, i) => sum + Math.min(Number(i.orderedQty || 0), Number(i.loadedQty || 0)), 0);
    return totalOrdered > 0 ? roundNum((totalLoaded / totalOrdered) * 100, 2) : 0;
  }
  const sumPct = valid.reduce((sum, i) => {
    const ordered = Number(i.orderedQty || 0);
    const loaded = Math.min(ordered, Number(i.loadedQty || 0));
    return sum + (ordered > 0 ? (loaded / ordered) * 100 : 0);
  }, 0);
  return roundNum(sumPct / valid.length, 2);
}

export function applyLoadingTransition(
  order: OrderRecord,
  stocks: WarehouseStock[],
  loadingQuantities: Record<string, number>,
  payload: {
    truckNumber: string;
    driverName: string;
    driverNumber: string;
    loadingPosition: string;
    remarks?: string;
    nowIso?: string;
  }
): { updatedOrder: OrderRecord; updatedStocks: WarehouseStock[]; dispatchId: string; autoClosedAt99: boolean } {
  if (order.status !== 'CONFIRMED' && order.status !== 'PARTIAL LOADING' && order.status !== 'PARTIAL LOADED') {
    throw new Error(`Order status ${order.status} is not eligible for loading.`);
  }
  if (!payload.truckNumber.trim()) {
    throw new Error('Truck number is required.');
  }
  if (!payload.driverName || !payload.driverName.trim()) {
    throw new Error('Driver name is required.');
  }
  if (!payload.driverNumber || !validateIndianPhone(payload.driverNumber.trim())) {
    throw new Error('Enter a valid 10-digit driver phone number.');
  }
  if (!payload.loadingPosition.trim()) {
    throw new Error('Loading position is required.');
  }

  const dispatchItems: { productId: string; productName: string; typeName: string; uom: OrderItem['uom']; qty: number }[] = [];
  let totalLoading = 0;

  let nextItems = order.items.map((item) => {
    const reqQty = roundNum(Number(loadingQuantities[item.productId] || 0), 3);
    if (reqQty < 0) {
      throw new Error(`Loading quantity for ${item.productName} cannot be negative.`);
    }
    if (reqQty > item.pendingQty + 1e-9) {
      throw new Error(
        `Loading quantity (${reqQty}) for ${item.productName} exceeds pending quantity (${item.pendingQty}).`
      );
    }
    if (reqQty > 0) {
      totalLoading += reqQty;
      dispatchItems.push({
        productId: item.productId,
        productName: item.productName,
        typeName: item.typeName,
        uom: item.uom,
        qty: reqQty,
      });
    }
    return {
      ...item,
      pendingQty: roundNum(Math.max(0, item.pendingQty - reqQty), 3),
      loadedQty: roundNum(item.loadedQty + reqQty, 3),
    };
  });

  if (totalLoading <= 0) {
    throw new Error('Enter a loading quantity greater than zero for at least one product.');
  }

  // Deduct stock from assigned warehouse without allowing negative balances
  const updatedStocks = stocks.map((stock) => {
    if (stock.warehouseId !== order.warehouseId) return stock;
    const match = dispatchItems.find((d) => d.productId === stock.productId);
    if (!match) return stock;
    const nextQty = roundNum(Math.max(0, stock.quantity - match.qty), 3);
    return {
      ...stock,
      quantity: nextQty,
      updatedAt: payload.nowIso || new Date().toISOString(),
    };
  });

  const completionPct = computeOrderCompletionPct(nextItems);
  const rawRemaining = nextItems.some((item) => item.pendingQty > 0.0001);
  const autoClosedAt99 = rawRemaining && completionPct >= 99;
  if (autoClosedAt99) {
    nextItems = nextItems.map((item) => ({ ...item, pendingQty: 0 }));
  }

  const anyRemaining = !autoClosedAt99 && rawRemaining;
  const nextStatus: OrderStatus = anyRemaining ? 'PARTIAL LOADING' : 'LOADING';
  const dispatchId = `DSP-${Date.now().toString(36).toUpperCase()}`;
  const cleanRemarks = (payload.remarks || '').trim();
  const autoNote = autoClosedAt99 ? `Auto-closed at ${completionPct}% loaded (99%+ threshold).` : '';
  const mergedRemarks = [cleanRemarks, autoNote].filter(Boolean).join(' · ') || order.remarks;

  const updatedOrder: OrderRecord = {
    ...order,
    status: nextStatus,
    isUpdated: true,
    remarks: mergedRemarks,
    completionPct: autoClosedAt99 ? 100 : completionPct,
    autoClosedAt99: autoClosedAt99 || order.autoClosedAt99,
    items: nextItems,
    dispatches: [
      ...order.dispatches,
      {
        id: dispatchId,
        truckNumber: payload.truckNumber.trim().toUpperCase(),
        billNumber: '',
        driverName: payload.driverName.trim(),
        driverNumber: payload.driverNumber.trim(),
        loadingPosition: payload.loadingPosition.trim(),
        remarks: cleanRemarks,
        items: dispatchItems,
        status: 'LOADING',
        createdAt: payload.nowIso || new Date().toISOString(),
      },
    ],
  };

  return { updatedOrder, updatedStocks, dispatchId, autoClosedAt99 };
}

export function updateDispatchDetails(
  order: OrderRecord,
  dispatchId: string,
  payload: { truckNumber?: string; driverName: string; driverNumber: string; loadingPosition?: string; remarks?: string }
): OrderRecord {
  if (!payload.driverName.trim()) {
    throw new Error('Driver name is required.');
  }
  if (!validateIndianPhone(payload.driverNumber.trim())) {
    throw new Error('Enter a valid 10-digit driver phone number.');
  }
  return {
    ...order,
    isUpdated: true,
    dispatches: order.dispatches.map((d) =>
      d.id === dispatchId
        ? {
            ...d,
            truckNumber: payload.truckNumber?.trim() ? payload.truckNumber.trim().toUpperCase() : d.truckNumber,
            driverName: payload.driverName.trim(),
            driverNumber: payload.driverNumber.trim(),
            loadingPosition: payload.loadingPosition?.trim() || d.loadingPosition,
            remarks: payload.remarks !== undefined ? payload.remarks.trim() : d.remarks,
          }
        : d
    ),
  };
}

export function completeLoadedTransition(
  order: OrderRecord,
  dispatchId: string,
  billNumber: string,
  remarks?: string,
  driverOverride?: { driverName?: string; driverNumber?: string }
): OrderRecord {
  if (!billNumber.trim()) {
    throw new Error('Bill number is required to mark order as loaded.');
  }
  if (driverOverride) {
    if (driverOverride.driverName !== undefined && !driverOverride.driverName.trim()) {
      throw new Error('Driver name is required.');
    }
    if (driverOverride.driverNumber !== undefined && !validateIndianPhone(driverOverride.driverNumber.trim())) {
      throw new Error('Enter a valid 10-digit driver phone number.');
    }
  }
  const nextDispatches = order.dispatches.map((d) =>
    d.id === dispatchId
      ? {
          ...d,
          billNumber: billNumber.trim(),
          driverName: driverOverride?.driverName?.trim() || d.driverName,
          driverNumber: driverOverride?.driverNumber?.trim() || d.driverNumber,
          remarks: remarks !== undefined ? remarks.trim() : d.remarks,
          status: 'LOADED' as const,
        }
      : d
  );
  const completionPct = computeOrderCompletionPct(order.items);
  const hasOpenDispatch = nextDispatches.some((d) => d.status === 'LOADING');
  const rawPending = order.items.some((i) => i.pendingQty > 0.0001);
  const autoClosedAt99 = Boolean(order.autoClosedAt99) || (rawPending && completionPct >= 99);
  const nextItems = autoClosedAt99 ? order.items.map((i) => ({ ...i, pendingQty: 0 })) : order.items;
  const anyPending = !autoClosedAt99 && rawPending;

  const nextStatus: OrderStatus = hasOpenDispatch
    ? 'PARTIAL LOADING'
    : anyPending
      ? 'PARTIAL LOADED'
      : 'LOADED';

  const autoNote = autoClosedAt99 && !order.autoClosedAt99 ? `Auto-closed at ${completionPct}% loaded (99%+ threshold).` : '';
  const mergedRemarks = [remarks?.trim() || order.remarks, autoNote].filter(Boolean).join(' · ');

  return {
    ...order,
    status: nextStatus,
    remarks: mergedRemarks,
    isUpdated: true,
    items: nextItems,
    completionPct: autoClosedAt99 ? 100 : completionPct,
    autoClosedAt99: autoClosedAt99 || undefined,
    dispatches: nextDispatches,
  };
}

export function carryForwardPartialOrder(
  sourceOrder: OrderRecord,
  targetOrder: OrderRecord
): { updatedSource: OrderRecord; updatedTarget: OrderRecord; carriedItemsCount: number } {
  if (sourceOrder.id === targetOrder.id) {
    throw new Error('Cannot carry forward an order into itself.');
  }
  if (sourceOrder.partnerId !== targetOrder.partnerId) {
    throw new Error('Carry forward is only allowed between orders of the same channel partner.');
  }
  const pendingLines = sourceOrder.items.filter((i) => i.pendingQty > 0.0001);
  if (pendingLines.length === 0) {
    throw new Error('No pending balance remains on this order to carry forward.');
  }

  const nextTargetItems = [...targetOrder.items];
  for (const line of pendingLines) {
    const existingIdx = nextTargetItems.findIndex((i) => i.productId === line.productId);
    if (existingIdx >= 0) {
      const existing = nextTargetItems[existingIdx];
      nextTargetItems[existingIdx] = {
        ...existing,
        orderedQty: roundNum(existing.orderedQty + line.pendingQty, 3),
        pendingQty: roundNum(existing.pendingQty + line.pendingQty, 3),
      };
    } else {
      nextTargetItems.push({
        productId: line.productId,
        productName: line.productName,
        typeName: line.typeName,
        uom: line.uom,
        orderedQty: line.pendingQty,
        pendingQty: line.pendingQty,
        loadedQty: 0,
      });
    }
  }

  const totals = computeOrderTotals(nextTargetItems);
  const fromIds = Array.from(new Set([...(targetOrder.carriedForwardFromOrderIds || []), sourceOrder.id]));
  const updatedTarget: OrderRecord = {
    ...targetOrder,
    items: nextTargetItems,
    tmtWeightMt: totals.tmtWeightMt,
    superlinksBundles: totals.superlinksBundles,
    isUpdated: true,
    carriedForwardFromOrderIds: fromIds,
    remarks: [targetOrder.remarks, `Includes carry-forward balance from ${sourceOrder.id}`].filter(Boolean).join(' · '),
  };

  const sourceHasOpenLoading = sourceOrder.dispatches.some((d) => d.status === 'LOADING');
  const updatedSource: OrderRecord = {
    ...sourceOrder,
    status: sourceHasOpenLoading ? 'PARTIAL LOADING' : 'LOADED',
    isUpdated: true,
    carriedForwardToOrderId: targetOrder.id,
    items: sourceOrder.items.map((i) => ({ ...i, pendingQty: 0 })),
    completionPct: computeOrderCompletionPct(sourceOrder.items),
    remarks: [sourceOrder.remarks, `Balance carried forward to ${targetOrder.id}`].filter(Boolean).join(' · '),
  };

  return {
    updatedSource,
    updatedTarget,
    carriedItemsCount: pendingLines.length,
  };
}

export type DateFilterPreset = 'all' | 'day' | 'month' | 'year' | 'custom';

export function filterByDatePreset(
  dateStr: string,
  preset: DateFilterPreset,
  opts: { day?: string; month?: string; year?: string; fromDate?: string; toDate?: string }
): boolean {
  if (!preset || preset === 'all') return true;
  const d = (dateStr || '').slice(0, 10);
  if (!d) return false;
  if (preset === 'day') return !opts.day || d === opts.day;
  if (preset === 'month') return !opts.month || d.slice(0, 7) === opts.month;
  if (preset === 'year') return !opts.year || d.slice(0, 4) === opts.year;
  if (preset === 'custom') {
    if (opts.fromDate && d < opts.fromDate) return false;
    if (opts.toDate && d > opts.toDate) return false;
    return true;
  }
  return true;
}

export const VISIT_GEOFENCE_METERS = 100;

export function checkPartnerGeofence(
  userLat: number | null | undefined,
  userLng: number | null | undefined,
  partnerLat: number | null | undefined,
  partnerLng: number | null | undefined,
  maxMeters = VISIT_GEOFENCE_METERS
): {
  allowed: boolean;
  distanceMeters: number | null;
  hasPartnerCoords: boolean;
  maxMeters: number;
  reason?: string;
} {
  const hasPartnerCoords =
    typeof partnerLat === 'number' &&
    typeof partnerLng === 'number' &&
    Number.isFinite(partnerLat) &&
    Number.isFinite(partnerLng);
  if (!hasPartnerCoords) {
    return {
      allowed: false,
      distanceMeters: null,
      hasPartnerCoords: false,
      maxMeters,
      reason: 'Partner GPS coordinates are not pinned yet. Ask Admin to set location in Master → Channel Partner.',
    };
  }
  const hasUserCoords =
    typeof userLat === 'number' &&
    typeof userLng === 'number' &&
    Number.isFinite(userLat) &&
    Number.isFinite(userLng);
  if (!hasUserCoords) {
    return {
      allowed: false,
      distanceMeters: null,
      hasPartnerCoords: true,
      maxMeters,
      reason: 'Live GPS location is required to verify you are within 100 m of the channel partner.',
    };
  }
  const distanceMeters = Math.round(haversineKm(userLat, userLng, partnerLat, partnerLng) * 1000);
  const allowed = distanceMeters <= maxMeters;
  return {
    allowed,
    distanceMeters,
    hasPartnerCoords: true,
    maxMeters,
    reason: allowed
      ? undefined
      : `You are ${distanceMeters} m away from this partner. Visit can only be marked within ${maxMeters} m.`,
  };
}

export function haversineKm(lat1: number, lng1: number, lat2: number, lng2: number): number {
  const R = 6371;
  const toRad = (deg: number) => (deg * Math.PI) / 180;
  const dLat = toRad(lat2 - lat1);
  const dLng = toRad(lng2 - lng1);
  const a =
    Math.sin(dLat / 2) * Math.sin(dLat / 2) +
    Math.cos(toRad(lat1)) * Math.cos(toRad(lat2)) * Math.sin(dLng / 2) * Math.sin(dLng / 2);
  const c = 2 * Math.atan2(Math.sqrt(a), Math.sqrt(1 - a));
  return R * c;
}

export function calculateRouteDistanceKm(points: Pick<RoutePoint, 'lat' | 'lng'>[]): number {
  if (!points || points.length < 2) return 0;
  let total = 0;
  for (let i = 1; i < points.length; i++) {
    total += haversineKm(points[i - 1].lat, points[i - 1].lng, points[i].lat, points[i].lng);
  }
  return roundNum(total, 3);
}

export function canCreateQrcTicketForPartner(
  existingTickets: QrcTicket[],
  partnerCode: string,
  maxOpen: number
): { allowed: boolean; openCount: number; limit: number } {
  const normalizedCode = partnerCode.trim().toLowerCase();
  const limit = Number.isFinite(maxOpen) && maxOpen > 0 ? Math.floor(maxOpen) : 3;
  const openCount = existingTickets.filter(
    (t) => t.status === 'OPEN' && t.partnerCode.trim().toLowerCase() === normalizedCode
  ).length;
  return {
    allowed: openCount < limit,
    openCount,
    limit,
  };
}

export function isFreshTicket(ticket: QrcTicket, referenceNowMs = Date.now()): boolean {
  if (ticket.status !== 'OPEN') return false;
  const createdMs = Date.parse(ticket.createdAtIso);
  if (Number.isNaN(createdMs)) return ticket.daysOpen <= 5;
  const diffDays = (referenceNowMs - createdMs) / (1000 * 60 * 60 * 24);
  return diffDays <= 5;
}

export function escapeCsvCell(value: unknown): string {
  const str = String(value ?? '');
  if (/[",\n\r]/.test(str)) {
    return `"${str.replace(/"/g, '""')}"`;
  }
  return str;
}

export function serializeCsv(headers: string[], rows: unknown[][]): string {
  const headLine = headers.map(escapeCsvCell).join(',');
  const bodyLines = rows.map((row) => row.map(escapeCsvCell).join(','));
  return [headLine, ...bodyLines].join('\n');
}

export function parseCsv(text: string): { headers: string[]; rows: Record<string, string>[] } {
  const normalized = text.replace(/\r\n/g, '\n').replace(/\r/g, '\n').trim();
  if (!normalized) return { headers: [], rows: [] };

  const parseLine = (line: string): string[] => {
    const cells: string[] = [];
    let current = '';
    let inQuotes = false;
    for (let i = 0; i < line.length; i++) {
      const ch = line[i];
      if (inQuotes) {
        if (ch === '"' && line[i + 1] === '"') {
          current += '"';
          i++;
        } else if (ch === '"') {
          inQuotes = false;
        } else {
          current += ch;
        }
      } else if (ch === '"') {
        inQuotes = true;
      } else if (ch === ',') {
        cells.push(current.trim());
        current = '';
      } else {
        current += ch;
      }
    }
    cells.push(current.trim());
    return cells;
  };

  const lines = normalized.split('\n').filter((l) => l.trim().length > 0);
  if (lines.length === 0) return { headers: [], rows: [] };

  const headers = parseLine(lines[0]).map((h) => h.trim());
  const rows: Record<string, string>[] = [];
  for (let i = 1; i < lines.length; i++) {
    const vals = parseLine(lines[i]);
    if (vals.every((v) => v === '')) continue;
    const obj: Record<string, string> = {};
    headers.forEach((h, idx) => {
      obj[h] = vals[idx] ?? '';
    });
    rows.push(obj);
  }
  return { headers, rows };
}

export function hasFormAccess(access: RoleAccess | undefined, isAdmin: boolean, formName: string): boolean {
  if (isAdmin) return true;
  if (!access) return false;
  return access.formAccess.includes(formName);
}

export function hasFunctionAccess(access: RoleAccess | undefined, isAdmin: boolean, fnName: string): boolean {
  if (isAdmin) return true;
  if (!access) return false;
  return access.functionAccess.includes(fnName);
}

export function buildPartnerQrUrl(baseUrl: string, partnerCode: string): string {
  const cleanBase = baseUrl.replace(/\/+$/, '');
  return `${cleanBase}/qr/${encodeURIComponent(partnerCode.trim())}`;
}

export function validateIndianPhone(phone: string): boolean {
  return /^[0-9]{10}$/.test(phone.trim());
}

export function validatePinCode(pin: string): boolean {
  return /^[0-9]{6}$/.test(pin.trim());
}

export function formatIndianDate(isoOrDate: string): string {
  if (!isoOrDate) return '';
  if (/^\d{2}\/\d{2}\/\d{4}$/.test(isoOrDate)) return isoOrDate;
  const parts = isoOrDate.slice(0, 10).split('-');
  if (parts.length === 3) {
    return `${parts[2]}/${parts[1]}/${parts[0]}`;
  }
  return isoOrDate;
}

const IST_TIME_ZONE = 'Asia/Kolkata';

export function getIstDateStr(date: Date = new Date()): string {
  const formatter = new Intl.DateTimeFormat('en-CA', {
    timeZone: IST_TIME_ZONE,
    year: 'numeric',
    month: '2-digit',
    day: '2-digit',
  });
  return formatter.format(date);
}

export function getIstTimeStr(date: Date = new Date()): string {
  const formatter = new Intl.DateTimeFormat('en-GB', {
    timeZone: IST_TIME_ZONE,
    hour: '2-digit',
    minute: '2-digit',
    second: '2-digit',
    hourCycle: 'h23',
  });
  return formatter.format(date);
}

export function msUntilNextIstMidnight(now: Date = new Date()): number {
  const istParts = new Intl.DateTimeFormat('en-GB', {
    timeZone: IST_TIME_ZONE,
    hour: '2-digit',
    minute: '2-digit',
    second: '2-digit',
    hourCycle: 'h23',
  }).formatToParts(now);
  const hour = Number(istParts.find((p) => p.type === 'hour')?.value || 0);
  const minute = Number(istParts.find((p) => p.type === 'minute')?.value || 0);
  const second = Number(istParts.find((p) => p.type === 'second')?.value || 0);
  const elapsedMs = ((hour * 60 + minute) * 60 + second) * 1000 + now.getMilliseconds();
  const dayMs = 24 * 60 * 60 * 1000;
  return Math.max(1000, dayMs - elapsedMs + 1000);
}

export function todayIsoDate(): string {
  return getIstDateStr();
}

export function autoCheckoutStaleAttendance(
  attendance: AttendanceRecord[],
  todayIst: string = getIstDateStr()
): { next: AttendanceRecord[]; closedCount: number } {
  let closedCount = 0;
  const next = attendance.map((rec) => {
    if (!rec.date || rec.date >= todayIst || (rec.endTime && rec.endTime.trim() !== '')) {
      return rec;
    }
    closedCount += 1;
    const lastPt = rec.routePoints && rec.routePoints.length > 0
      ? rec.routePoints[rec.routePoints.length - 1]
      : null;
    const endLat = lastPt ? lastPt.lat : rec.startLat;
    const endLng = lastPt ? lastPt.lng : rec.startLng;
    const alreadyHasAutoPoint = (rec.routePoints || []).some((p) =>
      p.label.toLowerCase().includes('auto checked out')
    );
    const isTwoWheeler = rec.vehicleType === '2 Wheeler Vehicle';
    const label = isTwoWheeler
      ? 'Auto Checked Out (12:00 AM IST — Marked Absent: 2W)'
      : 'Auto Checked Out (12:00 AM IST)';
    const nextPoints: RoutePoint[] = alreadyHasAutoPoint
      ? rec.routePoints || []
      : [
          ...(rec.routePoints || []),
          {
            lat: endLat,
            lng: endLng,
            timestamp: '23:59:59',
            label,
            kind: 'ping',
            source: lastPt?.source || rec.locationSource,
          },
        ];
    return {
      ...rec,
      endTime: '23:59:59',
      endLat,
      endLng,
      autoCheckedOut: true,
      markedAbsentAutoCheckout: isTwoWheeler ? true : Boolean(rec.markedAbsentAutoCheckout),
      routePoints: nextPoints,
      gpsDistanceKm: calculateRouteDistanceKm(nextPoints),
    };
  });
  return { next, closedCount };
}

export interface DailyAttendanceRow {
  employee: Employee;
  status: 'Present' | 'Absent';
  record: AttendanceRecord | null;
  onDuty: boolean;
  autoCheckedOut: boolean;
  markedAbsentAutoCheckout: boolean;
}

export function deriveDailyAttendance(
  employees: Employee[],
  attendance: AttendanceRecord[],
  dateStr: string
): {
  rows: DailyAttendanceRow[];
  total: number;
  present: number;
  absent: number;
  onDuty: number;
  autoClosed: number;
} {
  let present = 0;
  let onDuty = 0;
  let autoClosed = 0;

  const rows: DailyAttendanceRow[] = employees.map((employee) => {
    const matches = attendance
      .filter((a) => a.employeeId === employee.id && a.date === dateStr)
      .sort((a, b) => (b.startTime || '').localeCompare(a.startTime || ''));
    const openMatch = matches.find((m) => !m.endTime);
    const record = openMatch || matches[0] || null;
    if (record) {
      const isAutoClosed = Boolean(record.autoCheckedOut);
      const isMarkedAbsent2W = Boolean(record.markedAbsentAutoCheckout);
      if (isAutoClosed) autoClosed += 1;
      if (isMarkedAbsent2W) {
        return {
          employee,
          status: 'Absent',
          record,
          onDuty: false,
          autoCheckedOut: true,
          markedAbsentAutoCheckout: true,
        };
      }
      present += 1;
      const isOnDuty = !record.endTime;
      if (isOnDuty) onDuty += 1;
      return {
        employee,
        status: 'Present',
        record,
        onDuty: isOnDuty,
        autoCheckedOut: isAutoClosed,
        markedAbsentAutoCheckout: false,
      };
    }
    return {
      employee,
      status: 'Absent',
      record: null,
      onDuty: false,
      autoCheckedOut: false,
      markedAbsentAutoCheckout: false,
    };
  });

  return {
    rows,
    total: employees.length,
    present,
    absent: Math.max(0, employees.length - present),
    onDuty,
    autoClosed,
  };
}

export const BOOTSTRAP_ADMIN_EMAIL = 'work.sayak@gmail.com';

export function inferRoleFromPosition(positionName: string, fallback: UserRole = 'employee'): UserRole {
  const norm = positionName.trim().toUpperCase();
  if (norm === 'ADMIN' || norm === 'BM' || norm.startsWith('ADMIN')) return 'admin';
  if (norm.startsWith('WH') || norm.includes('WAREHOUSE') || norm.includes('DISPATCH')) return 'warehouse';
  if (norm.startsWith('ASO')) return 'aso';
  if (norm.startsWith('CSE')) return 'cse';
  return fallback;
}

export function resolveUserRole(
  email: string | null | undefined,
  employees: Pick<Employee, 'id' | 'email' | 'role' | 'positionName' | 'active'>[],
  adminEmail = BOOTSTRAP_ADMIN_EMAIL
): { role: UserRole; employeeId: string | null; authorized: boolean } {
  const cleanEmail = (email || '').trim().toLowerCase();
  if (!cleanEmail) {
    return { role: 'employee', employeeId: null, authorized: false };
  }
  if (cleanEmail === adminEmail.trim().toLowerCase()) {
    const matchAdmin = employees.find((e) => e.email.trim().toLowerCase() === cleanEmail);
    return { role: 'admin', employeeId: matchAdmin?.id || null, authorized: true };
  }
  const matched = employees.find((e) => e.active && e.email.trim().toLowerCase() === cleanEmail);
  if (!matched) {
    return { role: 'employee', employeeId: null, authorized: false };
  }
  const role: UserRole =
    matched.role && matched.role !== 'employee'
      ? matched.role
      : inferRoleFromPosition(matched.positionName, 'employee');
  return { role, employeeId: matched.id, authorized: true };
}

export function canAccessAdminView(role: UserRole, viewId: string): boolean {
  if (role === 'admin') return true;
  if (role === 'warehouse') {
    return (
      viewId === 'home' ||
      viewId === 'product' ||
      viewId.startsWith('stock-') ||
      viewId === 'order' ||
      viewId === 'confirmed-order' ||
      viewId === 'partial-order' ||
      viewId === 'loading-order' ||
      viewId === 'loaded-order' ||
      viewId === 'all-orders'
    );
  }
  if (role === 'aso') {
    return [
      'home',
      'channel-partner',
      'order',
      'confirmed-order',
      'partial-order',
      'all-orders',
      'visit-plan',
      'visit-details',
      'attendance-details',
      'new-partner-details',
      'qrc-connect',
    ].includes(viewId);
  }
  if (role === 'cse') {
    return ['home', 'channel-partner', 'visit-details', 'attendance-details', 'qrc-connect'].includes(viewId);
  }
  return ['home', 'channel-partner', 'order', 'all-orders', 'visit-plan', 'qrc-connect'].includes(viewId);
}

export function getDefaultRouteForRole(role: UserRole): '/' | '/field' {
  if (role === 'admin' || role === 'warehouse') return '/';
  return '/field';
}

export function getRoleLabel(role: UserRole): string {
  switch (role) {
    case 'admin':
      return 'Admin';
    case 'aso':
      return 'ASO (Area Sales Officer)';
    case 'cse':
      return 'CSE (Civil Site Engineer)';
    case 'warehouse':
      return 'Warehouse & Dispatch';
    default:
      return 'Field Staff';
  }
}

export const ROLE_ACCESS_PROFILES: {
  role: UserRole;
  title: string;
  defaultLanding: string;
  capabilities: string;
}[] = [
  {
    role: 'admin',
    title: 'Admin',
    defaultLanding: 'Desktop Portal (/)',
    capabilities: 'Full access to Master, Stock, Orders, Reports, Branding, and Role Permissions.',
  },
  {
    role: 'aso',
    title: 'ASO',
    defaultLanding: 'Mobile Field App (/field)',
    capabilities: 'Attendance, visit plan, check-in, order booking, onboarding, expenses, QRC tickets.',
  },
  {
    role: 'cse',
    title: 'CSE',
    defaultLanding: 'Mobile Field App (/field)',
    capabilities: 'Attendance, site check-ins, technical QRC ticket resolution, and dealer directory.',
  },
  {
    role: 'warehouse',
    title: 'Warehouse',
    defaultLanding: 'Dispatch Desk (/)',
    capabilities: 'South & North stock levels (TMT + Superlinks), order confirm, partial loading, billing.',
  },
];
