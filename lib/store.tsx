'use client';

import React, { createContext, useCallback, useContext, useEffect, useMemo, useRef, useState } from 'react';
import {
  onAuthStateChanged,
  sendPasswordResetEmail,
  signInWithEmailAndPassword,
  signInWithPopup,
  signOut,
  User,
} from 'firebase/auth';
import {
  collection,
  doc,
  getDoc,
  getDocs,
  limit,
  query,
  serverTimestamp,
  setDoc,
} from 'firebase/firestore';
import { auth, db, googleProvider } from './firebase';
import {
  autoCheckoutStaleAttendance,
  getIstDateStr,
  msUntilNextIstMidnight,
  resolveUserRole,
} from './domain';
import { handleFirestoreError, OperationType } from './firestore-errors';
import { DEFAULT_SEED_DATA } from './seed-data';
import { AppDataState, BrandingConfig, ChannelPartner, Employee, QrcTicket, UserRole } from './types';

const LOCAL_STORAGE_KEY = 'interface_3_workspace_v1';
const DEVICE_ID_KEY = 'interface_3_device_id';
const PILOT_POLL_INTERVAL_MS = 4000;

export interface PilotSessionUser {
  email: string;
  name: string;
  role: UserRole;
  warehouseId?: string;
  hasBoundDevice?: boolean;
  boundDeviceLabel?: string;
  boundAt?: string;
}

function getOrCreateClientDeviceInfo(): { deviceId: string; deviceLabel: string } {
  if (typeof window === 'undefined') {
    return { deviceId: 'server-side', deviceLabel: 'Server' };
  }
  let deviceId = '';
  try {
    deviceId = window.localStorage.getItem(DEVICE_ID_KEY) || '';
    if (!deviceId || deviceId.length < 8) {
      deviceId =
        typeof crypto !== 'undefined' && typeof crypto.randomUUID === 'function'
          ? crypto.randomUUID()
          : `dev-${Date.now().toString(36)}-${Math.random().toString(36).slice(2, 10)}`;
      window.localStorage.setItem(DEVICE_ID_KEY, deviceId);
    }
  } catch {
    deviceId = `dev-mem-${Math.random().toString(36).slice(2, 12)}`;
  }
  const ua = navigator.userAgent || '';
  const browser = /Edg\//.test(ua)
    ? 'Edge'
    : /Chrome\//.test(ua)
      ? 'Chrome'
      : /Firefox\//.test(ua)
        ? 'Firefox'
        : /Safari\//.test(ua)
          ? 'Safari'
          : 'Browser';
  const os = /Android/i.test(ua)
    ? 'Android'
    : /iPhone|iPad|iPod/i.test(ua)
      ? 'iOS'
      : /Windows/i.test(ua)
        ? 'Windows'
        : /Mac OS X/i.test(ua)
          ? 'macOS'
          : /Linux/i.test(ua)
            ? 'Linux'
            : 'Device';
  return { deviceId, deviceLabel: `${browser} on ${os}` };
}

export type SyncStatus = 'live' | 'syncing' | 'local';

interface AppContextValue {
  data: AppDataState;
  todayIst: string;
  user: User | null;
  pilotUser: PilotSessionUser | null;
  pilotToken: string | null;
  activeUserEmail: string;
  authReady: boolean;
  authAuthorized: boolean;
  currentRole: UserRole;
  currentWarehouseId: string | null;
  currentEmployee: Employee | null;
  sessionNotice: string | null;
  clearSessionNotice: () => void;
  isSyncing: boolean;
  syncStatus: SyncStatus;
  cloudConnected: boolean;
  lastSyncedAt: string | null;
  activeEmployeeId: string;
  setActiveEmployeeId: (id: string) => void;
  updateState: (updater: (prev: AppDataState) => AppDataState, options?: { syncSlice?: string }) => void;
  updateBranding: (next: BrandingConfig) => Promise<void>;
  submitPublicQrcTicket: (ticket: QrcTicket) => Promise<'cloud' | 'local'>;
  lookupPublicPartner: (code: string) => Promise<ChannelPartner | null>;
  refreshWorkspace: () => Promise<void>;
  clearOperationalData: () => Promise<void>;
  seedCloudWorkspace: () => Promise<void>;
  resetDemoData: () => void;
  signInGoogle: () => Promise<void>;
  signInEmailPassword: (email: string, password: string) => Promise<void>;
  claimPilotAdmin: (email: string, password: string, name?: string) => Promise<void>;
  sendPasswordReset: (email: string) => Promise<void>;
  logOutUser: () => Promise<void>;
  getConfigValue: (key: string, fallback: string) => string;
  getEffectiveBaseUrl: () => string;
}

