'use client';

import React, { useEffect, useMemo, useRef, useState } from 'react';
import Link from 'next/link';
import {
  AlertTriangle,
  Calendar,
  Camera,
  CheckCircle2,
  ClipboardList,
  History,
  Home,
  LayoutDashboard,
  LogOut,
  MapPin,
  MoreHorizontal,
  Navigation,
  QrCode,
  Receipt,
  RefreshCw,
  ShoppingCart,
  Truck,
  UserPlus,
  X,
} from 'lucide-react';
import { useAppData } from '@/lib/store';
import {
  calculateRouteDistanceKm,
  checkPartnerGeofence,
  computeOrderCompletionPct,
  computeOrderTotals,
  formatIndianDate,
  getIstTimeStr,
  getRoleLabel,
  validateIndianPhone,
  VISIT_GEOFENCE_METERS,
} from '@/lib/domain';
import { ModeOfService, OrderItem, QrcTicket, VehicleType } from '@/lib/types';
import { LoginGate } from '../auth/LoginGate';
import { BrandLogo } from '../BrandLogo';
import { PWAInstallButton } from '../PWAWidgets';
import { useToast } from '../ToastProvider';

type FieldTab = 'home' | 'visits' | 'orders' | 'tickets' | 'more';

async function compressImageFile(file: File, maxDim = 640): Promise<string> {
  return new Promise((resolve, reject) => {
    const reader = new FileReader();
    reader.onload = () => {
      const img = new Image();
      img.onload = () => {
        const canvas = document.createElement('canvas');
        const scale = Math.min(1, maxDim / Math.max(img.width, img.height));
        canvas.width = Math.max(1, Math.round(img.width * scale));
        canvas.height = Math.max(1, Math.round(img.height * scale));
        const ctx = canvas.getContext('2d');
        ctx?.drawImage(img, 0, 0, canvas.width, canvas.height);
        resolve(canvas.toDataURL('image/jpeg', 0.72));
      };
      img.onerror = reject;
      img.src = String(reader.result);
    };
    reader.onerror = reject;
    reader.readAsDataURL(file);
  });
}

function getCurrentTimeStr(): string {
  return getIstTimeStr();
}

function getDeviceCoords(fallbackLat: number, fallbackLng: number): Promise<{ lat: number; lng: number; source: 'gps' | 'approx' }> {
  return new Promise((resolve) => {
    if (typeof navigator === 'undefined' || !navigator.geolocation) {
      resolve({ lat: fallbackLat, lng: fallbackLng, source: 'approx' });
      return;
    }
    navigator.geolocation.getCurrentPosition(
      (pos) => resolve({ lat: pos.coords.latitude, lng: pos.coords.longitude, source: 'gps' }),
      () => resolve({ lat: fallbackLat, lng: fallbackLng, source: 'approx' }),
      { enableHighAccuracy: true, timeout: 4500 }
    );
  });
}

