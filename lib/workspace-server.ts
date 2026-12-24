import fs from 'fs';
import path from 'path';
import {
  autoCheckoutStaleAttendance,
  canCreateQrcTicketForPartner,
  getIstDateStr,
  validateIndianPhone,
} from './domain';
import { DEFAULT_SEED_DATA } from './seed-data';
import type {
  AppDataState,
  BrandingConfig,
  ChannelPartner,
  Employee,
  QrcTicket,
  UserRole,
} from './types';

interface WorkspaceStoreShape {
  version: number;
  updatedAt: string;
  data: AppDataState;
}

const DATA_DIR = path.resolve(process.cwd(), '.data');
const DATA_FILE = path.resolve(DATA_DIR, 'workspace.json');

const globalRef = globalThis as typeof globalThis & {
  __aksplWorkspaceFallback?: WorkspaceStoreShape;
};

function normalizeState(raw: Partial<AppDataState>): AppDataState {
  const merged: AppDataState = {
    ...DEFAULT_SEED_DATA,
    ...raw,
    branding: {
      ...DEFAULT_SEED_DATA.branding,
      ...(raw.branding || {}),
    },
    warehouses: Array.isArray(raw.warehouses) ? raw.warehouses : DEFAULT_SEED_DATA.warehouses,
    loadingPositions: Array.isArray(raw.loadingPositions) ? raw.loadingPositions : DEFAULT_SEED_DATA.loadingPositions,
    systemConfigs: Array.isArray(raw.systemConfigs) ? raw.systemConfigs : DEFAULT_SEED_DATA.systemConfigs,
    positions: Array.isArray(raw.positions) ? raw.positions : DEFAULT_SEED_DATA.positions,
    roleAccess: Array.isArray(raw.roleAccess) ? raw.roleAccess : DEFAULT_SEED_DATA.roleAccess,
    employees: Array.isArray(raw.employees) ? raw.employees : DEFAULT_SEED_DATA.employees,
    states: Array.isArray(raw.states) ? raw.states : DEFAULT_SEED_DATA.states,
    districts: Array.isArray(raw.districts) ? raw.districts : DEFAULT_SEED_DATA.districts,
    partnerTypes: Array.isArray(raw.partnerTypes) ? raw.partnerTypes : DEFAULT_SEED_DATA.partnerTypes,
    channelPartners: Array.isArray(raw.channelPartners) ? raw.channelPartners : DEFAULT_SEED_DATA.channelPartners,
    holidays: Array.isArray(raw.holidays) ? raw.holidays : DEFAULT_SEED_DATA.holidays,
    notices: Array.isArray(raw.notices) ? raw.notices : DEFAULT_SEED_DATA.notices,
    expenseTypes: Array.isArray(raw.expenseTypes) ? raw.expenseTypes : DEFAULT_SEED_DATA.expenseTypes,
    productTypes: Array.isArray(raw.productTypes) ? raw.productTypes : DEFAULT_SEED_DATA.productTypes,
    products: Array.isArray(raw.products) ? raw.products : DEFAULT_SEED_DATA.products,
    warehouseStocks: Array.isArray(raw.warehouseStocks) ? raw.warehouseStocks : DEFAULT_SEED_DATA.warehouseStocks,
    orders: Array.isArray(raw.orders) ? raw.orders : DEFAULT_SEED_DATA.orders,
    visitPurposes: Array.isArray(raw.visitPurposes) ? raw.visitPurposes : DEFAULT_SEED_DATA.visitPurposes,
    visitPlans: Array.isArray(raw.visitPlans) ? raw.visitPlans : DEFAULT_SEED_DATA.visitPlans,
    attendance: Array.isArray(raw.attendance) ? raw.attendance : DEFAULT_SEED_DATA.attendance,
    visits: Array.isArray(raw.visits) ? raw.visits : DEFAULT_SEED_DATA.visits,
    expenses: Array.isArray(raw.expenses) ? raw.expenses : DEFAULT_SEED_DATA.expenses,
    qrcTickets: Array.isArray(raw.qrcTickets) ? raw.qrcTickets : DEFAULT_SEED_DATA.qrcTickets,
  };
  const todayIst = getIstDateStr();
  const autoClosed = autoCheckoutStaleAttendance(merged.attendance, todayIst);
  merged.attendance = autoClosed.next;
  return merged;
}

