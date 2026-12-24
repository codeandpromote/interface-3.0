export type UserRole = 'admin' | 'aso' | 'cse' | 'warehouse' | 'employee';

export type OrderStatus =
  | 'ORDERED'
  | 'CONFIRMED'
  | 'REJECTED'
  | 'PARTIAL LOADING'
  | 'LOADING'
  | 'PARTIAL LOADED'
  | 'LOADED'
  | 'CANCELLED';

export type QrcStatus = 'OPEN' | 'ATTENDED';
export type ModeOfService = 'PHYSICAL' | 'ON CALL' | 'WHATSAPP';
export type PartnerCategory = 'Verified' | 'Proposed';
export type ProductUom = 'MT' | 'Bundle' | 'KG';
export type VehicleType = '2 Wheeler Vehicle' | '4 Wheeler Vehicle' | 'Public Transit';
export type ExpenseStatus = 'Submitted' | 'Approved' | 'Rejected';

export interface BrandingConfig {
  companyName: string;
  appName: string;
  shortName: string;
  logoUrl: string;
  primaryColor: string;
  accentColor: string;
  supportPhone: string;
  supportEmail: string;
  publicBaseUrl: string;
}

export interface Warehouse {
  id: string;
  name: string;
  code: string;
  location: string;
  active: boolean;
}

export interface SystemConfig {
  id: string;
  key: string;
  value: string;
  description: string;
}

export interface Position {
  id: string;
  name: string;
  serialNo: number;
  description: string;
}

export interface RoleAccess {
  positionId: string;
  formAccess: string[];
  appAccess: string[];
  functionAccess: string[];
  otrackEnabled: boolean;
  shiftStart: string;
  shiftEnd: string;
}

export interface Employee {
  id: string;
  name: string;
  code: string;
  department: string;
  positionId: string;
  positionName: string;
  leaderName: string;
  email: string;
  phone: string;
  altPhone: string;
  districtId: string;
  districtName: string;
  address: string;
  city: string;
  landmark: string;
  pinCode: string;
  geoLat: number;
  geoLng: number;
  territories: string[];
  role: UserRole;
  active: boolean;
  todayStatus: 'Present' | 'Absent';
  lastPingLat?: number;
  lastPingLng?: number;
  lastPingTime?: string;
  lastPingDate?: string;
  locationSource?: 'gps' | 'approx';
  assignedWarehouseId?: string;
}

export interface StateEntity {
  id: string;
  name: string;
  description: string;
}

export interface DistrictEntity {
  id: string;
  stateId: string;
  stateName: string;
  name: string;
  description: string;
}

export interface PartnerType {
  id: string;
  name: string;
  serialNo: number;
  description: string;
}

export interface ChannelPartner {
  id: string;
  name: string;
  code: string;
  typeId: string;
  typeName: string;
  category: PartnerCategory;
  assignedEmployeeIds: string[];
  assignedLabels: string[];
  proprietorName: string;
  phone: string;
  altPhone: string;
  districtId: string;
  districtName: string;
  block: string;
  address: string;
  city: string;
  pinCode: string;
  landmark: string;
  addedOn: string;
  addedBy: string;
  geoLat?: number;
  geoLng?: number;
}

export interface Holiday {
  id: string;
  name: string;
  date: string;
}

export interface Notice {
  id: string;
  subject: string;
  fromDate: string;
  toDate: string;
  details: string;
  createdAt: string;
}

export interface ExpenseType {
  id: string;
  name: string;
  serialNo: number;
  description: string;
}

export interface ProductType {
  id: string;
  name: string;
  serialNo: number;
  description: string;
}

export interface Product {
  id: string;
  typeId: string;
  typeName: string;
  name: string;
  uom: ProductUom;
  estKgPerUnit: number;
  description: string;
}

export interface WarehouseStock {
  id: string;
  warehouseId: string;
  warehouseName: string;
  productTypeId: string;
  productTypeName: string;
  productId: string;
  productName: string;
  uom: ProductUom;
  quantity: number;
  updatedAt: string;
}

export interface OrderItem {
  productId: string;
  productName: string;
  typeName: string;
  uom: ProductUom;
  orderedQty: number;
  pendingQty: number;
  loadedQty: number;
}

