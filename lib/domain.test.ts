import test from 'node:test';
import assert from 'node:assert/strict';
import {
  applyLoadingTransition,
  autoCheckoutStaleAttendance,
  buildPartnerQrUrl,
  calculateRouteDistanceKm,
  canAccessAdminView,
  canCreateQrcTicketForPartner,
  completeLoadedTransition,
  computeOrderTotals,
  confirmOrderTransition,
  deriveDailyAttendance,
  getDefaultRouteForRole,
  getIstDateStr,
  getIstTimeStr,
  getRoleLabel,
  hasFormAccess,
  hasFunctionAccess,
  inferRoleFromPosition,
  msUntilNextIstMidnight,
  parseCsv,
  rejectOrderTransition,
  resolveUserRole,
  serializeCsv,
  superlinksBundlesToMt,
  validateIndianPhone,
  validatePinCode,
} from './domain';
import type { AttendanceRecord, Employee, OrderRecord, QrcTicket, RoleAccess, WarehouseStock } from './types';

function makeOrder(): OrderRecord {
  return {
    id: 'ORD-1',
    orderDate: '2026-12-22',
    partnerId: 'cp-1',
    partnerName: 'Maa Tara Steel Enterprise',
    placedById: 'emp-1',
    placedByName: 'Arindam Bhattacharya',
    isFresh: true,
    isUpdated: false,
    status: 'ORDERED',
    warehouseId: '',
    warehouseName: '',
    remarks: '',
    tmtWeightMt: 10,
    superlinksBundles: 500,
    items: [
      { productId: 'p-8', productName: '8 mm', typeName: 'TATA TISCON', uom: 'MT', orderedQty: 6, pendingQty: 6, loadedQty: 0 },
      { productId: 'p-12', productName: '12 mm', typeName: 'TATA TISCON', uom: 'MT', orderedQty: 4, pendingQty: 4, loadedQty: 0 },
      { productId: 'p-sl-8x7x7', productName: '8 mm - 7 x 7 Inch', typeName: 'TISCON SUPERLINKS', uom: 'Bundle', orderedQty: 500, pendingQty: 500, loadedQty: 0 },
    ],
    dispatches: [],
  };
}

function makeStocks(): WarehouseStock[] {
  return [
    { id: 's-1', warehouseId: 'south', warehouseName: 'South Warehouse', productTypeId: 'pt-tmt', productTypeName: 'TATA TISCON', productId: 'p-8', productName: '8 mm', uom: 'MT', quantity: 100, updatedAt: '' },
    { id: 's-2', warehouseId: 'south', warehouseName: 'South Warehouse', productTypeId: 'pt-tmt', productTypeName: 'TATA TISCON', productId: 'p-12', productName: '12 mm', uom: 'MT', quantity: 80, updatedAt: '' },
    { id: 's-3', warehouseId: 'south', warehouseName: 'South Warehouse', productTypeId: 'pt-sl', productTypeName: 'TISCON SUPERLINKS', productId: 'p-sl-8x7x7', productName: '8 mm - 7 x 7 Inch', uom: 'Bundle', quantity: 1200, updatedAt: '' },
  ];
}

test('computeOrderTotals splits TMT MT and Superlinks Bundles cleanly', () => {
  const order = makeOrder();
  const totals = computeOrderTotals(order.items);
  assert.equal(totals.tmtWeightMt, 10);
  assert.equal(totals.superlinksBundles, 500);
});

test('superlinksBundlesToMt converts bundle weight accurately', () => {
  assert.equal(superlinksBundlesToMt(100, 39.5), 3.95);
  assert.equal(superlinksBundlesToMt(0, 39.5), 0);
});

test('order confirm -> partial load -> complete loaded updates stock accurately', () => {
  const confirmed = confirmOrderTransition(makeOrder(), 'south', 'South Warehouse', 'Approved for dispatch');
  assert.equal(confirmed.status, 'CONFIRMED');
  assert.equal(confirmed.warehouseId, 'south');

  const partial = applyLoadingTransition(
    confirmed,
    makeStocks(),
    { 'p-8': 4, 'p-12': 4, 'p-sl-8x7x7': 200 },
    { truckNumber: 'wb 19f 7644', loadingPosition: 'Position 1', remarks: 'Trip 1' }
  );
  assert.equal(partial.updatedOrder.status, 'PARTIAL LOADING');
  assert.equal(partial.updatedOrder.items[0].pendingQty, 2);
  assert.equal(partial.updatedStocks[0].quantity, 96);
  assert.equal(partial.updatedStocks[2].quantity, 1000);

  const loadedPartial = completeLoadedTransition(partial.updatedOrder, partial.dispatchId, 'INV-9001', 'Dispatched');
  assert.equal(loadedPartial.status, 'PARTIAL LOADED');

  assert.throws(() =>
    applyLoadingTransition(
      confirmOrderTransition(makeOrder(), 'south', 'South Warehouse', 'ok'),
      makeStocks(),
      { 'p-8': 99 },
      { truckNumber: 'WB 01 1234', loadingPosition: 'Position 1', remarks: '' }
    )
  );
});