function writeStore(next: WorkspaceStoreShape): void {
  globalRef.__aksplWorkspaceFallback = next;
  try {
    if (!fs.existsSync(DATA_DIR)) {
      fs.mkdirSync(DATA_DIR, { recursive: true });
    }
    const tmpFile = `${DATA_FILE}.tmp`;
    fs.writeFileSync(tmpFile, JSON.stringify(next), { encoding: 'utf8', mode: 0o600 });
    fs.renameSync(tmpFile, DATA_FILE);
  } catch {
    // Keep in-memory fallback updated when filesystem is read-only
  }
}

function readStore(): WorkspaceStoreShape {
  try {
    if (fs.existsSync(DATA_FILE)) {
      const raw = fs.readFileSync(DATA_FILE, 'utf8');
      const parsed = JSON.parse(raw) as Partial<WorkspaceStoreShape>;
      if (parsed && parsed.data && typeof parsed.data === 'object') {
        const normalized = normalizeState(parsed.data);
        const store: WorkspaceStoreShape = {
          version: typeof parsed.version === 'number' ? parsed.version : 1,
          updatedAt: typeof parsed.updatedAt === 'string' ? parsed.updatedAt : new Date().toISOString(),
          data: normalized,
        };
        const beforeLen = JSON.stringify(parsed.data.attendance || []).length;
        const afterLen = JSON.stringify(normalized.attendance).length;
        if (beforeLen !== afterLen) {
          store.version += 1;
          store.updatedAt = new Date().toISOString();
          writeStore(store);
        }
        return store;
      }
    }
  } catch {
    // Fall through to in-memory or seed
  }
  if (!globalRef.__aksplWorkspaceFallback) {
    globalRef.__aksplWorkspaceFallback = {
      version: 1,
      updatedAt: new Date().toISOString(),
      data: normalizeState(DEFAULT_SEED_DATA),
    };
  }
  return globalRef.__aksplWorkspaceFallback;
}

function mergeArrayById<T extends { id: string }>(existing: T[], incoming: T[]): T[] {
  const map = new Map<string, T>();
  for (const item of existing) {
    if (item && typeof item.id === 'string') map.set(item.id, item);
  }
  for (const item of incoming) {
    if (item && typeof item.id === 'string') map.set(item.id, item);
  }
  // Keep incoming ordering for updated/new items first, then append any existing items not present in incoming
  const seen = new Set<string>();
  const ordered: T[] = [];
  for (const item of incoming) {
    if (item && typeof item.id === 'string' && !seen.has(item.id)) {
      ordered.push(map.get(item.id) || item);
      seen.add(item.id);
    }
  }
  for (const item of existing) {
    if (item && typeof item.id === 'string' && !seen.has(item.id)) {
      ordered.push(item);
      seen.add(item.id);
    }
  }
  return ordered;
}

export function scopeWorkspaceForSession(
  data: AppDataState,
  session: { role: UserRole; warehouseId?: string }
): AppDataState {
  if (session.role === 'warehouse' && session.warehouseId) {
    const whId = session.warehouseId;
    return {
      ...data,
      warehouses: data.warehouses.filter((w) => w.id === whId),
      warehouseStocks: data.warehouseStocks.filter((s) => s.warehouseId === whId),
      orders: data.orders.filter((o) => o.warehouseId === whId),
    };
  }
  return data;
}

export function getWorkspaceSnapshot(session?: { role: UserRole; warehouseId?: string }): {
  version: number;
  todayIst: string;
  updatedAt: string;
  data: AppDataState;
} {
  const store = readStore();
  return {
    version: store.version,
    todayIst: getIstDateStr(),
    updatedAt: store.updatedAt,
    data: session ? scopeWorkspaceForSession(store.data, session) : store.data,
  };
}