const AppContext = createContext<AppContextValue | null>(null);

export function useAppData(): AppContextValue {
  const ctx = useContext(AppContext);
  if (!ctx) throw new Error('useAppData must be used inside AppProvider');
  return ctx;
}

function mergeWithDefaults(partial: Partial<AppDataState>, todayIst: string): AppDataState {
  const merged: AppDataState = {
    ...DEFAULT_SEED_DATA,
    ...partial,
    branding: {
      ...DEFAULT_SEED_DATA.branding,
      ...(partial.branding || {}),
    },
  };
  merged.attendance = autoCheckoutStaleAttendance(merged.attendance || [], todayIst).next;
  return merged;
}

function saveLocalCache(state: AppDataState) {
  try {
    window.localStorage.setItem(LOCAL_STORAGE_KEY, JSON.stringify(state));
  } catch {
    // ignore storage quota overflow
  }
}

export function AppProvider({ children }: { children: React.ReactNode }) {
  const [todayIst, setTodayIst] = useState<string>(() => getIstDateStr());
  const [data, setData] = useState<AppDataState>(() =>
    mergeWithDefaults(DEFAULT_SEED_DATA, getIstDateStr())
  );
  const [user, setUser] = useState<User | null>(null);
  const [pilotUser, setPilotUser] = useState<PilotSessionUser | null>(null);
  const [pilotToken, setPilotToken] = useState<string | null>(null);
  const [authReady, setAuthReady] = useState(false);
  const [isSyncing, setIsSyncing] = useState(false);
  const [cloudConnected, setCloudConnected] = useState(false);
  const [serverLive, setServerLive] = useState(false);
  const [lastSyncedAt, setLastSyncedAt] = useState<string | null>(null);
  const [sessionNotice, setSessionNotice] = useState<string | null>(null);
  const [activeEmployeeId, setActiveEmployeeId] = useState('emp-11'); // Default field rep preview: Pinaki Roy
  const [hydrated, setHydrated] = useState(false);

  const syncTimerRef = useRef<ReturnType<typeof setTimeout> | null>(null);
  const serverVersionRef = useRef<number>(0);
  const editSeqRef = useRef<number>(0);
  const pushInFlightRef = useRef<boolean>(false);
  const pendingPushRef = useRef<AppDataState | null>(null);
  const pilotTokenRef = useRef<string | null>(null);

  useEffect(() => {
    pilotTokenRef.current = pilotToken;
  }, [pilotToken]);

  // Apply dynamic CSS branding tokens to document root
  useEffect(() => {
    const root = document.documentElement;
    root.style.setProperty('--brand-primary', data.branding.primaryColor || '#1B2464');
    root.style.setProperty('--brand-accent', data.branding.accentColor || '#EBA321');
    document.title = `${data.branding.appName || 'iNTERFACE 3.0'} — ${data.branding.companyName}`;
  }, [data.branding.primaryColor, data.branding.accentColor, data.branding.appName, data.branding.companyName]);

  // Schedule automatic 12:00 AM IST rollover & auto check-out for open shifts
  useEffect(() => {
    const ms = msUntilNextIstMidnight();
    const timer = window.setTimeout(() => {
      const nextDate = getIstDateStr();
      setTodayIst(nextDate);
      setData((prev) => {
        const autoClosed = autoCheckoutStaleAttendance(prev.attendance, nextDate);
        if (autoClosed.closedCount === 0) return prev;
        const next = { ...prev, attendance: autoClosed.next };
        saveLocalCache(next);
        return next;
      });
    }, ms);
    return () => window.clearTimeout(timer);
  }, [todayIst]);

  // Hydrate from localStorage asynchronously on client mount so offline drafts & local edits persist cleanly
  useEffect(() => {
    const timer = window.setTimeout(() => {
      try {
        const saved = window.localStorage.getItem(LOCAL_STORAGE_KEY);
        if (saved) {
          const parsed = JSON.parse(saved) as Partial<AppDataState>;
          setData(mergeWithDefaults(parsed, getIstDateStr()));
        }
      } catch {
        // ignore corrupted local cache
      }
      setHydrated(true);
    }, 0);
    return () => window.clearTimeout(timer);
  }, []);

  // Load public branding from server API first (works without login on Login & QR pages), then optional Firestore fallback
  useEffect(() => {
    if (typeof window === 'undefined') return;
    let active = true;
    fetch('/api/workspace/public-branding', { cache: 'no-store' })
      .then((res) => (res.ok ? res.json() : null))
      .then((body: { branding?: Partial<BrandingConfig> } | null) => {
        if (active && body?.branding) {
          setData((prev) => ({
            ...prev,
            branding: { ...prev.branding, ...body.branding },
          }));
        }
      })
      .catch(() => {
        getDoc(doc(db, 'publicBranding', 'active'))
          .then((snap) => {
            if (active && snap.exists()) {
              const remoteBrand = snap.data() as Partial<BrandingConfig>;
              setData((prev) => ({
                ...prev,
                branding: { ...prev.branding, ...remoteBrand },
              }));
            }
          })
          .catch(() => {
            // Silent fallback to defaults
          });
      });
    return () => {
      active = false;
    };
  }, []);

  // Firebase Auth listener
  useEffect(() => {
    const unsubscribe = onAuthStateChanged(auth, (nextUser) => {
      setUser(nextUser);
      if (!nextUser) setCloudConnected(false);
      setAuthReady(true);
    });
    return unsubscribe;
  }, []);

  // Shared server workspace fetch (used on Pilot login, polling, and Refresh button)
  const fetchServerWorkspace = useCallback(async (tokenOverride?: string, force = false) => {
    const token = tokenOverride || pilotTokenRef.current;
    if (!token) return;
    if (!force && (pushInFlightRef.current || pendingPushRef.current)) return;

    const seqAtStart = editSeqRef.current;
    try {
      const res = await fetch('/api/workspace', {
        headers: { Authorization: `Bearer ${token}` },
        cache: 'no-store',
      });
      if (!res.ok) {
        if (res.status === 401) {
          setServerLive(false);
          setPilotToken(null);
          setPilotUser(null);
          serverVersionRef.current = 0;
          setSessionNotice('Your session has expired or this device was revoked by Admin. Please sign in again.');
        }
        return;
      }
      const body = (await res.json()) as {
        version: number;
        todayIst?: string;
        updatedAt?: string;
        data: AppDataState;
      };
      if (body.todayIst) setTodayIst(body.todayIst);
      setServerLive(true);
      setLastSyncedAt(body.updatedAt || new Date().toISOString());

      // Avoid overwriting local optimistic changes that occurred while GET was in flight
      if (!force && editSeqRef.current !== seqAtStart) return;
      if (force || body.version > serverVersionRef.current) {
        serverVersionRef.current = body.version;
        const normalized = mergeWithDefaults(body.data, body.todayIst || getIstDateStr());
        setData(normalized);
        saveLocalCache(normalized);
      }
    } catch {
      setServerLive(false);
    }
  }, []);

  // Push local mutations to server workspace (debounced, serialized, non-clobbering)
  const flushServerPush = useCallback(async () => {
    const token = pilotTokenRef.current;
    if (!token || pushInFlightRef.current || !pendingPushRef.current) return;

    pushInFlightRef.current = true;
    setIsSyncing(true);
    try {
      while (pendingPushRef.current && pilotTokenRef.current) {
        const snapshotToSend = pendingPushRef.current;
        const seqAtSend = editSeqRef.current;
        pendingPushRef.current = null;

        const res = await fetch('/api/workspace', {
          method: 'PUT',
          headers: {
            'Content-Type': 'application/json',
            Authorization: `Bearer ${pilotTokenRef.current}`,
          },
          body: JSON.stringify({
            state: snapshotToSend,
            baseVersion: serverVersionRef.current,
          }),
        });
        if (res.ok) {
          const body = (await res.json()) as {
            version: number;
            todayIst?: string;
            updatedAt?: string;
            data: AppDataState;
          };
          serverVersionRef.current = body.version;
          if (body.todayIst) setTodayIst(body.todayIst);
          setServerLive(true);
          setLastSyncedAt(body.updatedAt || new Date().toISOString());
          if (editSeqRef.current === seqAtSend && !pendingPushRef.current) {
            const normalized = mergeWithDefaults(body.data, body.todayIst || getIstDateStr());
            setData(normalized);
            saveLocalCache(normalized);
          }
        } else {
          if (res.status === 401) {
            setPilotToken(null);
            setPilotUser(null);
            serverVersionRef.current = 0;
            setSessionNotice('Your session has expired or this device was revoked by Admin. Please sign in again.');
          }
          setServerLive(false);
          break;
        }
      }
    } catch {
      setServerLive(false);
    } finally {
      pushInFlightRef.current = false;
      setIsSyncing(false);
    }
  }, []);

  // Initial load + 4s live polling when signed in with Pilot Login
  useEffect(() => {
    if (!pilotToken) {
      serverVersionRef.current = 0;
      return;
    }
    let active = true;
    const kick = window.setTimeout(() => {
      if (active) void fetchServerWorkspace(pilotToken, true);
    }, 0);

    const interval = window.setInterval(() => {
      if (active && typeof document !== 'undefined' && document.visibilityState === 'visible') {
        void fetchServerWorkspace(pilotToken, false);
      }
    }, PILOT_POLL_INTERVAL_MS);

    const onFocus = () => {
      if (active) void fetchServerWorkspace(pilotToken, false);
    };
    window.addEventListener('focus', onFocus);

    return () => {
      active = false;
      window.clearTimeout(kick);
      window.clearInterval(interval);
      window.removeEventListener('focus', onFocus);
    };
  }, [pilotToken, fetchServerWorkspace]);

  // Fetch workspace slices + public QRC tickets when authenticated via Firebase
  useEffect(() => {
    if (!authReady || !user) return;
    let cancelled = false;
    const loadCloud = async () => {
      setIsSyncing(true);
      try {
        const sliceSnap = await getDoc(doc(db, 'workspace', 'main'));
        const qrcQuery = query(collection(db, 'qrcTickets'), limit(200));
        const qrcSnap = await getDocs(qrcQuery);
        if (cancelled) return;

        const remoteTickets: QrcTicket[] = qrcSnap.docs.map((d) => ({
          id: d.id,
          ...(d.data() as Omit<QrcTicket, 'id'>),
        }));

        if (sliceSnap.exists()) {
          const payload = (sliceSnap.data().payload || {}) as Partial<AppDataState>;
          setData((prev) => {
            const merged = mergeWithDefaults(
              {
                ...prev,
                ...payload,
                qrcTickets: remoteTickets.length > 0 ? remoteTickets : payload.qrcTickets || prev.qrcTickets,
              },
              getIstDateStr()
            );
            saveLocalCache(merged);
            return merged;
          });
        } else if (remoteTickets.length > 0) {
          setData((prev) => ({ ...prev, qrcTickets: remoteTickets }));
        }
        setCloudConnected(true);
        setLastSyncedAt(new Date().toISOString());
      } catch (err) {
        console.warn('Cloud sync fallback active:', err);
        setCloudConnected(false);
      } finally {
        if (!cancelled) setIsSyncing(false);
      }
    };
    void loadCloud();
    return () => {
      cancelled = true;
    };
  }, [authReady, user]);

  // Derive role & employee match from authenticated Firebase user or in-memory pilot session
  const firebaseEmail = user?.email || '';
  const activeUserEmail = firebaseEmail || pilotUser?.email || '';
  const resolvedAuth = useMemo(() => {
    if (firebaseEmail) {
      return resolveUserRole(firebaseEmail, data.employees);
    }
    if (pilotUser) {
      const matched = data.employees.find(
        (e) => e.active && e.email.trim().toLowerCase() === pilotUser.email.trim().toLowerCase()
      );
      return {
        role: pilotUser.role,
        employeeId: matched?.id || null,
        authorized: true,
      };
    }
    return { role: 'employee' as UserRole, employeeId: null, authorized: false };
  }, [firebaseEmail, pilotUser, data.employees]);
  const currentRole: UserRole = resolvedAuth.role;
  const authAuthorized = resolvedAuth.authorized;
  const currentEmployee = useMemo(
    () =>
      resolvedAuth.employeeId
        ? data.employees.find((e) => e.id === resolvedAuth.employeeId) || null
        : null,
    [data.employees, resolvedAuth.employeeId]
  );
  const currentWarehouseId = useMemo(
    () => (currentRole === 'warehouse' ? pilotUser?.warehouseId || currentEmployee?.assignedWarehouseId || null : null),
    [currentRole, pilotUser?.warehouseId, currentEmployee?.assignedWarehouseId]
  );
  const clearSessionNotice = useCallback(() => setSessionNotice(null), []);
  const effectiveActiveEmployeeId =
    currentRole === 'admin' || !currentEmployee ? activeEmployeeId : currentEmployee.id;

  // Persist to localStorage & sync to server workspace (Pilot) or Firestore (Firebase)
  const persistToCloudDebounced = useCallback(
    (nextState: AppDataState) => {
      if (!hydrated) return;
      saveLocalCache(nextState);

      if (pilotTokenRef.current) {
        editSeqRef.current += 1;
        pendingPushRef.current = nextState;
        if (syncTimerRef.current) clearTimeout(syncTimerRef.current);
        syncTimerRef.current = setTimeout(() => {
          void flushServerPush();
        }, 250);
        return;
      }

      if (!user || !authAuthorized) return;

      if (syncTimerRef.current) clearTimeout(syncTimerRef.current);
      syncTimerRef.current = setTimeout(async () => {
        try {
          await setDoc(doc(db, 'workspace', 'main'), {
            slice: 'main',
            payload: {
              ...nextState,
              attendance: nextState.attendance.slice(0, 100).map((a) => ({
                ...a,
                startOdoImage: '',
                endOdoImage: '',
              })),
              expenses: nextState.expenses.slice(0, 150).map((e) => ({
                ...e,
                receiptImage: '',
              })),
            },
            updatedBy: user.uid,
            updatedAt: serverTimestamp(),
          });
          setLastSyncedAt(new Date().toISOString());
        } catch (err) {
          handleFirestoreError(err, OperationType.WRITE, 'workspace/main');
        }
      }, 1200);
    },
    [hydrated, user, authAuthorized, flushServerPush]
  );

  const updateState = useCallback(
    (updater: (prev: AppDataState) => AppDataState) => {
      setData((prev) => {
        const next = updater(prev);
        persistToCloudDebounced(next);
        return next;
      });
    },
    [persistToCloudDebounced]
  );

  const updateBranding = useCallback(
    async (next: BrandingConfig) => {
      updateState((prev) => ({ ...prev, branding: next }));
      if (user && authAuthorized) {
        try {
          await setDoc(doc(db, 'publicBranding', 'active'), next);
        } catch (err) {
          handleFirestoreError(err, OperationType.WRITE, 'publicBranding/active');
        }
      }
    },
    [updateState, user, authAuthorized]
  );

  const lookupPublicPartner = useCallback(
    async (code: string): Promise<ChannelPartner | null> => {
      const normalized = code.trim().toLowerCase();
      // 1. Server shared workspace lookup (login-free, always reflects live partner list)
      try {
        const res = await fetch(`/api/workspace/public-partner/${encodeURIComponent(code.trim())}`, {
          cache: 'no-store',
        });
        if (res.ok) {
          const body = (await res.json()) as { partner?: ChannelPartner };
          if (body.partner) return body.partner;
        }
      } catch {
        // Proceed to Firestore / local fallback
      }
      // 2. Firestore public partner lookup
      try {
        const snap = await getDoc(doc(db, 'publicPartners', code.trim()));
        if (snap.exists()) {
          const p = snap.data() as Record<string, unknown>;
          return {
            id: String(p.partnerId || code),
            code: String(p.code || code),
            name: String(p.name || ''),
            typeId: 'pt-1',
            typeName: 'Dealer',
            category: 'Verified',
            assignedEmployeeIds: Array.isArray(p.assignedEmployeeIds) ? (p.assignedEmployeeIds as string[]) : [],
            assignedLabels: Array.isArray(p.assignedToNames) ? (p.assignedToNames as string[]) : [],
            proprietorName: '',
            phone: String(p.phone || ''),
            altPhone: '',
            districtId: '',
            districtName: String(p.districtName || ''),
            block: String(p.block || ''),
            address: '',
            city: '',
            pinCode: '',
            landmark: '',
            addedOn: '',
            addedBy: '',
          };
        }
      } catch {
        // Fallback to local state / seed
      }
      const localMatch = data.channelPartners.find((cp) => cp.code.trim().toLowerCase() === normalized);
      return localMatch || null;
    },
    [data.channelPartners]
  );

  const submitPublicQrcTicket = useCallback(
    async (ticket: QrcTicket): Promise<'cloud' | 'local'> => {
      // 1. Persist directly into shared server workspace so Admin & Field Rep see it on ALL devices
      try {
        const res = await fetch('/api/workspace/public-qrc', {
          method: 'POST',
          headers: { 'Content-Type': 'application/json' },
          body: JSON.stringify({
            name: ticket.name,
            contactNo: ticket.contactNo,
            serviceType: ticket.serviceType,
            serviceRequired: ticket.serviceRequired,
            partnerCode: ticket.partnerCode,
          }),
        });
        if (res.ok) {
          const body = (await res.json()) as { ticket?: QrcTicket };
          const savedTicket = body.ticket || ticket;
          setData((prev) => {
            const next = { ...prev, qrcTickets: [savedTicket, ...prev.qrcTickets] };
            saveLocalCache(next);
            return next;
          });
          return 'cloud';
        }
        if (res.status === 400 || res.status === 404 || res.status === 429) {
          const errBody = (await res.json().catch(() => ({}))) as { error?: string };
          throw new Error(errBody.error || 'Could not submit request.');
        }
      } catch (err) {
        if (err instanceof Error && !err.message.toLowerCase().includes('fetch')) {
          throw err;
        }
      }

      // 2. Fallback to Firestore + local state
      updateState((prev) => ({
        ...prev,
        qrcTickets: [ticket, ...prev.qrcTickets],
      }));
      try {
        await setDoc(doc(db, 'qrcTickets', ticket.id), {
          ticketNo: ticket.ticketNo,
          date: ticket.date,
          createdAtIso: ticket.createdAtIso,
          daysOpen: ticket.daysOpen,
          status: 'OPEN',
          name: ticket.name.slice(0, 120),
          contactNo: ticket.contactNo,
          serviceType: ticket.serviceType.slice(0, 100),
          serviceRequired: ticket.serviceRequired.slice(0, 1000),
          partnerId: ticket.partnerId,
          partnerCode: ticket.partnerCode.slice(0, 40),
          dealerName: ticket.dealerName.slice(0, 160),
          dealerPhone: ticket.dealerPhone.slice(0, 20),
          dealerBlock: ticket.dealerBlock.slice(0, 100),
          districtName: ticket.districtName.slice(0, 100),
          assignedEmployeeIds: ticket.assignedEmployeeIds.slice(0, 20),
          assignedToNames: ticket.assignedToNames.slice(0, 20),
          contactDate: '',
          modeOfService: '',
          notes: '',
        });
        return 'cloud';
      } catch {
        return 'local';
      }
    },
    [updateState]
  );

  const refreshWorkspace = useCallback(async () => {
    if (pilotTokenRef.current) {
      setIsSyncing(true);
      await fetchServerWorkspace(pilotTokenRef.current, true);
      setIsSyncing(false);
      return;
    }
    setTodayIst(getIstDateStr());
    setData((prev) => {
      const autoClosed = autoCheckoutStaleAttendance(prev.attendance, getIstDateStr());
      return autoClosed.closedCount > 0 ? { ...prev, attendance: autoClosed.next } : prev;
    });
  }, [fetchServerWorkspace]);

  const clearOperationalData = useCallback(async () => {
    const cleanLocal = (prev: AppDataState): AppDataState => ({
      ...prev,
      orders: [],
      attendance: [],
      visits: [],
      expenses: [],
      qrcTickets: [],
      visitPlans: [],
      employees: prev.employees.map((e) => ({
        ...e,
        todayStatus: 'Absent',
        lastPingLat: undefined,
        lastPingLng: undefined,
        lastPingTime: undefined,
        lastPingDate: undefined,
        locationSource: undefined,
      })),
    });

    if (pilotTokenRef.current && currentRole === 'admin') {
      setIsSyncing(true);
      try {
        const res = await fetch('/api/workspace/admin-action', {
          method: 'POST',
          headers: {
            'Content-Type': 'application/json',
            Authorization: `Bearer ${pilotTokenRef.current}`,
          },
          body: JSON.stringify({ action: 'clear-operational' }),
        });
        if (res.ok) {
          const body = (await res.json()) as { version: number; data: AppDataState; updatedAt?: string };
          serverVersionRef.current = body.version;
          const normalized = mergeWithDefaults(body.data, getIstDateStr());
          setData(normalized);
          saveLocalCache(normalized);
          setLastSyncedAt(body.updatedAt || new Date().toISOString());
          return;
        }
      } finally {
        setIsSyncing(false);
      }
    }
    updateState(cleanLocal);
  }, [currentRole, updateState]);

  const seedCloudWorkspace = useCallback(async () => {
    if (pilotTokenRef.current && currentRole === 'admin') {
      setIsSyncing(true);
      try {
        const res = await fetch('/api/workspace/admin-action', {
          method: 'POST',
          headers: {
            'Content-Type': 'application/json',
            Authorization: `Bearer ${pilotTokenRef.current}`,
          },
          body: JSON.stringify({ action: 'reset-seed' }),
        });
        if (res.ok) {
          const body = (await res.json()) as { version: number; data: AppDataState; updatedAt?: string };
          serverVersionRef.current = body.version;
          const normalized = mergeWithDefaults(body.data, getIstDateStr());
          setData(normalized);
          saveLocalCache(normalized);
          setLastSyncedAt(body.updatedAt || new Date().toISOString());
          return;
        }
      } finally {
        setIsSyncing(false);
      }
    }

    const seeded = mergeWithDefaults(DEFAULT_SEED_DATA, getIstDateStr());
    setData(seeded);
    saveLocalCache(seeded);
    if (!user || !authAuthorized) return;
    setIsSyncing(true);
    try {
      await setDoc(doc(db, 'publicBranding', 'active'), seeded.branding);
      await setDoc(doc(db, 'workspace', 'main'), {
        slice: 'main',
        payload: seeded,
        updatedBy: user.uid,
        updatedAt: serverTimestamp(),
      });
      for (const cp of seeded.channelPartners.slice(0, 10)) {
        await setDoc(doc(db, 'publicPartners', cp.code), {
          partnerId: cp.id,
          code: cp.code,
          name: cp.name,
          phone: cp.phone,
          block: cp.block,
          districtName: cp.districtName,
          assignedEmployeeIds: cp.assignedEmployeeIds,
          assignedToNames: cp.assignedLabels.map((l) => l.replace(/^.*\((.*)\)$/, '$1')),
        });
      }
      setCloudConnected(true);
    } catch (err) {
      handleFirestoreError(err, OperationType.WRITE, 'workspace/main');
    } finally {
      setIsSyncing(false);
    }
  }, [user, authAuthorized, currentRole]);

  const resetDemoData = useCallback(() => {
    const seeded = mergeWithDefaults(DEFAULT_SEED_DATA, getIstDateStr());
    setData(seeded);
    saveLocalCache(seeded);
  }, []);

  const formatAuthError = (err: unknown): string => {
    const code = (err as { code?: string })?.code || '';
    switch (code) {
      case 'auth/invalid-credential':
      case 'auth/wrong-password':
      case 'auth/user-not-found':
        return 'Invalid email or password. Confirm this account exists in Firebase Authentication.';
      case 'auth/invalid-email':
        return 'Enter a valid email address.';
      case 'auth/operation-not-allowed':
        return 'Email/Password sign-in is not enabled yet. Enable it in Firebase Console → Authentication → Sign-in method.';
      case 'auth/too-many-requests':
        return 'Too many failed attempts. Wait a few minutes or reset your password.';
      case 'auth/popup-closed-by-user':
      case 'auth/cancelled-popup-request':
        return 'Sign-in window was closed before completing login.';
      case 'auth/unauthorized-domain':
        return 'This domain is not authorized in Firebase Auth. Add it under Authentication → Settings → Authorized domains.';
      default:
        return err instanceof Error ? err.message : 'Authentication failed. Please try again.';
    }
  };

  const signInGoogle = useCallback(async () => {
    try {
      await signInWithPopup(auth, googleProvider);
    } catch (err) {
      throw new Error(formatAuthError(err));
    }
  }, []);

  const signInEmailPassword = useCallback(async (email: string, password: string) => {
    const cleanEmail = email.trim();
    const deviceInfo = getOrCreateClientDeviceInfo();
    setSessionNotice(null);
    let pilotNetworkError = false;
    try {
      const res = await fetch('/api/pilot-auth/login', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({
          email: cleanEmail,
          password,
          deviceId: deviceInfo.deviceId,
          deviceLabel: deviceInfo.deviceLabel,
        }),
      });
      if (res.ok) {
        const body = (await res.json()) as { token: string; user: PilotSessionUser };
        setPilotToken(body.token);
        setPilotUser(body.user);
        return;
      }
      if (res.status === 403 || res.status === 400) {
        const errBody = (await res.json().catch(() => ({}))) as { error?: string };
        throw new Error(errBody.error || 'Sign-in blocked for this device.');
      }
    } catch (err) {
      if (err instanceof Error && !err.message.toLowerCase().includes('fetch')) {
        throw err;
      }
      pilotNetworkError = true;
    }
    try {
      await signInWithEmailAndPassword(auth, cleanEmail, password);
    } catch (err) {
      const code = (err as { code?: string })?.code || '';
      if (code === 'auth/operation-not-allowed' || !pilotNetworkError) {
        throw new Error('Invalid email or password.');
      }
      throw new Error(formatAuthError(err));
    }
  }, []);

  const claimPilotAdmin = useCallback(async (email: string, password: string, name?: string) => {
    const res = await fetch('/api/pilot-auth/claim', {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({ email: email.trim(), password, name }),
    });
    const body = (await res.json().catch(() => ({}))) as {
      token?: string;
      user?: PilotSessionUser;
      error?: string;
    };
    if (!res.ok || !body.token || !body.user) {
      throw new Error(body.error || 'Could not complete pilot setup.');
    }
    setPilotToken(body.token);
    setPilotUser(body.user);
  }, []);

  const sendPasswordReset = useCallback(async (email: string) => {
    try {
      await sendPasswordResetEmail(auth, email.trim());
    } catch (err) {
      throw new Error(formatAuthError(err));
    }
  }, []);

  const logOutUser = useCallback(async () => {
    setPilotToken(null);
    setPilotUser(null);
    setServerLive(false);
    serverVersionRef.current = 0;
    if (auth.currentUser) {
      await signOut(auth);
    }
  }, []);

  const getConfigValue = useCallback(
    (key: string, fallback: string) => {
      const found = data.systemConfigs.find((c) => c.key === key);
      return found ? found.value : fallback;
    },
    [data.systemConfigs]
  );

  const getEffectiveBaseUrl = useCallback(() => {
    if (data.branding.publicBaseUrl?.trim()) {
      return data.branding.publicBaseUrl.trim().replace(/\/+$/, '');
    }
    if (process.env.NEXT_PUBLIC_BASE_URL?.trim()) {
      return process.env.NEXT_PUBLIC_BASE_URL.trim().replace(/\/+$/, '');
    }
    if (typeof window !== 'undefined') {
      return window.location.origin;
    }
    return '';
  }, [data.branding.publicBaseUrl]);

  const syncStatus: SyncStatus = isSyncing
    ? 'syncing'
    : (pilotToken && serverLive) || cloudConnected
      ? 'live'
      : 'local';

  const value = useMemo(
    () => ({
      data,
      todayIst,
      user,
      pilotUser,
      pilotToken,
      activeUserEmail,
      authReady,
      authAuthorized,
      currentRole,
      currentWarehouseId,
      currentEmployee,
      sessionNotice,
      clearSessionNotice,
      isSyncing,
      syncStatus,
      cloudConnected,
      lastSyncedAt,
      activeEmployeeId: effectiveActiveEmployeeId,
      setActiveEmployeeId,
      updateState,
      updateBranding,
      submitPublicQrcTicket,
      lookupPublicPartner,
      refreshWorkspace,
      clearOperationalData,
      seedCloudWorkspace,
      resetDemoData,
      signInGoogle,
      signInEmailPassword,
      claimPilotAdmin,
      sendPasswordReset,
      logOutUser,
      getConfigValue,
      getEffectiveBaseUrl,
    }),
    [
      data,
      todayIst,
      user,
      pilotUser,
      pilotToken,
      activeUserEmail,
      authReady,
      authAuthorized,
      currentRole,
      currentWarehouseId,
      currentEmployee,
      sessionNotice,
      clearSessionNotice,
      isSyncing,
      syncStatus,
      cloudConnected,
      lastSyncedAt,
      effectiveActiveEmployeeId,
      updateState,
      updateBranding,
      submitPublicQrcTicket,
      lookupPublicPartner,
      refreshWorkspace,
      clearOperationalData,
      seedCloudWorkspace,
      resetDemoData,
      signInGoogle,
      signInEmailPassword,
      claimPilotAdmin,
      sendPasswordReset,
      logOutUser,
      getConfigValue,
      getEffectiveBaseUrl,
    ]
  );

  return <AppContext.Provider value={value}>{children}</AppContext.Provider>;
}