test('rejectOrderTransition prevents rejecting already confirmed orders', () => {
  const rejected = rejectOrderTransition(makeOrder(), 'Credit hold');
  assert.equal(rejected.status, 'REJECTED');
  const confirmed = confirmOrderTransition(makeOrder(), 'south', 'South Warehouse', 'ok');
  assert.throws(() => rejectOrderTransition(confirmed, 'Too late'));
});

test('calculateRouteDistanceKm computes reasonable Kolkata-Habra distance', () => {
  const km = calculateRouteDistanceKm([
    { lat: 22.5726, lng: 88.3639 },
    { lat: 22.8428, lng: 88.6552 },
  ]);
  assert.ok(km > 35 && km < 50, `Expected 35-50 km, got ${km}`);
  assert.equal(calculateRouteDistanceKm([{ lat: 22.5, lng: 88.3 }]), 0);
});

test('CSV serialize and parse round-trip preserves commas and quotes', () => {
  const headers = ['Name', 'Notes', 'Code'];
  const rows = [['Maa Tara, Inc.', 'Said "urgent"', 'NSS273'], ['Raj Enterprise', 'North 24 PGS', 'ANI087']];
  const csv = serializeCsv(headers, rows);
  const parsed = parseCsv(csv);
  assert.deepEqual(parsed.headers, headers);
  assert.equal(parsed.rows.length, 2);
  assert.equal(parsed.rows[0].Name, 'Maa Tara, Inc.');
  assert.equal(parsed.rows[0].Notes, 'Said "urgent"');
});

test('canCreateQrcTicketForPartner enforces MAX_QRSCAN_OPEN limit', () => {
  const baseTicket = (id: string, status: 'OPEN' | 'ATTENDED'): QrcTicket => ({
    id,
    ticketNo: id,
    date: '22/12/2026',
    createdAtIso: new Date().toISOString(),
    daysOpen: 1,
    status,
    name: 'Test',
    contactNo: '9876543210',
    serviceType: 'Slab Check',
    serviceRequired: 'Check',
    partnerId: 'cp-2',
    partnerCode: 'ANI087',
    dealerName: 'Raj Enterprise',
    dealerPhone: '8910905703',
    dealerBlock: 'Habra - I',
    districtName: 'North 24 PGS',
    assignedEmployeeIds: [],
    assignedToNames: [],
    contactDate: '',
    modeOfService: '',
    notes: '',
  });
  const tickets = [baseTicket('1', 'OPEN'), baseTicket('2', 'OPEN'), baseTicket('3', 'ATTENDED')];
  assert.equal(canCreateQrcTicketForPartner(tickets, 'ANI087', 3).allowed, true);
  assert.equal(canCreateQrcTicketForPartner([...tickets, baseTicket('4', 'OPEN')], 'ANI087', 3).allowed, false);
});

test('RBAC helpers, QR URL builder, and Indian phone/PIN validators', () => {
  const access: RoleAccess = {
    positionId: 'pos-asm1',
    formAccess: ['Channel Partner', 'Order'],
    appAccess: ['Order Placement'],
    functionAccess: ['Export to CSV'],
    otrackEnabled: true,
    shiftStart: '09:00',
    shiftEnd: '19:00',
  };
  assert.equal(hasFormAccess(access, false, 'Order'), true);
  assert.equal(hasFormAccess(access, false, 'Branding'), false);
  assert.equal(hasFormAccess(access, true, 'Branding'), true);
  assert.equal(hasFunctionAccess(access, false, 'Export to CSV'), true);
  assert.equal(buildPartnerQrUrl('https://interface.akspl.in/', 'ANI087'), 'https://interface.akspl.in/qr/ANI087');
  assert.equal(validateIndianPhone('8910905703'), true);
  assert.equal(validateIndianPhone('12345'), false);
  assert.equal(validatePinCode('743263'), true);
  assert.equal(validatePinCode('7432'), false);
});

