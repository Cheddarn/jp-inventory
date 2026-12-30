/** Shared by browser and server. No secrets here. */

export const ROLES = ["admin", "manager", "physiotherapist", "cleaning"] as const;
export type Role = (typeof ROLES)[number];
export type StaffRole = "physiotherapist" | "cleaning";
export const ROLE_LABEL: Record<Role, string> = {
  admin: "Admin",
  manager: "Manager",
  physiotherapist: "Physiotherapist",
  cleaning: "Cleaning Service",
};
export const isManagement = (r: Role) => r === "admin" || r === "manager";
export const isStaff = (r: Role): r is StaffRole => r === "physiotherapist" || r === "cleaning";

export const UNITS = ["Pieces", "Boxes", "Bottles", "Packs", "Rolls", "Liters", "Kilograms", "Sets"] as const;
export type Unit = (typeof UNITS)[number];
export const allowsDecimals = (u: string) => u === "Liters" || u === "Kilograms";

export type StockStatus = "IN_STOCK" | "LOW_STOCK" | "OUT_OF_STOCK";
export const STOCK_LABEL: Record<StockStatus, string> = {
  IN_STOCK: "In stock",
  LOW_STOCK: "Low stock",
  OUT_OF_STOCK: "Out of stock",
};
export function stockStatus(quantity: number, min: number): StockStatus {
  if (quantity <= 0) return "OUT_OF_STOCK";
  return quantity <= min ? "LOW_STOCK" : "IN_STOCK";
}
export const round2 = (n: number) => Math.round((n + Number.EPSILON) * 100) / 100;

export const REQUEST_STATUSES = ["PENDING", "APPROVED", "REJECTED", "SENDING", "RECEIVED", "STOCKED"] as const;
export type RequestStatus = (typeof REQUEST_STATUSES)[number];
export const REQUEST_LABEL: Record<RequestStatus, string> = {
  PENDING: "Pending",
  APPROVED: "Approved",
  REJECTED: "Rejected",
  SENDING: "Sending",
  RECEIVED: "Received",
  STOCKED: "Stocked",
};
export const OPEN_STATUSES: RequestStatus[] = ["PENDING", "APPROVED", "SENDING", "RECEIVED"];
export type RequestAction = "approve" | "reject" | "send" | "receive" | "stock";

/** The only legal moves. Server enforces it; the UI uses it to decide which button to show. */
export const TRANSITIONS: Record<RequestAction, { from: RequestStatus; to: RequestStatus; by: "management" | "department" }> = {
  approve: { from: "PENDING", to: "APPROVED", by: "management" },
  reject: { from: "PENDING", to: "REJECTED", by: "management" },
  send: { from: "APPROVED", to: "SENDING", by: "management" },
  receive: { from: "SENDING", to: "RECEIVED", by: "department" },
  stock: { from: "RECEIVED", to: "STOCKED", by: "department" },
};

export type MovementType = "STOCK_IN" | "STOCK_OUT" | "ADJUSTMENT" | "RESTOCK";
export const MOVEMENT_LABEL: Record<MovementType, string> = {
  STOCK_IN: "Stock in",
  STOCK_OUT: "Stock out",
  ADJUSTMENT: "Adjustment",
  RESTOCK: "Restock",
};

export const PHOTO_KINDS = ["product", "request", "damaged", "empty", "received"] as const;
export type PhotoKind = (typeof PHOTO_KINDS)[number];
export const PHOTO_LABEL: Record<PhotoKind, string> = {
  product: "Product",
  request: "Request photo",
  damaged: "Damaged item",
  empty: "Empty supply",
  received: "Received items",
};
export interface PhotoRef { id: string; kind: PhotoKind }

export interface Me {
  id: string;
  name: string;
  email: string;
  role: Role;
  departmentId: string | null;
}
export interface UserRow extends Me { active: boolean; createdAt: string; lastLoginAt: string | null }

export interface Department {
  id: string; name: string; staffRole: StaffRole; description: string;
  code: string; head: string; phone: string; location: string;
}
export interface Category { id: string; name: string }
export interface Settings { clinicName: string; timezone: string }
export interface Meta { me: Me; departments: Department[]; categories: Category[]; settings: Settings }

export interface Item {
  id: string;
  name: string;
  sku: string;
  categoryId: string;
  description: string;
  quantity: number;
  minStock: number;
  unit: Unit;
  departmentIds: string[];
  location: string;
  /** Buying details. Only sent to Admin and Manager. */
  price?: number | null;
  supplier?: string;
  photoId: string | null;
  status: StockStatus;
  createdAt: string;
  updatedAt: string;
}

export interface Movement {
  id: string;
  itemId: string;
  itemName: string;
  unit: string;
  type: MovementType;
  previousQuantity: number;
  change: number;
  newQuantity: number;
  userId: string;
  userName: string;
  departmentId: string;
  departmentName: string;
  notes: string;
  transactionDate: string;
  requestId: string | null;
  createdAt: string;
}

export interface HistoryEntry {
  status: RequestStatus;
  userId: string;
  userName: string;
  role: Role;
  at: string;
  note: string;
}
export interface RestockRequest {
  id: string;
  code: string;
  itemId: string;
  itemName: string;
  itemSku: string;
  itemPhotoId: string | null;
  unit: string;
  departmentId: string;
  departmentName: string;
  stockAtRequest: number;
  minStock: number;
  quantityRequested: number;
  reason: string;
  photos: PhotoRef[];
  requestedBy: string;
  requestedByName: string;
  status: RequestStatus;
  rejectionReason: string;
  quantityReceived: number | null;
  discrepancy: number | null;
  receivingNotes: string;
  receivedOn: string | null;
  receivedPhotos: PhotoRef[];
  history: HistoryEntry[];
  /** Only sent to Admin and Manager. */
  internalNotes?: { userName: string; at: string; note: string }[];
  createdAt: string;
  updatedAt: string;
}

export interface Notification {
  id: string;
  title: string;
  body: string;
  link: string;
  kind: string;
  read: boolean;
  createdAt: string;
}

export interface ActivityLog {
  id: string;
  userId: string;
  userName: string;
  role: Role;
  departmentId: string | null;
  departmentName: string;
  action: string;
  targetId: string | null;
  description: string;
  createdAt: string;
}

export interface Page<T> { rows: T[]; nextCursor: string | null }

export const REPORT_TYPES = [
  "inventory", "department", "low-stock", "out-of-stock", "movements", "usage", "requests", "activity",
] as const;
export type ReportType = (typeof REPORT_TYPES)[number];
export const REPORT_LABEL: Record<ReportType, string> = {
  inventory: "Complete inventory",
  department: "Inventory by department",
  "low-stock": "Low stock",
  "out-of-stock": "Out of stock",
  movements: "Stock movements",
  usage: "Item usage",
  requests: "Restock requests",
  activity: "User activity",
};
export interface Report {
  type: ReportType;
  columns: { key: string; label: string; numeric?: boolean }[];
  rows: Record<string, string | number>[];
  chart: { title: string; unit: string; data: { name: string; value: number }[] } | null;
  truncated: boolean;
}

/** One line of the purchase plan. */
export interface PlanItem {
  id: string; name: string; sku: string; photoId: string | null; unit: string; departmentIds: string[]; supplier: string; price: number | null;
  quantity: number; minStock: number; status: StockStatus;
  /** Used in the last 30 days, and the daily average that comes from it. */
  used: number; perDay: number;
  /** Asked for by departments and not sent yet. */
  requested: number;
  /** Sent but not in stock yet. */
  incoming: number;
}
export interface Plan { items: PlanItem[]; truncated: boolean }
