import {
  Activity, ArrowLeftRight, Bell, Boxes, Building2, ChartColumn, CircleUser, ClipboardList, Gauge, House, PackageCheck, PackageMinus,
  PackagePlus, Settings, ShoppingCart, Tags, TriangleAlert, Truck, Users, type LucideIcon,
} from "lucide-react";
import { isStaff, type Role } from "./types";

export interface NavItem { href: string; label: string; short?: string; icon: LucideIcon; group?: string }
const home: NavItem = { href: "/dashboard", label: "Dashboard", short: "Home", icon: House };
const inventory: NavItem = { href: "/inventory", label: "Inventory", icon: Boxes };
const requests: NavItem = { href: "/requests", label: "Restock Requests", short: "Requests", icon: ClipboardList };
const movements: NavItem = { href: "/movements", label: "Stock Movements", icon: ArrowLeftRight };
const reports: NavItem = { href: "/reports", label: "Reports", icon: ChartColumn };
const procurement: NavItem = { href: "/procurement", label: "Purchase Plan", icon: ShoppingCart };
const notifications: NavItem = { href: "/notifications", label: "Notifications", icon: Bell };
const profile: NavItem = { href: "/profile", label: "Profile", icon: CircleUser };
const lowStock: NavItem = { href: "/low-stock", label: "Low Stock", icon: TriangleAlert };

const staff: NavItem[] = [
  home, { ...inventory, label: "Department Stock", short: "Stock" },
  { href: "/usage", label: "Record Usage", short: "Use", icon: PackageMinus },
  { href: "/requests/new", label: "Request Restock", icon: PackagePlus },
  { ...requests, label: "Department Requests" },
  { href: "/receiving", label: "Received Items", short: "Receive", icon: PackageCheck },
  notifications, profile,
];
export const NAV: Record<Role, NavItem[]> = {
  admin: [
    home, inventory, requests, procurement, movements, reports, notifications,
    { href: "/departments", label: "Departments", icon: Building2, group: "Master data" },
    { href: "/categories", label: "Categories", icon: Tags, group: "Master data" },
    { href: "/minimums", label: "Minimum Stock", icon: Gauge, group: "Master data" },
    { href: "/users", label: "User Management", icon: Users, group: "Administration" },
    { href: "/activity", label: "Activity Logs", icon: Activity, group: "Administration" },
    { href: "/settings", label: "Settings", icon: Settings, group: "Administration" },
  ],
  manager: [
    home, inventory, lowStock, requests, { href: "/deliveries", label: "Sending / Deliveries", short: "Deliveries", icon: Truck },
    procurement, movements, reports, notifications, profile,
  ],
  physiotherapist: staff,
  cleaning: staff,
};
/** The four thumb-reach tabs on a phone. Everything else sits under More. */
export const TABS: Record<Role, string[]> = {
  admin: ["/dashboard", "/inventory", "/requests", "/reports"],
  manager: ["/dashboard", "/inventory", "/requests", "/deliveries"],
  physiotherapist: ["/dashboard", "/inventory", "/usage", "/requests"],
  cleaning: ["/dashboard", "/inventory", "/usage", "/requests"],
};

export function canOpen(role: Role, path: string) {
  const under = (p: string) => path === p || path.startsWith(`${p}/`);
  if (under("/profile") || under("/low-stock")) return true;
  if (role !== "admin" && (path === "/inventory/new" || /^\/inventory\/[^/]+\/edit$/.test(path))) return false;
  if (path === "/requests/new") return role === "admin" || isStaff(role);
  if (role === "admin" && under("/deliveries")) return true;
  return NAV[role].some((n) => under(n.href));
}
/** Longest matching entry, so /requests/new doesn't also light up /requests. */
export function activeHref(role: Role, path: string) {
  return NAV[role].map((n) => n.href).filter((h) => path === h || path.startsWith(`${h}/`)).sort((a, b) => b.length - a.length)[0];
}