function mergeEmployeeTelemetryOnly(
  existing: Employee[],
  incoming: Employee[],
  actorEmail: string
): Employee[] {
  const cleanEmail = actorEmail.trim().toLowerCase();
  const byId = new Map<string, Employee>();
  for (const emp of incoming) {
    if (emp && typeof emp.id === 'string') byId.set(emp.id, emp);
  }
  return existing.map((emp) => {
    if (emp.email.trim().toLowerCase() !== cleanEmail) return emp;
    const upd = byId.get(emp.id);
    if (!upd) return emp;
    return {
      ...emp,
      geoLat: Number.isFinite(upd.geoLat) ? upd.geoLat : emp.geoLat,
      geoLng: Number.isFinite(upd.geoLng) ? upd.geoLng : emp.geoLng,
      todayStatus: upd.todayStatus === 'Present' ? 'Present' : 'Absent',
      lastPingLat: Number.isFinite(upd.lastPingLat) ? upd.lastPingLat : emp.lastPingLat,
      lastPingLng: Number.isFinite(upd.lastPingLng) ? upd.lastPingLng : emp.lastPingLng,
      lastPingTime: typeof upd.lastPingTime === 'string' ? upd.lastPingTime : emp.lastPingTime,
      lastPingDate: typeof upd.lastPingDate === 'string' ? upd.lastPingDate : emp.lastPingDate,
      locationSource: upd.locationSource === 'gps' || upd.locationSource === 'approx' ? upd.locationSource : emp.locationSource,
    };
  });
}