export interface OrderDispatch {
  id: string;
  truckNumber: string;
  billNumber: string;
  driverName?: string;
  driverNumber?: string;
  loadingPosition: string;
  remarks: string;
  items: { productId: string; productName: string; typeName: string; uom: ProductUom; qty: number }[];
  status: 'LOADING' | 'LOADED';
  createdAt: string;
}

export interface OrderRecord {
  id: string;
  orderDate: string;
  partnerId: string;
  partnerName: string;
  placedById: string;
  placedByName: string;
  isFresh: boolean;
  isUpdated: boolean;
  status: OrderStatus;
  warehouseId: string;
  warehouseName: string;
  remarks: string;
  tmtWeightMt: number;
  superlinksBundles: number;
  items: OrderItem[];
  dispatches: OrderDispatch[];
  completionPct?: number;
  autoClosedAt99?: boolean;
  carriedForwardFromOrderIds?: string[];
  carriedForwardToOrderId?: string;
}

export interface VisitPurpose {
  id: string;
  name: string;
  serialNo: number;
  description: string;
}

export interface VisitPlan {
  id: string;
  planDate: string;
  employeeId: string;
  employeeName: string;
  positionName: string;
  partnerId: string;
  partnerName: string;
  partnerType: string;
  purposeName: string;
  status: 'Planned' | 'Completed' | 'Skipped';
}

export interface RoutePoint {
  lat: number;
  lng: number;
  timestamp: string;
  label: string;
  kind: 'attendance' | 'visit' | 'ping';
  partnerName?: string;
  partnerType?: string;
  phone?: string;
  source?: 'gps' | 'approx';
}

export interface AttendanceRecord {
  id: string;
  date: string;
  employeeId: string;
  employeeName: string;
  positionName: string;
  startTime: string;
  endTime: string;
  vehicleType: VehicleType;
  startOdometer: number | null;
  endOdometer: number | null;
  odometerDistanceKm: number | null;
  gpsDistanceKm: number;
  startLat: number;
  startLng: number;
  endLat: number | null;
  endLng: number | null;
  startOdoImage: string;
  endOdoImage: string;
  routePoints: RoutePoint[];
  autoCheckedOut?: boolean;
  markedAbsentAutoCheckout?: boolean;
  locationSource?: 'gps' | 'approx';
}

export interface VisitRecord {
  id: string;
  employeeId: string;
  employeeName: string;
  positionName: string;
  partnerId: string;
  partnerName: string;
  partnerType: string;
  purposeName: string;
  visitDate: string;
  visitTime: string;
  lat: number;
  lng: number;
  notes: string;
  stockNotes: string;
  competitorNotes: string;
  tonnageEstimate: number;
  locationSource?: 'gps' | 'approx';
  distanceMeters?: number;
  geofenceVerified?: boolean;
}

export interface ExpenseRecord {
  id: string;
  employeeId: string;
  employeeName: string;
  date: string;
  expenseTypeId: string;
  expenseTypeName: string;
  amount: number;
  notes: string;
  receiptImage: string;
  status: ExpenseStatus;
}

export interface QrcTicket {
  id: string;
  ticketNo: string;
  date: string;
  createdAtIso: string;
  daysOpen: number;
  status: QrcStatus;
  name: string;
  contactNo: string;
  serviceType: string;
  serviceRequired: string;
  partnerId: string;
  partnerCode: string;
  dealerName: string;
  dealerPhone: string;
  dealerBlock: string;
  districtName: string;
  assignedEmployeeIds: string[];
  assignedToNames: string[];
  contactDate: string;
  modeOfService: ModeOfService | '';
  notes: string;
}

export interface AppDataState {
  branding: BrandingConfig;
  warehouses: Warehouse[];
  loadingPositions: string[];
  systemConfigs: SystemConfig[];
  positions: Position[];
  roleAccess: RoleAccess[];
  employees: Employee[];
  states: StateEntity[];
  districts: DistrictEntity[];
  partnerTypes: PartnerType[];
  channelPartners: ChannelPartner[];
  holidays: Holiday[];
  notices: Notice[];
  expenseTypes: ExpenseType[];
  productTypes: ProductType[];
  products: Product[];
  warehouseStocks: WarehouseStock[];
  orders: OrderRecord[];
  visitPurposes: VisitPurpose[];
  visitPlans: VisitPlan[];
  attendance: AttendanceRecord[];
  visits: VisitRecord[];
  expenses: ExpenseRecord[];
  qrcTickets: QrcTicket[];
}