test('resolveUserRole maps Admin, ASO, CSE, Warehouse and blocks unknown/inactive users', () => {
  const staff = [
    { id: 'emp-1', email: 'anirban@akspl.in', role: 'admin' as const, positionName: 'BM', active: true },
    { id: 'emp-11', email: 'pinaki@akspl.in', role: 'aso' as const, positionName: 'ASO 4', active: true },
    { id: 'emp-4', email: 'arnab@akspl.in', role: 'cse' as const, positionName: 'CSE 5', active: true },
    { id: 'emp-17', email: 'warehouse@akspl.in', role: 'warehouse' as const, positionName: 'WH-MGR', active: true },
    { id: 'emp-old', email: 'former@akspl.in', role: 'aso' as const, positionName: 'ASO 1', active: false },
  ];

  assert.deepEqual(resolveUserRole('work.sayak@gmail.com', staff), {
    role: 'admin',
    employeeId: null,
    authorized: true,
  });
  assert.equal(resolveUserRole('ANIRBAN@AKSPL.IN', staff).role, 'admin');
  assert.equal(resolveUserRole('pinaki@akspl.in', staff).role, 'aso');
  assert.equal(resolveUserRole('arnab@akspl.in', staff).role, 'cse');
  assert.equal(resolveUserRole('warehouse@akspl.in', staff).role, 'warehouse');
  assert.equal(resolveUserRole('former@akspl.in', staff).authorized, false);
  assert.equal(resolveUserRole('intruder@gmail.com', staff).authorized, false);
  assert.equal(resolveUserRole('', staff).authorized, false);
  assert.equal(inferRoleFromPosition('WH-MGR'), 'warehouse');
  assert.equal(inferRoleFromPosition('ASO 4'), 'aso');
  assert.equal(inferRoleFromPosition('CSE 5'), 'cse');
});

test('canAccessAdminView and getDefaultRouteForRole enforce least privilege per role', () => {
  assert.equal(canAccessAdminView('admin', 'branding'), true);
  assert.equal(canAccessAdminView('warehouse', 'stock-south'), true);
  assert.equal(canAccessAdminView('warehouse', 'loading-order'), true);
  assert.equal(canAccessAdminView('warehouse', 'employee'), false);
  assert.equal(canAccessAdminView('warehouse', 'branding'), false);
  assert.equal(canAccessAdminView('aso', 'order'), true);
  assert.equal(canAccessAdminView('aso', 'qrc-connect'), true);
  assert.equal(canAccessAdminView('aso', 'system-config'), false);
  assert.equal(canAccessAdminView('cse', 'qrc-connect'), true);
  assert.equal(canAccessAdminView('cse', 'order'), false);
  assert.equal(getDefaultRouteForRole('admin'), '/');
  assert.equal(getDefaultRouteForRole('warehouse'), '/');
  assert.equal(getDefaultRouteForRole('aso'), '/field');
  assert.equal(getDefaultRouteForRole('cse'), '/field');
  assert.equal(getRoleLabel('warehouse'), 'Warehouse & Dispatch');
});

test('IST date/time helpers roll over strictly at 12:00 AM Asia/Kolkata', () => {
  // 2026-12-23T18:29:59Z === 2026-12-23 23:59:59 IST
  const beforeMidnight = new Date('2026-12-23T18:29:59.000Z');
  assert.equal(getIstDateStr(beforeMidnight), '2026-12-23');
  assert.equal(getIstTimeStr(beforeMidnight), '23:59:59');

  // 2026-12-23T18:30:00Z === 2026-12-24 00:00:00 IST
  const atMidnight = new Date('2026-12-23T18:30:00.000Z');
  assert.equal(getIstDateStr(atMidnight), '2026-12-24');
  assert.equal(getIstTimeStr(atMidnight), '00:00:00');

  const msLeft = msUntilNextIstMidnight(beforeMidnight);
  assert.ok(msLeft >= 1000 && msLeft <= 5000, `Expected ~2s until midnight IST, got ${msLeft}`);
});