export function saveWorkspaceForUser(input: {
  role: UserRole;
  email: string;
  warehouseId?: string;
  state: Partial<AppDataState>;
  baseVersion?: number;
}): { version: number; todayIst: string; updatedAt: string; data: AppDataState } {
  const current = readStore();
  const incoming = input.state;
  const isStale = typeof input.baseVersion === 'number' && input.baseVersion < current.version;
  let nextData: AppDataState;

  if (input.role === 'admin') {
    const normalized = normalizeState({ ...current.data, ...incoming });
    if (isStale) {
      // Preserve operational records created concurrently by field reps or QR customers
      normalized.orders = mergeArrayById(current.data.orders, normalized.orders);
      normalized.attendance = mergeArrayById(current.data.attendance, normalized.attendance);
      normalized.visits = mergeArrayById(current.data.visits, normalized.visits);
      normalized.expenses = mergeArrayById(current.data.expenses, normalized.expenses);
      normalized.qrcTickets = mergeArrayById(current.data.qrcTickets, normalized.qrcTickets);
      normalized.visitPlans = mergeArrayById(current.data.visitPlans, normalized.visitPlans);
      normalized.channelPartners = mergeArrayById(current.data.channelPartners, normalized.channelPartners);
    }
    nextData = normalized;
  } else if (input.role === 'warehouse') {
    if (input.warehouseId) {
      const whId = input.warehouseId;
      const otherStocks = current.data.warehouseStocks.filter((s) => s.warehouseId !== whId);
      const ownExistingStocks = current.data.warehouseStocks.filter((s) => s.warehouseId === whId);
      const ownIncomingStocks = Array.isArray(incoming.warehouseStocks)
        ? incoming.warehouseStocks.filter((s) => s && s.warehouseId === whId)
        : [];

      const ownedOrderIds = new Set(
        current.data.orders.filter((o) => o.warehouseId === whId).map((o) => o.id)
      );
      const otherOrders = current.data.orders.filter((o) => o.warehouseId !== whId);
      const ownExistingOrders = current.data.orders.filter((o) => o.warehouseId === whId);
      const ownIncomingOrders = Array.isArray(incoming.orders)
        ? incoming.orders
            .filter((o) => o && ownedOrderIds.has(o.id))
            .map((o) => ({ ...o, warehouseId: whId }))
        : [];

      nextData = normalizeState({
        ...current.data,
        warehouseStocks: [...mergeArrayById(ownExistingStocks, ownIncomingStocks), ...otherStocks],
        orders: [...mergeArrayById(ownExistingOrders, ownIncomingOrders), ...otherOrders],
      });
    } else {
      nextData = normalizeState({
        ...current.data,
        warehouseStocks: Array.isArray(incoming.warehouseStocks)
          ? mergeArrayById(current.data.warehouseStocks, incoming.warehouseStocks)
          : current.data.warehouseStocks,
        orders: Array.isArray(incoming.orders)
          ? mergeArrayById(current.data.orders, incoming.orders)
          : current.data.orders,
      });
    }
  } else {
    // ASO / CSE / Field employee: safe non-destructive merge on field operational collections only
    nextData = normalizeState({
      ...current.data,
      employees: Array.isArray(incoming.employees)
        ? mergeEmployeeTelemetryOnly(current.data.employees, incoming.employees, input.email)
        : current.data.employees,
      orders: Array.isArray(incoming.orders)
        ? mergeArrayById(current.data.orders, incoming.orders)
        : current.data.orders,
      attendance: Array.isArray(incoming.attendance)
        ? mergeArrayById(current.data.attendance, incoming.attendance)
        : current.data.attendance,
      visits: Array.isArray(incoming.visits)
        ? mergeArrayById(current.data.visits, incoming.visits)
        : current.data.visits,
      expenses: Array.isArray(incoming.expenses)
        ? mergeArrayById(current.data.expenses, incoming.expenses)
        : current.data.expenses,
      visitPlans: Array.isArray(incoming.visitPlans)
        ? mergeArrayById(current.data.visitPlans, incoming.visitPlans)
        : current.data.visitPlans,
      qrcTickets: Array.isArray(incoming.qrcTickets)
        ? mergeArrayById(current.data.qrcTickets, incoming.qrcTickets)
        : current.data.qrcTickets,
      channelPartners: Array.isArray(incoming.channelPartners)
        ? (() => {
            const existingIds = new Set(current.data.channelPartners.map((c) => c.id));
            const onlyNew = incoming.channelPartners.filter(
              (c) => c && typeof c.id === 'string' && !existingIds.has(c.id)
            );
            return [...onlyNew, ...current.data.channelPartners];
          })()
        : current.data.channelPartners,
    });
  }

  const nextStore: WorkspaceStoreShape = {
    version: current.version + 1,
    updatedAt: new Date().toISOString(),
    data: nextData,
  };
  writeStore(nextStore);
  return {
    version: nextStore.version,
    todayIst: getIstDateStr(),
    updatedAt: nextStore.updatedAt,
    data: scopeWorkspaceForSession(nextStore.data, { role: input.role, warehouseId: input.warehouseId }),
  };
}

export function runAdminWorkspaceAction(action: 'clear-operational' | 'reset-seed') {
  const current = readStore();
  let nextData: AppDataState;
  if (action === 'clear-operational') {
    nextData = {
      ...current.data,
      orders: [],
      attendance: [],
      visits: [],
      expenses: [],
      qrcTickets: [],
      visitPlans: [],
      employees: current.data.employees.map((e) => ({
        ...e,
        todayStatus: 'Absent',
        lastPingLat: undefined,
        lastPingLng: undefined,
        lastPingTime: undefined,
        lastPingDate: undefined,
        locationSource: undefined,
      })),
    };
  } else {
    nextData = normalizeState(DEFAULT_SEED_DATA);
  }
  const nextStore: WorkspaceStoreShape = {
    version: current.version + 1,
    updatedAt: new Date().toISOString(),
    data: nextData,
  };
  writeStore(nextStore);
  return {
    version: nextStore.version,
    todayIst: getIstDateStr(),
    updatedAt: nextStore.updatedAt,
    data: nextStore.data,
  };
}

export function getPublicBranding(): BrandingConfig {
  return readStore().data.branding;
}