export function FieldPWA() {
  const { data, todayIst, syncStatus, currentRole, logOutUser, activeEmployeeId, setActiveEmployeeId, updateState, getConfigValue } = useAppData();
  const { notify } = useToast();
  const [tab, setTab] = useState<FieldTab>('home');
  const [visitSubTab, setVisitSubTab] = useState<'checkin' | 'history' | 'plan'>('checkin');
  const [orderSubTab, setOrderSubTab] = useState<'place' | 'history'>('place');
  const [moreSection, setMoreSection] = useState<'menu' | 'partner' | 'expense' | 'notices'>('menu');
  const [liveTracking, setLiveTracking] = useState(false);
  const [liveGps, setLiveGps] = useState<{ lat: number; lng: number; accuracy?: number; checkedAt: string } | null>(null);
  const [gpsChecking, setGpsChecking] = useState(false);
  const [gpsError, setGpsError] = useState('');
  const watchIdRef = useRef<number | null>(null);
  const lastPingMsRef = useRef<number>(0);

  const employee = useMemo(
    () => data.employees.find((e) => e.id === activeEmployeeId) || data.employees[0],
    [data.employees, activeEmployeeId]
  );

  const roleAccess = useMemo(
    () => data.roleAccess.find((r) => r.positionId === employee?.positionId),
    [data.roleAccess, employee]
  );

  const canUse = (screen: string) => {
    if (!employee) return false;
    if (employee.role === 'admin' || !roleAccess) return true;
    return roleAccess.appAccess.includes(screen);
  };

  const today = todayIst;
  const todayAtt = useMemo(
    () => data.attendance.find((a) => a.employeeId === employee?.id && a.date === today) || null,
    [data.attendance, employee, today]
  );
  const recentAutoClosed = useMemo(
    () =>
      data.attendance
        .filter((a) => a.employeeId === employee?.id && a.autoCheckedOut && a.date < today)
        .sort((a, b) => b.date.localeCompare(a.date))[0] || null,
    [data.attendance, employee, today]
  );

  const refreshVisitGps = React.useCallback(async (): Promise<{ lat: number; lng: number; accuracy?: number } | null> => {
    if (typeof navigator === 'undefined' || !navigator.geolocation) {
      setGpsError('Device GPS is not supported in this browser.');
      return null;
    }
    setGpsChecking(true);
    setGpsError('');
    try {
      const coords = await new Promise<{ lat: number; lng: number; accuracy?: number }>((resolve, reject) => {
        navigator.geolocation.getCurrentPosition(
          (pos) =>
            resolve({
              lat: pos.coords.latitude,
              lng: pos.coords.longitude,
              accuracy: pos.coords.accuracy,
            }),
          (err) => reject(err),
          { enableHighAccuracy: true, timeout: 8000, maximumAge: 5000 }
        );
      });
      setLiveGps({ ...coords, checkedAt: getCurrentTimeStr() });
      return coords;
    } catch {
      setLiveGps(null);
      setGpsError('Unable to read live GPS. Allow location permission to verify the 100 m check-in zone.');
      return null;
    } finally {
      setGpsChecking(false);
    }
  }, []);

  useEffect(() => {
    if (tab !== 'visits' || visitSubTab !== 'checkin') return;
    if (typeof navigator === 'undefined' || !navigator.geolocation) return;
    let cancelled = false;
    navigator.geolocation.getCurrentPosition(
      (pos) => {
        if (cancelled) return;
        setGpsError('');
        setLiveGps({
          lat: pos.coords.latitude,
          lng: pos.coords.longitude,
          accuracy: pos.coords.accuracy,
          checkedAt: getCurrentTimeStr(),
        });
      },
      () => {
        if (cancelled) return;
        setLiveGps(null);
        setGpsError('Unable to read live GPS. Allow location permission to verify the 100 m check-in zone.');
      },
      { enableHighAccuracy: true, timeout: 8000, maximumAge: 5000 }
    );
    return () => {
      cancelled = true;
    };
  }, [tab, visitSubTab]);

  // Clean up watchPosition on unmount or shift end
  useEffect(() => {
    if (!liveTracking || !employee || !todayAtt || todayAtt.endTime) {
      if (watchIdRef.current !== null && typeof navigator !== 'undefined' && navigator.geolocation) {
        navigator.geolocation.clearWatch(watchIdRef.current);
        watchIdRef.current = null;
      }
      return;
    }
    if (typeof navigator === 'undefined' || !navigator.geolocation) {
      return;
    }
    const id = navigator.geolocation.watchPosition(
      (pos) => {
        const nowMs = Date.now();
        if (nowMs - lastPingMsRef.current < 15000) return;
        lastPingMsRef.current = nowMs;
        const timeStr = getCurrentTimeStr();
        const lat = pos.coords.latitude;
        const lng = pos.coords.longitude;
        updateState((prev) => ({
          ...prev,
          employees: prev.employees.map((e) =>
            e.id === employee.id
              ? {
                  ...e,
                  geoLat: lat,
                  geoLng: lng,
                  lastPingLat: lat,
                  lastPingLng: lng,
                  lastPingTime: timeStr,
                  lastPingDate: today,
                  locationSource: 'gps',
                  todayStatus: 'Present',
                }
              : e
          ),
          attendance: prev.attendance.map((a) => {
            if (a.id !== todayAtt.id) return a;
            const pts = [
              ...a.routePoints,
              {
                lat,
                lng,
                timestamp: timeStr,
                label: 'Live GPS Ping',
                kind: 'ping' as const,
                source: 'gps' as const,
              },
            ];
            return { ...a, routePoints: pts, gpsDistanceKm: calculateRouteDistanceKm(pts) };
          }),
        }));
      },
      () => {
        notify('Location permission denied. Enable GPS in browser settings.', 'error');
        setLiveTracking(false);
      },
      { enableHighAccuracy: true, maximumAge: 10000, timeout: 10000 }
    );
    watchIdRef.current = id;
    return () => {
      if (watchIdRef.current !== null && typeof navigator !== 'undefined' && navigator.geolocation) {
        navigator.geolocation.clearWatch(watchIdRef.current);
        watchIdRef.current = null;
      }
    };
  }, [liveTracking, employee, todayAtt, today, updateState, notify]);

  const handleShareLiveLocation = async () => {
    if (!employee) return;
    if (typeof navigator === 'undefined' || !navigator.geolocation) {
      notify('Device GPS is not supported in this browser.', 'error');
      return;
    }
    setLocBusy(true);
    try {
      const coords = await new Promise<{ lat: number; lng: number }>((resolve, reject) => {
        navigator.geolocation.getCurrentPosition(
          (pos) => resolve({ lat: pos.coords.latitude, lng: pos.coords.longitude }),
          (err) => reject(err),
          { enableHighAccuracy: true, timeout: 8000 }
        );
      });
      const timeStr = getCurrentTimeStr();
      updateState((prev) => ({
        ...prev,
        employees: prev.employees.map((e) =>
          e.id === employee.id
            ? {
                ...e,
                geoLat: coords.lat,
                geoLng: coords.lng,
                lastPingLat: coords.lat,
                lastPingLng: coords.lng,
                lastPingTime: timeStr,
                lastPingDate: today,
                locationSource: 'gps',
              }
            : e
        ),
        attendance: todayAtt
          ? prev.attendance.map((a) => {
              if (a.id !== todayAtt.id) return a;
              const pts = [
                ...a.routePoints,
                {
                  lat: coords.lat,
                  lng: coords.lng,
                  timestamp: timeStr,
                  label: 'Live GPS Ping',
                  kind: 'ping' as const,
                  source: 'gps' as const,
                },
              ];
              return { ...a, routePoints: pts, gpsDistanceKm: calculateRouteDistanceKm(pts) };
            })
          : prev.attendance,
      }));
      notify(`Live GPS shared (${coords.lat.toFixed(4)}, ${coords.lng.toFixed(4)}).`);
    } catch {
      notify('Could not read device GPS. Allow location permission and try again.', 'error');
    } finally {
      setLocBusy(false);
    }
  };

  // Attendance form state
  const [vehicleType, setVehicleType] = useState<VehicleType>('2 Wheeler Vehicle');
  const [odoInput, setOdoInput] = useState('');
  const [odoPhoto, setOdoPhoto] = useState('');
  const [locBusy, setLocBusy] = useState(false);

  // Visit check-in state
  const [visitPartnerId, setVisitPartnerId] = useState(data.channelPartners[0]?.id || '');
  const [visitPurpose, setVisitPurpose] = useState(data.visitPurposes[0]?.name || 'Business Development');
  const [visitNotes, setVisitNotes] = useState('');
  const [tonnageEst, setTonnageEst] = useState('');

  // Order builder state
  const [orderPartnerId, setOrderPartnerId] = useState(data.channelPartners[0]?.id || '');
  const [orderLines, setOrderLines] = useState<Record<string, string>>({});
  const [orderRemarks, setOrderRemarks] = useState('');

  // New Partner onboarding state
  const [npName, setNpName] = useState('');
  const [npProp, setNpProp] = useState('');
  const [npPhone, setNpPhone] = useState('');
  const [npTypeId, setNpTypeId] = useState(data.partnerTypes.find((t) => t.name === 'IHB')?.id || data.partnerTypes[0]?.id || '');
  const [npDistrictId, setNpDistrictId] = useState(data.districts[0]?.id || '');
  const [npBlock, setNpBlock] = useState('');

  // Expense claim state
  const [expTypeId, setExpTypeId] = useState(data.expenseTypes[0]?.id || '');
  const [expAmount, setExpAmount] = useState('');
  const [expNotes, setExpNotes] = useState('');
  const [expReceipt, setExpReceipt] = useState('');

  // Ticket resolve modal state
  const [resolving, setResolving] = useState<QrcTicket | null>(null);
  const [resMode, setResMode] = useState<ModeOfService>('PHYSICAL');
  const [resNotes, setResNotes] = useState('');

  const myTickets = useMemo(
    () =>
      data.qrcTickets.filter(
        (t) =>
          t.status === 'OPEN' &&
          (t.assignedEmployeeIds.includes(employee?.id || '') || employee?.role === 'admin')
      ),
    [data.qrcTickets, employee]
  );

  const myPlans = useMemo(
    () => data.visitPlans.filter((vp) => vp.employeeId === employee?.id),
    [data.visitPlans, employee]
  );

  const myVisitsHistory = useMemo(
    () =>
      data.visits
        .filter((v) => v.employeeId === employee?.id)
        .sort((a, b) => {
          const dateCmp = (b.visitDate || '').localeCompare(a.visitDate || '');
          if (dateCmp !== 0) return dateCmp;
          return (b.visitTime || '').localeCompare(a.visitTime || '');
        }),
    [data.visits, employee]
  );

  const myOrdersHistory = useMemo(
    () =>
      data.orders
        .filter((o) => o.placedById === employee?.id)
        .sort((a, b) => {
          const dateCmp = (b.orderDate || '').localeCompare(a.orderDate || '');
          if (dateCmp !== 0) return dateCmp;
          return b.id.localeCompare(a.id);
        }),
    [data.orders, employee]
  );

  const selectedVisitPartner = useMemo(
    () => data.channelPartners.find((p) => p.id === visitPartnerId) || null,
    [data.channelPartners, visitPartnerId]
  );

  const visitGeofence = useMemo(
    () =>
      checkPartnerGeofence(
        liveGps?.lat ?? null,
        liveGps?.lng ?? null,
        selectedVisitPartner?.geoLat,
        selectedVisitPartner?.geoLng,
        VISIT_GEOFENCE_METERS
      ),
    [liveGps, selectedVisitPartner]
  );

  const handleOdoPhoto = async (e: React.ChangeEvent<HTMLInputElement>) => {
    const file = e.target.files?.[0];
    if (!file) return;
    try {
      const compressed = await compressImageFile(file);
      setOdoPhoto(compressed);
      notify('Odometer photo captured.');
    } catch {
      notify('Could not process image.', 'error');
    }
  };

  const handleStartDay = async () => {
    if (!employee) return;
    const startOdo = Number(odoInput);
    if (!Number.isFinite(startOdo) || startOdo < 0) {
      notify('Enter a valid start odometer reading.', 'error');
      return;
    }
    setLocBusy(true);
    try {
      const coords = await getDeviceCoords(employee.geoLat || 22.65, employee.geoLng || 88.45);
      const timeStr = getCurrentTimeStr();
      updateState((prev) => ({
        ...prev,
        employees: prev.employees.map((e) =>
          e.id === employee.id
            ? {
                ...e,
                todayStatus: 'Present',
                geoLat: coords.lat,
                geoLng: coords.lng,
                lastPingLat: coords.lat,
                lastPingLng: coords.lng,
                lastPingTime: timeStr,
                lastPingDate: today,
                locationSource: coords.source,
              }
            : e
        ),
        attendance: [
          {
            id: `att-${Date.now().toString(36)}`,
            date: today,
            employeeId: employee.id,
            employeeName: employee.name,
            positionName: employee.positionName,
            startTime: timeStr,
            endTime: '',
            vehicleType,
            startOdometer: startOdo,
            endOdometer: null,
            odometerDistanceKm: null,
            gpsDistanceKm: 0,
            startLat: coords.lat,
            startLng: coords.lng,
            endLat: null,
            endLng: null,
            startOdoImage: odoPhoto,
            endOdoImage: '',
            locationSource: coords.source,
            routePoints: [
              {
                lat: coords.lat,
                lng: coords.lng,
                timestamp: timeStr,
                label: 'Attendance On',
                kind: 'attendance',
                source: coords.source,
              },
            ],
          },
          ...prev.attendance,
        ],
      }));
      setOdoInput('');
      setOdoPhoto('');
      notify(coords.source === 'gps' ? 'Day started with live GPS.' : 'Day started (GPS unavailable — approx territory logged).');
    } finally {
      setLocBusy(false);
    }
  };

  const handleEndDay = async () => {
    if (!employee || !todayAtt) return;
    const endOdo = Number(odoInput);
    if (!Number.isFinite(endOdo) || (todayAtt.startOdometer !== null && endOdo < todayAtt.startOdometer)) {
      notify('End odometer must be greater than or equal to start odometer.', 'error');
      return;
    }
    setLocBusy(true);
    try {
      const coords = await getDeviceCoords(employee.geoLat || 22.65, employee.geoLng || 88.45);
      const timeStr = getCurrentTimeStr();
      updateState((prev) => ({
        ...prev,
        attendance: prev.attendance.map((a) => {
          if (a.id !== todayAtt.id) return a;
          const nextPoints = [
            ...a.routePoints,
            { lat: coords.lat, lng: coords.lng, timestamp: timeStr, label: 'Day Ended', kind: 'ping' as const },
          ];
          return {
            ...a,
            endTime: timeStr,
            endOdometer: endOdo,
            odometerDistanceKm: a.startOdometer !== null ? Number((endOdo - a.startOdometer).toFixed(2)) : null,
            endLat: coords.lat,
            endLng: coords.lng,
            endOdoImage: odoPhoto,
            routePoints: nextPoints,
            gpsDistanceKm: calculateRouteDistanceKm(nextPoints),
          };
        }),
      }));
      setOdoInput('');
      setOdoPhoto('');
      notify('Day closed and odometer saved.');
    } finally {
      setLocBusy(false);
    }
  };

  const handleCheckIn = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!employee) return;
    const partner = data.channelPartners.find((p) => p.id === visitPartnerId);
    if (!partner) {
      notify('Select a channel partner first.', 'error');
      return;
    }
    setLocBusy(true);
    try {
      const coords = await refreshVisitGps();
      if (!coords) {
        notify('Live GPS is required to verify you are within 100 m of the partner.', 'error');
        return;
      }
      const geo = checkPartnerGeofence(
        coords.lat,
        coords.lng,
        partner.geoLat,
        partner.geoLng,
        VISIT_GEOFENCE_METERS
      );
      if (!geo.allowed) {
        notify(geo.reason || 'Outside 100 m check-in zone. Visit cannot be marked.', 'error');
        return;
      }
      const timeStr = getCurrentTimeStr();
      updateState((prev) => {
        const nextVisits = [
          {
            id: `vis-${Date.now().toString(36)}`,
            employeeId: employee.id,
            employeeName: employee.name,
            positionName: employee.positionName,
            partnerId: partner.id,
            partnerName: partner.name,
            partnerType: partner.typeName,
            purposeName: visitPurpose,
            visitDate: today,
            visitTime: timeStr,
            lat: coords.lat,
            lng: coords.lng,
            notes: visitNotes.trim(),
            stockNotes: '',
            competitorNotes: '',
            tonnageEstimate: Number(tonnageEst) || 0,
            locationSource: 'gps' as const,
            distanceMeters: geo.distanceMeters ?? 0,
            geofenceVerified: true,
          },
          ...prev.visits,
        ];

        const nextPlans = prev.visitPlans.map((vp) =>
          vp.employeeId === employee.id && vp.partnerId === partner.id && vp.status === 'Planned'
            ? { ...vp, status: 'Completed' as const }
            : vp
        );

        const hasTodayAtt = prev.attendance.some((a) => a.employeeId === employee.id && a.date === today);
        const newRoutePoint = {
          lat: coords.lat,
          lng: coords.lng,
          timestamp: timeStr,
          label: 'VISIT',
          kind: 'visit' as const,
          partnerName: partner.name,
          partnerType: partner.typeName,
          phone: partner.phone,
          source: 'gps' as const,
        };

        const nextAttendance = hasTodayAtt
          ? prev.attendance.map((a) => {
              if (a.employeeId !== employee.id || a.date !== today) return a;
              const pts = [...a.routePoints, newRoutePoint];
              return { ...a, routePoints: pts, gpsDistanceKm: calculateRouteDistanceKm(pts) };
            })
          : prev.attendance;

        const nextEmployees = prev.employees.map((em) =>
          em.id === employee.id
            ? {
                ...em,
                geoLat: coords.lat,
                geoLng: coords.lng,
                lastPingLat: coords.lat,
                lastPingLng: coords.lng,
                lastPingTime: timeStr,
                lastPingDate: today,
                locationSource: 'gps' as const,
              }
            : em
        );

        return { ...prev, employees: nextEmployees, visits: nextVisits, visitPlans: nextPlans, attendance: nextAttendance };
      });
      setVisitNotes('');
      setTonnageEst('');
      notify(`Verified visit logged at ${partner.name} (${geo.distanceMeters ?? 0} m away).`);
    } finally {
      setLocBusy(false);
    }
  };

  const handlePlaceOrder = (e: React.FormEvent) => {
    e.preventDefault();
    if (!employee) return;
    const partner = data.channelPartners.find((p) => p.id === orderPartnerId);
    if (!partner) {
      notify('Select a dealer or sub-dealer.', 'error');
      return;
    }
    const items: OrderItem[] = [];
    for (const p of data.products) {
      const qty = Number(orderLines[p.id] || 0);
      if (qty > 0) {
        items.push({
          productId: p.id,
          productName: p.name,
          typeName: p.typeName,
          uom: p.uom,
          orderedQty: qty,
          pendingQty: qty,
          loadedQty: 0,
        });
      }
    }
    if (items.length === 0) {
      notify('Enter a quantity for at least one product.', 'error');
      return;
    }
    const totals = computeOrderTotals(items);
    updateState((prev) => ({
      ...prev,
      orders: [
        {
          id: `ORD-${Date.now().toString(36).toUpperCase()}`,
          orderDate: today,
          partnerId: partner.id,
          partnerName: partner.name,
          placedById: employee.id,
          placedByName: employee.name,
          isFresh: true,
          isUpdated: false,
          status: 'ORDERED',
          warehouseId: '',
          warehouseName: '',
          remarks: orderRemarks.trim(),
          tmtWeightMt: totals.tmtWeightMt,
          superlinksBundles: totals.superlinksBundles,
          items,
          dispatches: [],
        },
        ...prev.orders,
      ],
    }));
    setOrderLines({});
    setOrderRemarks('');
    notify(`Order sent to Admin (${totals.tmtWeightMt} MT, ${totals.superlinksBundles} Bundles).`);
  };

  const handleAddPartner = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!employee) return;
    if (!npName.trim() || !validateIndianPhone(npPhone)) {
      notify('Enter partner name and valid 10-digit mobile number.', 'error');
      return;
    }
    setLocBusy(true);
    try {
      const gpsCoords = await refreshVisitGps();
      const pType = data.partnerTypes.find((t) => t.id === npTypeId);
      const dist = data.districts.find((d) => d.id === npDistrictId);
      const defaultCat = getConfigValue('DEFAULT_PARTNER_CATEGORY', 'Proposed') === 'Verified' ? 'Verified' : 'Proposed';
      const code = `${npName.replace(/[^A-Za-z]/g, '').slice(0, 3).toUpperCase()}${Math.floor(100 + Math.random() * 899)}`;
      updateState((prev) => ({
        ...prev,
        channelPartners: [
          {
            id: `cp-${Date.now().toString(36)}`,
            name: npName.trim(),
            code,
            typeId: pType?.id || '',
            typeName: pType?.name || 'IHB',
            category: defaultCat,
            assignedEmployeeIds: [employee.id],
            assignedLabels: [`${employee.positionName} (${employee.name})`],
            proprietorName: npProp.trim() || npName.trim(),
            phone: npPhone.trim(),
            altPhone: '',
            districtId: dist?.id || '',
            districtName: dist?.name || '',
            block: npBlock.trim(),
            address: npBlock.trim(),
            city: npBlock.trim(),
            pinCode: '',
            landmark: '',
            addedOn: today,
            addedBy: employee.name,
            geoLat: gpsCoords ? Number(gpsCoords.lat.toFixed(6)) : undefined,
            geoLng: gpsCoords ? Number(gpsCoords.lng.toFixed(6)) : undefined,
          },
          ...prev.channelPartners,
        ],
      }));
      setNpName('');
      setNpProp('');
      setNpPhone('');
      setNpBlock('');
      setMoreSection('menu');
      notify(
        gpsCoords
          ? `Proposed partner submitted (${code}) with GPS pinned.`
          : `Proposed partner submitted (${code}). Admin can pin GPS later.`
      );
    } finally {
      setLocBusy(false);
    }
  };

  const handleAddExpense = (e: React.FormEvent) => {
    e.preventDefault();
    if (!employee) return;
    const amt = Number(expAmount);
    if (!Number.isFinite(amt) || amt <= 0) {
      notify('Enter a valid expense amount.', 'error');
      return;
    }
    const et = data.expenseTypes.find((t) => t.id === expTypeId);
    updateState((prev) => ({
      ...prev,
      expenses: [
        {
          id: `ex-${Date.now().toString(36)}`,
          employeeId: employee.id,
          employeeName: employee.name,
          date: today,
          expenseTypeId: et?.id || '',
          expenseTypeName: et?.name || 'Travel',
          amount: amt,
          notes: expNotes.trim(),
          receiptImage: expReceipt,
          status: 'Submitted',
        },
        ...prev.expenses,
      ],
    }));
    setExpAmount('');
    setExpNotes('');
    setExpReceipt('');
    setMoreSection('menu');
    notify('Expense claim submitted for approval.');
  };

  const handleResolveTicket = (e: React.FormEvent) => {
    e.preventDefault();
    if (!resolving) return;
    updateState((prev) => ({
      ...prev,
      qrcTickets: prev.qrcTickets.map((t) =>
        t.id === resolving.id
          ? {
              ...t,
              status: 'ATTENDED',
              contactDate: today,
              modeOfService: resMode,
              notes: resNotes.trim() || 'Resolved by field rep',
            }
          : t
      ),
    }));
    notify(`Ticket ${resolving.ticketNo} resolved.`);
    setResolving(null);
    setResNotes('');
  };

  return (
    <LoginGate portalName="Mobile Field App" allowedRoles={['admin', 'aso', 'cse', 'employee']}>
    <div className="min-h-screen bg-[#F8FAFC] flex flex-col">
      {/* Compact Sticky Top Bar (<=56px) */}
      <header className="sticky top-0 z-30 h-14 border-b border-slate-200 bg-white px-3 flex items-center justify-between gap-2">
        <div className="flex items-center gap-2 min-w-0">
          <BrandLogo logoUrl={data.branding.logoUrl} companyName={data.branding.companyName} size="sm" />
          <div className="min-w-0">
            <p className="text-xs font-bold text-slate-900 truncate leading-tight">
              {data.branding.shortName || data.branding.appName} Field
            </p>
            <p className="text-[11px] text-slate-500 truncate">
              {employee?.positionName} · {syncStatus === 'live' ? 'Live Sync' : syncStatus === 'syncing' ? 'Syncing...' : 'Offline Cache'}
            </p>
          </div>
        </div>
        <div className="flex items-center gap-1.5 shrink-0">
          <PWAInstallButton compact />
          <Link
            href="/"
            aria-label="Switch to Admin Portal"
            className="inline-flex items-center justify-center rounded-lg border border-slate-200 p-2 text-slate-700 hover:bg-slate-50 min-h-[38px] min-w-[38px]"
          >
            <LayoutDashboard className="h-4 w-4" />
          </Link>
          <button
            type="button"
            onClick={logOutUser}
            aria-label="Sign out"
            className="inline-flex items-center justify-center rounded-lg border border-slate-200 p-2 text-slate-700 hover:bg-slate-50 min-h-[38px] min-w-[38px]"
          >
            <LogOut className="h-4 w-4" />
          </button>
        </div>
      </header>

      {/* Main Mobile Workspace */}
      <main className="flex-1 w-full max-w-md mx-auto px-3.5 py-4 pb-24 space-y-4">
        {/* Employee Switcher (Admin only) or locked identity strip */}
        {currentRole === 'admin' ? (
          <div className="rounded-lg border border-slate-200 bg-white p-2.5 flex items-center justify-between gap-2">
            <span className="text-[11px] font-medium text-slate-500 shrink-0">Preview Rep:</span>
            <select
              value={employee?.id || ''}
              onChange={(e) => setActiveEmployeeId(e.target.value)}
              aria-label="Select field employee"
              className="flex-1 min-w-0 rounded-md border border-slate-200 bg-slate-50 pl-2.5 pr-8 py-1.5 text-xs font-medium text-slate-900 truncate min-h-[36px]"
            >
              {data.employees.map((emp) => (
                <option key={emp.id} value={emp.id}>
                  {emp.name} ({emp.positionName})
                </option>
              ))}
            </select>
          </div>
        ) : (
          <div className="rounded-lg border border-slate-200 bg-white px-3 py-2 flex items-center justify-between gap-2 text-xs">
            <span className="font-semibold text-slate-900 truncate">{employee?.name}</span>
            <span className="text-[11px] text-slate-500 shrink-0">{getRoleLabel(currentRole)}</span>
          </div>
        )}

        {/* HOME: Attendance & Today Snapshot */}
        {tab === 'home' && (
          <div className="space-y-4">
            <section className="rounded-xl border border-slate-200 bg-white p-4 space-y-3">
              <div className="flex items-center justify-between">
                <div>
                  <h1 className="text-base font-semibold text-slate-900">Shift Attendance</h1>
                  <p className="text-xs text-slate-500">{formatIndianDate(today)}</p>
                </div>
                <span
                  className={`text-xs font-semibold ${
                    todayAtt && !todayAtt.endTime
                      ? 'text-emerald-700'
                      : todayAtt?.endTime
                        ? 'text-slate-600'
                        : 'text-amber-700'
                  }`}
                >
                  {todayAtt ? (todayAtt.endTime ? 'Completed' : 'On Duty') : 'Not Started'}
                </span>
              </div>

              {recentAutoClosed && !todayAtt && (
                <div
                  className={`rounded-lg border px-3 py-2 text-[11px] flex items-start gap-2 ${
                    recentAutoClosed.markedAbsentAutoCheckout
                      ? 'border-red-200 bg-red-50 text-red-900'
                      : 'border-amber-200 bg-amber-50 text-amber-900'
                  }`}
                >
                  <AlertTriangle className="h-3.5 w-3.5 shrink-0 mt-0.5" />
                  <span>
                    {recentAutoClosed.markedAbsentAutoCheckout
                      ? `Your 2-Wheeler shift on ${formatIndianDate(recentAutoClosed.date)} was not manually ended before 12:00 AM IST, so it was marked Absent.`
                      : `Your shift on ${formatIndianDate(recentAutoClosed.date)} was automatically checked out at 12:00 AM IST.`}
                  </span>
                </div>
              )}

              {todayAtt && !todayAtt.endTime && todayAtt.vehicleType === '2 Wheeler Vehicle' && (
                <div className="rounded-lg border border-amber-300 bg-amber-50 px-3 py-2 text-[11px] text-amber-950 flex items-start gap-2">
                  <AlertTriangle className="h-3.5 w-3.5 shrink-0 mt-0.5 text-amber-700" />
                  <span>
                    <strong>2-Wheeler Policy:</strong> Manually end your duty before 12:00 AM IST. If auto check-out closes this shift, you will be marked <strong>Absent</strong> for today.
                  </span>
                </div>
              )}

              {todayAtt && (
                <div className="space-y-2">
                  <div className="grid grid-cols-3 gap-2 rounded-lg bg-slate-50 border border-slate-100 p-2.5 text-center text-xs">
                    <div>
                      <p className="text-[11px] text-slate-500">Start</p>
                      <p className="font-mono tabular-nums font-semibold text-slate-900">{todayAtt.startTime.slice(0, 5)}</p>
                    </div>
                    <div>
                      <p className="text-[11px] text-slate-500">End</p>
                      <p className="font-mono tabular-nums font-semibold text-slate-900">{todayAtt.endTime ? todayAtt.endTime.slice(0, 5) : '—'}</p>
                    </div>
                    <div>
                      <p className="text-[11px] text-slate-500">GPS km</p>
                      <p className="font-mono tabular-nums font-semibold text-slate-900">{todayAtt.gpsDistanceKm.toFixed(1)}</p>
                    </div>
                  </div>
                  {!todayAtt.endTime && (
                    <div className="grid grid-cols-2 gap-2">
                      <button
                        type="button"
                        disabled={locBusy}
                        onClick={handleShareLiveLocation}
                        className="inline-flex items-center justify-center gap-1.5 rounded-lg border border-slate-200 bg-white px-2.5 py-2 text-xs font-medium text-slate-800 hover:bg-slate-50 min-h-[40px]"
                      >
                        <Navigation className="h-3.5 w-3.5 text-blue-700" />
                        Send Live GPS
                      </button>
                      <button
                        type="button"
                        onClick={() => {
                          if (!liveTracking && (typeof navigator === 'undefined' || !navigator.geolocation)) {
                            notify('Device GPS is not supported in this browser.', 'error');
                            return;
                          }
                          setLiveTracking((v) => !v);
                        }}
                        className={`inline-flex items-center justify-center gap-1.5 rounded-lg border px-2.5 py-2 text-xs font-medium min-h-[40px] ${
                          liveTracking
                            ? 'border-emerald-300 bg-emerald-50 text-emerald-800'
                            : 'border-slate-200 bg-white text-slate-700 hover:bg-slate-50'
                        }`}
                      >
                        <MapPin className="h-3.5 w-3.5" />
                        {liveTracking ? 'Tracking On' : 'Auto Track'}
                      </button>
                    </div>
                  )}
                </div>
              )}

              {canUse('Attendance & Odometer') && (!todayAtt || !todayAtt.endTime) && (
                <div className="space-y-3 pt-1">
                  {!todayAtt && (
                    <div className="space-y-1.5">
                      <label className="block text-xs font-medium text-slate-700 space-y-1">
                        <span>Vehicle Type</span>
                        <select
                          value={vehicleType}
                          onChange={(e) => setVehicleType(e.target.value as VehicleType)}
                          className="w-full rounded-lg border border-slate-300 bg-white px-3 py-2.5 text-sm min-h-[44px]"
                        >
                          <option value="2 Wheeler Vehicle">2 Wheeler Vehicle</option>
                          <option value="4 Wheeler Vehicle">4 Wheeler Vehicle</option>
                          <option value="Public Transit">Public Transit</option>
                        </select>
                      </label>
                      {vehicleType === '2 Wheeler Vehicle' && (
                        <p className="text-[11px] text-amber-800 bg-amber-50 border border-amber-200 rounded-md px-2.5 py-1.5">
                          2-Wheeler shifts must be manually ended before 12:00 AM IST or they are auto-marked Absent.
                        </p>
                      )}
                    </div>
                  )}

                  <label className="block text-xs font-medium text-slate-700 space-y-1">
                    <span>{todayAtt ? 'End Odometer Reading (km) *' : 'Start Odometer Reading (km) *'}</span>
                    <input
                      type="number"
                      inputMode="decimal"
                      placeholder={todayAtt ? `>= ${todayAtt.startOdometer ?? 0}` : 'e.g. 57647'}
                      value={odoInput}
                      onChange={(e) => setOdoInput(e.target.value)}
                      className="w-full rounded-lg border border-slate-300 px-3 py-2.5 text-sm font-mono min-h-[44px]"
                    />
                  </label>

                  <label className="flex items-center justify-center gap-2 rounded-lg border border-dashed border-slate-300 bg-slate-50 py-3 px-3 text-xs font-medium text-slate-700 cursor-pointer min-h-[44px]">
                    <Camera className="h-4 w-4 text-slate-500" />
                    <span>{odoPhoto ? 'Odometer Photo Attached' : 'Capture Odometer Photo'}</span>
                    <input
                      type="file"
                      accept="image/*"
                      capture="environment"
                      onChange={handleOdoPhoto}
                      className="hidden"
                    />
                  </label>

                  <p className="text-[11px] text-slate-500">
                    Starting or ending a shift requests your device location for route verification.
                  </p>

                  <button
                    type="button"
                    disabled={locBusy}
                    onClick={todayAtt ? handleEndDay : handleStartDay}
                    className="w-full rounded-lg brand-bg py-3 text-sm font-semibold text-white min-h-[46px] disabled:opacity-60"
                  >
                    {locBusy
                      ? 'Capturing GPS...'
                      : todayAtt
                        ? 'End Day & Save Odometer'
                        : 'Start Day (Check-In)'}
                  </button>
                </div>
              )}
            </section>

            {/* Quick Summary Grid */}
            <div className="grid grid-cols-2 gap-3">
              <button
                type="button"
                onClick={() => {
                  setTab('visits');
                  setVisitSubTab('history');
                }}
                className="rounded-xl border border-slate-200 bg-white p-3.5 text-left"
              >
                <p className="text-xs text-slate-500">My Past Visits</p>
                <p className="mt-1 text-xl font-semibold font-mono tabular-nums text-slate-900">
                  {myVisitsHistory.length}
                </p>
              </button>
              <button
                type="button"
                onClick={() => {
                  setTab('orders');
                  setOrderSubTab('history');
                }}
                className="rounded-xl border border-slate-200 bg-white p-3.5 text-left"
              >
                <p className="text-xs text-slate-500">My Past Orders</p>
                <p className="mt-1 text-xl font-semibold font-mono tabular-nums text-slate-900">
                  {myOrdersHistory.length}
                </p>
              </button>
              <button
                type="button"
                onClick={() => {
                  setTab('visits');
                  setVisitSubTab('plan');
                }}
                className="rounded-xl border border-slate-200 bg-white p-3.5 text-left"
              >
                <p className="text-xs text-slate-500">Planned Visits</p>
                <p className="mt-1 text-xl font-semibold font-mono tabular-nums text-slate-900">
                  {myPlans.filter((p) => p.status === 'Planned').length}
                </p>
              </button>
              <button
                type="button"
                onClick={() => setTab('tickets')}
                className="rounded-xl border border-slate-200 bg-white p-3.5 text-left"
              >
                <p className="text-xs text-slate-500">Open QRC Tickets</p>
                <p className="mt-1 text-xl font-semibold font-mono tabular-nums text-amber-700">
                  {myTickets.length}
                </p>
              </button>
            </div>
          </div>
        )}

        {/* VISITS: Check-In (100m Geofence), My Past Visits & Plan */}
        {tab === 'visits' && (
          <div className="space-y-4">
            <div className="grid grid-cols-3 gap-1.5 rounded-xl border border-slate-200 bg-white p-1">
              {[
                { id: 'checkin', label: 'Check-In' },
                { id: 'history', label: `My Visits (${myVisitsHistory.length})` },
                { id: 'plan', label: `My Plan (${myPlans.length})` },
              ].map((s) => (
                <button
                  key={s.id}
                  type="button"
                  onClick={() => setVisitSubTab(s.id as 'checkin' | 'history' | 'plan')}
                  className={`rounded-lg py-2 text-[11px] font-semibold transition-colors ${
                    visitSubTab === s.id
                      ? 'brand-bg text-white'
                      : 'text-slate-600 hover:bg-slate-50'
                  }`}
                >
                  {s.label}
                </button>
              ))}
            </div>

            {visitSubTab === 'checkin' && (
              <form onSubmit={handleCheckIn} className="rounded-xl border border-slate-200 bg-white p-4 space-y-3">
                <div className="flex items-center justify-between gap-2">
                  <h1 className="text-base font-semibold text-slate-900 flex items-center gap-2">
                    <MapPin className="h-4 w-4 text-slate-500" />
                    Dealer / Site Check-In
                  </h1>
                  <button
                    type="button"
                    disabled={gpsChecking}
                    onClick={() => void refreshVisitGps()}
                    className="inline-flex items-center gap-1 rounded-md border border-slate-200 bg-slate-50 px-2.5 py-1.5 text-[11px] font-medium text-slate-700 hover:bg-slate-100 disabled:opacity-60"
                  >
                    <RefreshCw className={`h-3 w-3 ${gpsChecking ? 'animate-spin' : ''}`} />
                    {gpsChecking ? 'Checking...' : 'Refresh GPS'}
                  </button>
                </div>

                <label className="block text-xs font-medium text-slate-700 space-y-1">
                  <span>Channel Partner *</span>
                  <select
                    value={visitPartnerId}
                    onChange={(e) => setVisitPartnerId(e.target.value)}
                    className="w-full rounded-lg border border-slate-300 bg-white px-3 py-2.5 text-sm min-h-[44px]"
                  >
                    {data.channelPartners.map((cp) => (
                      <option key={cp.id} value={cp.id}>
                        {cp.name} ({cp.typeName})
                      </option>
                    ))}
                  </select>
                </label>

                {/* 100 m Geofence Verification Status */}
                <div
                  className={`rounded-lg border px-3 py-2.5 text-xs space-y-1 ${
                    visitGeofence.allowed
                      ? 'border-emerald-200 bg-emerald-50 text-emerald-900'
                      : !visitGeofence.hasPartnerCoords || gpsError
                        ? 'border-amber-200 bg-amber-50 text-amber-950'
                        : 'border-red-200 bg-red-50 text-red-900'
                  }`}
                >
                  <div className="flex items-center justify-between gap-2 font-semibold">
                    <span className="inline-flex items-center gap-1.5">
                      {visitGeofence.allowed ? (
                        <CheckCircle2 className="h-3.5 w-3.5 text-emerald-700" />
                      ) : (
                        <AlertTriangle className="h-3.5 w-3.5" />
                      )}
                      {visitGeofence.allowed
                        ? `Inside ${VISIT_GEOFENCE_METERS} m check-in zone`
                        : !visitGeofence.hasPartnerCoords
                          ? 'Partner GPS Not Pinned'
                          : gpsError
                            ? 'Live GPS Required'
                            : gpsChecking && !liveGps
                              ? 'Reading GPS distance...'
                              : `Outside ${VISIT_GEOFENCE_METERS} m zone — Blocked`}
                    </span>
                    {visitGeofence.distanceMeters !== null && (
                      <span className="font-mono tabular-nums">
                        {visitGeofence.distanceMeters >= 1000
                          ? `${(visitGeofence.distanceMeters / 1000).toFixed(2)} km`
                          : `${visitGeofence.distanceMeters} m`}
                      </span>
                    )}
                  </div>
                  <p className="text-[11px] leading-relaxed">
                    {visitGeofence.allowed
                      ? `Verified ${visitGeofence.distanceMeters} m from ${selectedVisitPartner?.name || 'partner'} (limit ${VISIT_GEOFENCE_METERS} m).`
                      : gpsError || visitGeofence.reason}
                  </p>
                  {liveGps && (
                    <p className="text-[10px] opacity-80 font-mono">
                      GPS updated {liveGps.checkedAt.slice(0, 5)}
                      {typeof liveGps.accuracy === 'number' ? ` · ±${Math.round(liveGps.accuracy)} m accuracy` : ''}
                    </p>
                  )}
                </div>

                <div className="grid grid-cols-2 gap-2.5">
                  <label className="block text-xs font-medium text-slate-700 space-y-1">
                    <span>Purpose</span>
                    <select
                      value={visitPurpose}
                      onChange={(e) => setVisitPurpose(e.target.value)}
                      className="w-full rounded-lg border border-slate-300 bg-white px-2.5 py-2.5 text-xs min-h-[44px]"
                    >
                      {data.visitPurposes.map((vp) => (
                        <option key={vp.id} value={vp.name}>
                          {vp.name}
                        </option>
                      ))}
                    </select>
                  </label>
                  <label className="block text-xs font-medium text-slate-700 space-y-1">
                    <span>Est. Tonnage (MT)</span>
                    <input
                      type="number"
                      step="0.1"
                      placeholder="e.g. 5"
                      value={tonnageEst}
                      onChange={(e) => setTonnageEst(e.target.value)}
                      className="w-full rounded-lg border border-slate-300 px-3 py-2.5 text-sm font-mono min-h-[44px]"
                    />
                  </label>
                </div>
                <label className="block text-xs font-medium text-slate-700 space-y-1">
                  <span>Discussion Notes</span>
                  <textarea
                    rows={2}
                    placeholder="Stock feedback, pricing, or requirement..."
                    value={visitNotes}
                    onChange={(e) => setVisitNotes(e.target.value)}
                    className="w-full rounded-lg border border-slate-300 px-3 py-2 text-sm"
                  />
                </label>
                <button
                  type="submit"
                  disabled={locBusy || gpsChecking || !visitGeofence.allowed}
                  className="w-full rounded-lg brand-bg py-3 text-sm font-semibold text-white min-h-[46px] disabled:opacity-50 disabled:cursor-not-allowed"
                >
                  {locBusy
                    ? 'Verifying 100 m GPS...'
                    : !visitGeofence.allowed
                      ? `Move Within ${VISIT_GEOFENCE_METERS} m to Mark Visit`
                      : 'Log Verified Visit Check-In'}
                </button>
              </form>
            )}

            {visitSubTab === 'history' && (
              <section className="rounded-xl border border-slate-200 bg-white overflow-hidden">
                <div className="px-4 py-2.5 bg-slate-50 border-b border-slate-200 flex items-center justify-between text-xs font-semibold text-slate-800">
                  <span className="inline-flex items-center gap-1.5">
                    <History className="h-3.5 w-3.5 text-slate-500" />
                    My Past Visits
                  </span>
                  <span className="font-mono text-slate-500">{myVisitsHistory.length}</span>
                </div>
                <div className="divide-y divide-slate-100">
                  {myVisitsHistory.length === 0 ? (
                    <p className="p-5 text-center text-xs text-slate-500">No visits logged yet.</p>
                  ) : (
                    myVisitsHistory.map((v) => (
                      <div key={v.id} className="p-3.5 space-y-1.5 text-xs">
                        <div className="flex items-start justify-between gap-2">
                          <div className="min-w-0">
                            <p className="font-semibold text-slate-900 truncate">{v.partnerName}</p>
                            <p className="text-[11px] text-slate-500">
                              {formatIndianDate(v.visitDate)} · {(v.visitTime || '').slice(0, 5)} · {v.purposeName}
                            </p>
                          </div>
                          {v.geofenceVerified ? (
                            <span className="shrink-0 text-[11px] font-semibold text-emerald-700 font-mono">
                              ✓ {typeof v.distanceMeters === 'number' ? `${v.distanceMeters} m` : '≤100m'}
                            </span>
                          ) : typeof v.distanceMeters === 'number' ? (
                            <span className="shrink-0 text-[11px] font-medium text-amber-700 font-mono">
                              {v.distanceMeters} m
                            </span>
                          ) : (
                            <span className="shrink-0 text-[11px] text-slate-400">Logged</span>
                          )}
                        </div>
                        <div className="flex flex-wrap items-center gap-x-3 gap-y-0.5 text-[11px] text-slate-600">
                          <span>Type: {v.partnerType}</span>
                          {v.tonnageEstimate > 0 && (
                            <span className="font-mono">Est: {v.tonnageEstimate} MT</span>
                          )}
                        </div>
                        {v.notes && <p className="text-[11px] text-slate-600 bg-slate-50 rounded px-2 py-1">{v.notes}</p>}
                      </div>
                    ))
                  )}
                </div>
              </section>
            )}

            {visitSubTab === 'plan' && (
              <section className="rounded-xl border border-slate-200 bg-white overflow-hidden">
                <div className="px-4 py-2.5 bg-slate-50 border-b border-slate-200 text-xs font-semibold text-slate-800">
                  My Visit Plan ({myPlans.length})
                </div>
                <div className="divide-y divide-slate-100">
                  {myPlans.length === 0 ? (
                    <p className="p-4 text-xs text-slate-500">No planned visits assigned yet.</p>
                  ) : (
                    myPlans.map((vp) => (
                      <div key={vp.id} className="px-4 py-3 flex items-center justify-between gap-2 text-xs">
                        <div className="min-w-0">
                          <p className="font-semibold text-slate-900 truncate">{vp.partnerName}</p>
                          <p className="text-slate-500">
                            {formatIndianDate(vp.planDate)} · {vp.purposeName}
                          </p>
                        </div>
                        <span
                          className={`font-semibold shrink-0 ${
                            vp.status === 'Completed' ? 'text-emerald-700' : 'text-amber-700'
                          }`}
                        >
                          {vp.status}
                        </span>
                      </div>
                    ))
                  )}
                </div>
              </section>
            )}
          </div>
        )}

        {/* ORDERS: Place Order + My Order History */}
        {tab === 'orders' && (
          <div className="space-y-4">
            <div className="grid grid-cols-2 gap-1.5 rounded-xl border border-slate-200 bg-white p-1">
              {[
                { id: 'place', label: 'Place Order' },
                { id: 'history', label: `My History (${myOrdersHistory.length})` },
              ].map((s) => (
                <button
                  key={s.id}
                  type="button"
                  onClick={() => setOrderSubTab(s.id as 'place' | 'history')}
                  className={`rounded-lg py-2 text-xs font-semibold transition-colors ${
                    orderSubTab === s.id
                      ? 'brand-bg text-white'
                      : 'text-slate-600 hover:bg-slate-50'
                  }`}
                >
                  {s.label}
                </button>
              ))}
            </div>

            {orderSubTab === 'place' && (
              <form onSubmit={handlePlaceOrder} className="rounded-xl border border-slate-200 bg-white p-4 space-y-3">
                <h1 className="text-base font-semibold text-slate-900 flex items-center gap-2">
                  <ShoppingCart className="h-4 w-4 text-slate-500" />
                  Place Dealer Order
                </h1>
                <label className="block text-xs font-medium text-slate-700 space-y-1">
                  <span>Channel Partner *</span>
                  <select
                    value={orderPartnerId}
                    onChange={(e) => setOrderPartnerId(e.target.value)}
                    className="w-full rounded-lg border border-slate-300 bg-white pl-3 pr-8 py-2.5 text-sm truncate min-h-[44px]"
                  >
                    {data.channelPartners.map((cp) => (
                      <option key={cp.id} value={cp.id}>
                        {cp.name} ({cp.code})
                      </option>
                    ))}
                  </select>
                </label>

                <div className="divide-y divide-slate-100 border border-slate-200 rounded-lg max-h-[320px] overflow-y-auto">
                  {data.products.map((p) => (
                    <div key={p.id} className="flex items-center justify-between gap-3 px-3 py-2 text-xs">
                      <div className="min-w-0">
                        <p className="font-semibold text-slate-900 truncate">{p.name}</p>
                        <p className="text-[11px] text-slate-500">
                          {p.typeName} ({p.uom})
                        </p>
                      </div>
                      <input
                        type="number"
                        step={p.uom === 'MT' ? '0.1' : '1'}
                        min="0"
                        placeholder="0"
                        value={orderLines[p.id] || ''}
                        onChange={(e) => setOrderLines({ ...orderLines, [p.id]: e.target.value })}
                        className="w-20 rounded-md border border-slate-300 px-2 py-1.5 text-right font-mono text-sm min-h-[38px]"
                      />
                    </div>
                  ))}
                </div>

                <label className="block text-xs font-medium text-slate-700 space-y-1">
                  <span>Remarks</span>
                  <input
                    placeholder="Urgency or delivery preference..."
                    value={orderRemarks}
                    onChange={(e) => setOrderRemarks(e.target.value)}
                    className="w-full rounded-lg border border-slate-300 px-3 py-2 text-sm min-h-[42px]"
                  />
                </label>

                <button
                  type="submit"
                  className="w-full rounded-lg brand-bg py-3 text-sm font-semibold text-white min-h-[46px]"
                >
                  Submit Order to Admin
                </button>
              </form>
            )}

            {orderSubTab === 'history' && (
              <section className="space-y-3">
                {myOrdersHistory.length === 0 ? (
                  <div className="rounded-xl border border-slate-200 bg-white p-6 text-center text-xs text-slate-500">
                    No orders placed yet.
                  </div>
                ) : (
                  myOrdersHistory.map((o) => {
                    const pct = typeof o.completionPct === 'number' ? o.completionPct : computeOrderCompletionPct(o.items);
                    const statusClass =
                      o.status === 'LOADED'
                        ? 'text-emerald-700'
                        : o.status === 'REJECTED' || o.status === 'CANCELLED'
                          ? 'text-red-700'
                          : o.status === 'PARTIAL LOADED' || o.status === 'PARTIAL LOADING'
                            ? 'text-amber-700'
                            : 'text-blue-700';
                    return (
                      <div key={o.id} className="rounded-xl border border-slate-200 bg-white p-3.5 space-y-2 text-xs">
                        <div className="flex items-start justify-between gap-2">
                          <div className="min-w-0">
                            <p className="font-mono font-bold text-slate-900">{o.id}</p>
                            <p className="font-semibold text-slate-800 truncate">{o.partnerName}</p>
                            <p className="text-[11px] text-slate-500">{formatIndianDate(o.orderDate)}</p>
                          </div>
                          <span className={`text-[11px] font-bold shrink-0 ${statusClass}`}>
                            {o.status}
                          </span>
                        </div>

                        <div className="flex flex-wrap items-center gap-x-3 gap-y-1 text-[11px] text-slate-700 font-mono">
                          <span>TMT: {o.tmtWeightMt} MT</span>
                          <span>SL: {o.superlinksBundles} Bdl</span>
                          {o.warehouseName && (
                            <span className="font-sans text-slate-600">Warehouse: <strong>{o.warehouseName}</strong></span>
                          )}
                        </div>

                        {(o.status === 'CONFIRMED' ||
                          o.status === 'LOADING' ||
                          o.status === 'PARTIAL LOADING' ||
                          o.status === 'PARTIAL LOADED' ||
                          o.status === 'LOADED') && (
                          <div className="space-y-1">
                            <div className="flex items-center justify-between text-[11px]">
                              <span className="text-slate-500">Dispatch completion</span>
                              <span className="font-mono font-semibold text-slate-800">{pct.toFixed(0)}%</span>
                            </div>
                            <div className="h-1.5 w-full rounded-full bg-slate-100 overflow-hidden">
                              <div
                                className={`h-full ${pct >= 99 ? 'bg-emerald-600' : 'bg-amber-500'}`}
                                style={{ width: `${Math.min(100, Math.max(0, pct))}%` }}
                              />
                            </div>
                          </div>
                        )}

                        {o.autoClosedAt99 && (
                          <p className="text-[11px] text-emerald-700 font-medium">
                            Auto-closed as completed (≥99% loaded)
                          </p>
                        )}
                        {o.carriedForwardToOrderId && (
                          <p className="text-[11px] text-blue-700 font-medium">
                            Pending balance carried to {o.carriedForwardToOrderId}
                          </p>
                        )}

                        {o.dispatches.length > 0 && (
                          <div className="rounded-lg bg-slate-50 border border-slate-100 p-2 space-y-1">
                            {o.dispatches.map((d) => (
                              <div key={d.id} className="flex items-start justify-between gap-2 text-[11px]">
                                <div className="flex items-start gap-1.5 min-w-0">
                                  <Truck className="h-3.5 w-3.5 text-slate-400 shrink-0 mt-0.5" />
                                  <div className="min-w-0">
                                    <p className="font-mono font-semibold text-slate-800 truncate">{d.truckNumber}</p>
                                    {(d.driverName || d.driverNumber) && (
                                      <p className="text-slate-600 truncate">
                                        {d.driverName || 'Driver'} {d.driverNumber ? `· ${d.driverNumber}` : ''}
                                      </p>
                                    )}
                                  </div>
                                </div>
                                <span className="font-mono text-slate-500 shrink-0">
                                  {d.billNumber ? `Bill: ${d.billNumber}` : d.status}
                                </span>
                              </div>
                            ))}
                          </div>
                        )}

                        {o.remarks && <p className="text-[11px] text-slate-600">{o.remarks}</p>}
                      </div>
                    );
                  })
                )}
              </section>
            )}
          </div>
        )}

        {/* TICKETS: Assigned QR Connect Queue */}
        {tab === 'tickets' && (
          <div className="space-y-3">
            <h1 className="text-base font-semibold text-slate-900 flex items-center gap-2">
              <QrCode className="h-4 w-4 text-slate-500" />
              Assigned QRC Tickets ({myTickets.length})
            </h1>
            {myTickets.length === 0 ? (
              <div className="rounded-xl border border-slate-200 bg-white p-6 text-center text-sm text-slate-500">
                All assigned service tickets are resolved.
              </div>
            ) : (
              myTickets.map((t) => (
                <div key={t.id} className="rounded-xl border border-slate-200 bg-white p-4 space-y-2">
                  <div className="flex items-start justify-between gap-2">
                    <div>
                      <p className="text-sm font-semibold text-slate-900">{t.name}</p>
                      <p className="text-xs font-mono text-slate-500">{t.contactNo} · {t.ticketNo}</p>
                    </div>
                    <span className="text-xs font-semibold text-amber-700">{t.daysOpen}d open</span>
                  </div>
                  <p className="text-xs font-medium text-slate-800">{t.serviceType}</p>
                  {t.serviceRequired && <p className="text-xs text-slate-600">{t.serviceRequired}</p>}
                  <p className="text-[11px] text-slate-500">
                    Dealer: {t.dealerName} · {t.districtName}
                  </p>
                  <button
                    type="button"
                    onClick={() => {
                      setResolving(t);
                      setResMode('PHYSICAL');
                      setResNotes('');
                    }}
                    className="w-full rounded-lg brand-bg py-2.5 text-xs font-semibold text-white min-h-[42px]"
                  >
                    Resolve Ticket
                  </button>
                </div>
              ))
            )}
          </div>
        )}

        {/* MORE: Onboarding, Expenses, Notices & Holidays */}
        {tab === 'more' && moreSection === 'menu' && (
          <div className="space-y-2.5">
            <h1 className="text-base font-semibold text-slate-900">Field Actions</h1>
            {[
              { id: 'partner', label: 'New Partner Onboarding', desc: 'Register proposed IHB, Mason, or Sub Dealer', icon: UserPlus },
              { id: 'expense', label: 'Submit Expense Claim', desc: 'Travel, hotel, meet expenses with receipt', icon: Receipt },
              { id: 'notices', label: 'Notices & Holidays', desc: `${data.notices.length} active notice(s), ${data.holidays.length} holiday(s)`, icon: Calendar },
            ].map((item) => {
              const Icon = item.icon;
              return (
                <button
                  key={item.id}
                  type="button"
                  onClick={() => setMoreSection(item.id as 'partner' | 'expense' | 'notices')}
                  className="w-full flex items-center gap-3 rounded-xl border border-slate-200 bg-white p-4 text-left hover:bg-slate-50 min-h-[60px]"
                >
                  <Icon className="h-5 w-5 text-slate-600 shrink-0" />
                  <div>
                    <p className="text-sm font-semibold text-slate-900">{item.label}</p>
                    <p className="text-xs text-slate-500">{item.desc}</p>
                  </div>
                </button>
              );
            })}
            <Link
              href="/qr"
              className="w-full flex items-center gap-3 rounded-xl border border-slate-200 bg-white p-4 text-left hover:bg-slate-50 min-h-[60px]"
            >
              <QrCode className="h-5 w-5 text-slate-600 shrink-0" />
              <div>
                <p className="text-sm font-semibold text-slate-900">Partner QR Forms</p>
                <p className="text-xs text-slate-500">Preview customer-facing QR service pages</p>
              </div>
            </Link>
          </div>
        )}

        {tab === 'more' && moreSection === 'partner' && (
          <form onSubmit={handleAddPartner} className="rounded-xl border border-slate-200 bg-white p-4 space-y-3">
            <div className="flex items-center justify-between">
              <h1 className="text-base font-semibold text-slate-900">New Partner Onboarding</h1>
              <button type="button" onClick={() => setMoreSection('menu')} className="text-xs text-slate-500">Back</button>
            </div>
            <input required placeholder="Partner / Site Name *" value={npName} onChange={(e) => setNpName(e.target.value)} className="w-full rounded-lg border border-slate-300 px-3 py-2.5 text-sm min-h-[44px]" />
            <input placeholder="Proprietor / Owner Name" value={npProp} onChange={(e) => setNpProp(e.target.value)} className="w-full rounded-lg border border-slate-300 px-3 py-2.5 text-sm min-h-[44px]" />
            <input required type="tel" maxLength={10} placeholder="10-Digit Mobile No. *" value={npPhone} onChange={(e) => setNpPhone(e.target.value.replace(/\D/g, '').slice(0, 10))} className="w-full rounded-lg border border-slate-300 px-3 py-2.5 text-sm font-mono min-h-[44px]" />
            <div className="grid grid-cols-2 gap-2">
              <select value={npTypeId} onChange={(e) => setNpTypeId(e.target.value)} className="rounded-lg border border-slate-300 bg-white px-2.5 py-2.5 text-xs min-h-[44px]">
                {data.partnerTypes.map((pt) => (
                  <option key={pt.id} value={pt.id}>{pt.name}</option>
                ))}
              </select>
              <select value={npDistrictId} onChange={(e) => setNpDistrictId(e.target.value)} className="rounded-lg border border-slate-300 bg-white px-2.5 py-2.5 text-xs min-h-[44px]">
                {data.districts.map((d) => (
                  <option key={d.id} value={d.id}>{d.name}</option>
                ))}
              </select>
            </div>
            <input placeholder="Block / Area" value={npBlock} onChange={(e) => setNpBlock(e.target.value)} className="w-full rounded-lg border border-slate-300 px-3 py-2.5 text-sm min-h-[44px]" />
            <button type="submit" className="w-full rounded-lg brand-bg py-3 text-sm font-semibold text-white min-h-[46px]">
              Submit Proposed Partner
            </button>
          </form>
        )}

        {tab === 'more' && moreSection === 'expense' && (
          <form onSubmit={handleAddExpense} className="rounded-xl border border-slate-200 bg-white p-4 space-y-3">
            <div className="flex items-center justify-between">
              <h1 className="text-base font-semibold text-slate-900">Expense Claim</h1>
              <button type="button" onClick={() => setMoreSection('menu')} className="text-xs text-slate-500">Back</button>
            </div>
            <select value={expTypeId} onChange={(e) => setExpTypeId(e.target.value)} className="w-full rounded-lg border border-slate-300 bg-white px-3 py-2.5 text-sm min-h-[44px]">
              {data.expenseTypes.map((et) => (
                <option key={et.id} value={et.id}>{et.name}</option>
              ))}
            </select>
            <input required type="number" min="1" placeholder="Amount (₹) *" value={expAmount} onChange={(e) => setExpAmount(e.target.value)} className="w-full rounded-lg border border-slate-300 px-3 py-2.5 text-sm font-mono min-h-[44px]" />
            <textarea rows={2} placeholder="Visit details / remark" value={expNotes} onChange={(e) => setExpNotes(e.target.value)} className="w-full rounded-lg border border-slate-300 px-3 py-2 text-sm" />
            <label className="flex items-center justify-center gap-2 rounded-lg border border-dashed border-slate-300 bg-slate-50 py-3 text-xs font-medium text-slate-700 cursor-pointer min-h-[44px]">
              <Camera className="h-4 w-4 text-slate-500" />
              <span>{expReceipt ? 'Receipt Attached' : 'Attach Receipt Photo'}</span>
              <input
                type="file"
                accept="image/*"
                capture="environment"
                onChange={async (e) => {
                  const file = e.target.files?.[0];
                  if (file) setExpReceipt(await compressImageFile(file));
                }}
                className="hidden"
              />
            </label>
            <button type="submit" className="w-full rounded-lg brand-bg py-3 text-sm font-semibold text-white min-h-[46px]">
              Submit Expense
            </button>
          </form>
        )}

        {tab === 'more' && moreSection === 'notices' && (
          <div className="space-y-4">
            <div className="flex items-center justify-between">
              <h1 className="text-base font-semibold text-slate-900">Notices &amp; Holidays</h1>
              <button type="button" onClick={() => setMoreSection('menu')} className="text-xs text-slate-500">Back</button>
            </div>
            <section className="rounded-xl border border-slate-200 bg-white divide-y divide-slate-100">
              <div className="px-4 py-2.5 bg-slate-50 text-xs font-semibold text-slate-800">Active Notices</div>
              {data.notices.length === 0 ? (
                <p className="p-4 text-xs text-slate-500">No active notices right now.</p>
              ) : (
                data.notices.map((n) => (
                  <div key={n.id} className="p-3.5 text-xs space-y-1">
                    <p className="font-semibold text-slate-900">{n.subject}</p>
                    <p className="text-slate-600">{n.details}</p>
                  </div>
                ))
              )}
            </section>
            <section className="rounded-xl border border-slate-200 bg-white divide-y divide-slate-100">
              <div className="px-4 py-2.5 bg-slate-50 text-xs font-semibold text-slate-800">Holiday Calendar</div>
              {data.holidays.map((h) => (
                <div key={h.id} className="px-4 py-2.5 flex justify-between text-xs">
                  <span className="font-medium text-slate-800">{h.name}</span>
                  <span className="font-mono text-slate-500">{formatIndianDate(h.date)}</span>
                </div>
              ))}
            </section>
          </div>
        )}
      </main>

      {/* Bottom Thumb Tab Bar */}
      <nav
        aria-label="Field navigation"
        className="fixed bottom-0 inset-x-0 z-30 h-16 border-t border-slate-200 bg-white grid grid-cols-5"
      >
        {[
          { id: 'home', label: 'Home', icon: Home },
          { id: 'visits', label: 'Visits', icon: MapPin },
          { id: 'orders', label: 'Orders', icon: ClipboardList },
          { id: 'tickets', label: 'Tickets', icon: CheckCircle2 },
          { id: 'more', label: 'More', icon: MoreHorizontal },
        ].map((item) => {
          const Icon = item.icon;
          const active = tab === item.id;
          return (
            <button
              key={item.id}
              type="button"
              onClick={() => {
                setTab(item.id as FieldTab);
                if (item.id === 'more') setMoreSection('menu');
              }}
              className={`flex flex-col items-center justify-center gap-0.5 text-[11px] font-medium min-h-[48px] ${
                active ? 'brand-text font-semibold' : 'text-slate-500'
              }`}
            >
              <Icon className="h-5 w-5" />
              <span>{item.label}</span>
            </button>
          );
        })}
      </nav>

      {/* Ticket Resolution Sheet */}
      {resolving && (
        <div className="fixed inset-0 z-50 flex items-end sm:items-center justify-center bg-slate-900/50 p-0 sm:p-4">
          <form
            onSubmit={handleResolveTicket}
            className="w-full max-w-md rounded-t-2xl sm:rounded-xl border border-slate-200 bg-white p-5 space-y-3"
          >
            <div className="flex items-center justify-between">
              <h3 className="text-sm font-semibold text-slate-900">Resolve {resolving.ticketNo}</h3>
              <button type="button" onClick={() => setResolving(null)} aria-label="Close" className="p-1 text-slate-500">
                <X className="h-4 w-4" />
              </button>
            </div>
            <label className="block text-xs font-medium text-slate-700 space-y-1">
              <span>Mode of Service</span>
              <select
                value={resMode}
                onChange={(e) => setResMode(e.target.value as ModeOfService)}
                className="w-full rounded-lg border border-slate-300 bg-white px-3 py-2.5 text-sm min-h-[44px]"
              >
                <option value="PHYSICAL">PHYSICAL</option>
                <option value="ON CALL">ON CALL</option>
                <option value="WHATSAPP">WHATSAPP</option>
              </select>
            </label>
            <label className="block text-xs font-medium text-slate-700 space-y-1">
              <span>Resolution Notes *</span>
              <textarea
                required
                rows={3}
                value={resNotes}
                onChange={(e) => setResNotes(e.target.value)}
                placeholder="Share visit notes or resolution..."
                className="w-full rounded-lg border border-slate-300 px-3 py-2 text-sm"
              />
            </label>
            <button type="submit" className="w-full rounded-lg brand-bg py-3 text-sm font-semibold text-white min-h-[46px]">
              Mark Attended
            </button>
          </form>
        </div>
      )}
    </div>
    </LoginGate>
  );
}