test('autoCheckoutStaleAttendance closes only unclosed shifts prior to today IST', () => {
  const openYesterday: AttendanceRecord = {
    id: 'att-y',
    date: '2026-12-23',
    employeeId: 'emp-1',
    employeeName: 'Pinaki Roy',
    positionName: 'ASO 4',
    startTime: '09:15:00',
    endTime: '',
    vehicleType: '2 Wheeler Vehicle',
    startOdometer: 1000,
    endOdometer: null,
    odometerDistanceKm: null,
    gpsDistanceKm: 0,
    startLat: 22.84,
    startLng: 88.65,
    endLat: null,
    endLng: null,
    startOdoImage: '',
    endOdoImage: '',
    routePoints: [
      { lat: 22.84, lng: 88.65, timestamp: '09:15:00', label: 'Attendance On', kind: 'attendance' },
      { lat: 22.89, lng: 88.68, timestamp: '14:20:00', label: 'VISIT', kind: 'visit', partnerName: 'Raj Ent.' },
    ],
  };
  const openToday: AttendanceRecord = {
    ...openYesterday,
    id: 'att-t',
    date: '2026-12-24',
    endTime: '',
  };
  const alreadyClosedYesterday: AttendanceRecord = {
    ...openYesterday,
    id: 'att-c',
    date: '2026-12-23',
    endTime: '18:30:00',
  };

  const result = autoCheckoutStaleAttendance([openYesterday, openToday, alreadyClosedYesterday], '2026-12-24');
  assert.equal(result.closedCount, 1);

  const y = result.next.find((r) => r.id === 'att-y')!;
  assert.equal(y.endTime, '23:59:59');
  assert.equal(y.autoCheckedOut, true);
  assert.equal(y.endLat, 22.89);
  assert.equal(y.endLng, 88.68);
  assert.ok(y.gpsDistanceKm > 0);
  assert.ok(y.routePoints.some((p) => p.label.includes('Auto Checked Out')));

  // Today's shift stays open
  assert.equal(result.next.find((r) => r.id === 'att-t')!.endTime, '');
  // Already-closed shift stays untouched
  assert.equal(result.next.find((r) => r.id === 'att-c')!.endTime, '18:30:00');
  assert.equal(Boolean(result.next.find((r) => r.id === 'att-c')!.autoCheckedOut), false);
});

test('deriveDailyAttendance computes Present/Absent/OnDuty/AutoClosed strictly for selected date', () => {
  const emp = (id: string, name: string): Employee => ({
    id,
    name,
    code: id,
    department: 'AKSPL',
    positionId: 'pos-1',
    positionName: 'ASO',
    leaderName: 'Admin',
    email: `${id}@akspl.in`,
    phone: '9000000000',
    altPhone: '',
    districtId: 'd-1',
    districtName: 'North 24 PGS',
    address: '',
    city: '',
    landmark: '',
    pinCode: '743263',
    geoLat: 22.84,
    geoLng: 88.65,
    territories: [],
    role: 'aso',
    active: true,
    todayStatus: 'Present', // Intentionally stale static flag — must be ignored!
  });
  const staff = [emp('e1', 'Alice'), emp('e2', 'Bob')];
  const att: AttendanceRecord[] = [
    {
      id: 'a1',
      date: '2026-12-24',
      employeeId: 'e1',
      employeeName: 'Alice',
      positionName: 'ASO',
      startTime: '09:00:00',
      endTime: '',
      vehicleType: '2 Wheeler Vehicle',
      startOdometer: 100,
      endOdometer: null,
      odometerDistanceKm: null,
      gpsDistanceKm: 0,
      startLat: 22.8,
      startLng: 88.6,
      endLat: null,
      endLng: null,
      startOdoImage: '',
      endOdoImage: '',
      routePoints: [],
    },
    {
      id: 'a2',
      date: '2026-12-23',
      employeeId: 'e2',
      employeeName: 'Bob',
      positionName: 'ASO',
      startTime: '10:00:00',
      endTime: '23:59:59',
      autoCheckedOut: true,
      vehicleType: '2 Wheeler Vehicle',
      startOdometer: 200,
      endOdometer: null,
      odometerDistanceKm: null,
      gpsDistanceKm: 0,
      startLat: 22.8,
      startLng: 88.6,
      endLat: 22.8,
      endLng: 88.6,
      startOdoImage: '',
      endOdoImage: '',
      routePoints: [],
    },
  ];

  const dec24 = deriveDailyAttendance(staff, att, '2026-12-24');
  assert.equal(dec24.present, 1);
  assert.equal(dec24.absent, 1);
  assert.equal(dec24.onDuty, 1);
  assert.equal(dec24.rows.find((r) => r.employee.id === 'e2')!.status, 'Absent');

  const dec23 = deriveDailyAttendance(staff, att, '2026-12-23');
  assert.equal(dec23.present, 1);
  assert.equal(dec23.autoClosed, 1);
  assert.equal(dec23.rows.find((r) => r.employee.id === 'e1')!.status, 'Absent');
});