export function lookupPublicPartnerServer(code: string): ChannelPartner | null {
  const normalized = code.trim().toLowerCase();
  if (!normalized) return null;
  const match = readStore().data.channelPartners.find(
    (cp) => cp.code.trim().toLowerCase() === normalized
  );
  if (!match) return null;
  return {
    id: match.id,
    code: match.code,
    name: match.name,
    typeId: match.typeId,
    typeName: match.typeName,
    category: match.category,
    assignedEmployeeIds: match.assignedEmployeeIds,
    assignedLabels: match.assignedLabels,
    proprietorName: '',
    phone: match.phone,
    altPhone: '',
    districtId: match.districtId,
    districtName: match.districtName,
    block: match.block,
    address: '',
    city: '',
    pinCode: '',
    landmark: '',
    addedOn: '',
    addedBy: '',
  };
}

export function listPublicPartnersMinimal() {
  return readStore().data.channelPartners.map((cp) => ({
    id: cp.id,
    code: cp.code,
    name: cp.name,
    districtName: cp.districtName,
    block: cp.block,
    typeName: cp.typeName,
  }));
}

export function submitPublicQrcServer(input: {
  name: string;
  contactNo: string;
  serviceType: string;
  serviceRequired?: string;
  partnerCode: string;
}): { ok: true; ticket: QrcTicket } | { ok: false; status: number; error: string } {
  const name = (input.name || '').trim().slice(0, 120);
  const contactNo = (input.contactNo || '').trim();
  const serviceType = (input.serviceType || '').trim().slice(0, 100);
  const serviceRequired = (input.serviceRequired || '').trim().slice(0, 1000);
  const partnerCode = (input.partnerCode || '').trim();

  if (!name) return { ok: false, status: 400, error: 'Please enter your name.' };
  if (!validateIndianPhone(contactNo)) {
    return { ok: false, status: 400, error: 'Enter a valid 10-digit mobile number.' };
  }
  if (!serviceType) return { ok: false, status: 400, error: 'Select a service type.' };

  const current = readStore();
  const partner = current.data.channelPartners.find(
    (cp) => cp.code.trim().toLowerCase() === partnerCode.toLowerCase()
  );
  if (!partner) {
    return { ok: false, status: 404, error: 'Channel partner code not found.' };
  }

  const maxCfg = current.data.systemConfigs.find((c) => c.key === 'MAX_QRSCAN_OPEN');
  const maxOpen = Number(maxCfg?.value || '3');
  const check = canCreateQrcTicketForPartner(current.data.qrcTickets, partner.code, maxOpen);
  if (!check.allowed) {
    return {
      ok: false,
      status: 429,
      error: `This dealer currently has ${check.openCount} open service requests (limit: ${check.limit}).`,
    };
  }

  const ticketNo = `QRC-${Date.now().toString(36).slice(-5).toUpperCase()}`;
  const ticket: QrcTicket = {
    id: `qrc-${Date.now().toString(36)}-${Math.random().toString(36).slice(2, 5)}`,
    ticketNo,
    date: getIstDateStr(),
    createdAtIso: new Date().toISOString(),
    daysOpen: 0,
    status: 'OPEN',
    name,
    contactNo,
    serviceType,
    serviceRequired,
    partnerId: partner.id,
    partnerCode: partner.code,
    dealerName: partner.name,
    dealerPhone: partner.phone,
    dealerBlock: partner.block,
    districtName: partner.districtName,
    assignedEmployeeIds: partner.assignedEmployeeIds.slice(0, 20),
    assignedToNames: partner.assignedLabels
      .slice(0, 20)
      .map((lbl) => lbl.replace(/^.*\((.*)\)$/, '$1').trim()),
    contactDate: '',
    modeOfService: '',
    notes: '',
  };

  const nextStore: WorkspaceStoreShape = {
    version: current.version + 1,
    updatedAt: new Date().toISOString(),
    data: {
      ...current.data,
      qrcTickets: [ticket, ...current.data.qrcTickets],
    },
  };
  writeStore(nextStore);
  return { ok: true, ticket };
}
