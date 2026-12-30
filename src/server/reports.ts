import "server-only";
import { localeOf, translate, type Lang } from "@/lib/i18n";
import {
  isManagement, isStaff, MOVEMENT_LABEL, REQUEST_LABEL, REQUEST_STATUSES, ROLE_LABEL, round2, STOCK_LABEL,
  type Item, type Movement, type Report, type ReportType,
} from "@/lib/types";
import type { Actor } from "./auth";
import { getSettings, listCategories, listDepartments } from "./departments";
import { forbidden } from "./errors";
import { col } from "./firebase";
import { listItems, toMovement } from "./inventory";
import { toLog } from "./logs";
import { allInRange } from "./paging";
import { listOpenRequests, toRequest } from "./requests";
import { listUsers } from "./users";

const CAP = 5000;

export const dayIn = (tz: string, at: Date | string) => new Intl.DateTimeFormat("en-CA", { timeZone: tz }).format(new Date(at));
const stampIn = (tz: string, at: string, l: Lang) =>
  new Intl.DateTimeFormat(localeOf(l), { timeZone: tz, dateStyle: "medium", timeStyle: "short" }).format(new Date(at));

/** The UTC instant at which a calendar day begins in the clinic's time zone. */
export function startOfDay(day: string, tz: string): string {
  const guess = new Date(`${day}T00:00:00Z`).getTime();
  const offset = (t: number) => {
    const p = Object.fromEntries(
      new Intl.DateTimeFormat("en-US", {
        timeZone: tz, hourCycle: "h23", year: "numeric", month: "numeric", day: "numeric", hour: "numeric", minute: "numeric", second: "numeric",
      }).formatToParts(new Date(t)).map((x) => [x.type, Number(x.value)]),
    );
    return Date.UTC(p.year, p.month - 1, p.day, p.hour, p.minute, p.second) - t;
  };
  const first = guess - offset(guess);
  return new Date(guess - offset(first)).toISOString();
}
export function addDays(day: string, n: number) {
  const d = new Date(`${day}T00:00:00Z`);
  d.setUTCDate(d.getUTCDate() + n);
  return d.toISOString().slice(0, 10);
}

export const movementsBetween = (from: string, to: string, departmentId?: string | null) =>
  allInRange({
    collection: col.movements(), key: departmentId ? "departmentKey" : "sortKey",
    prefix: departmentId ? `${departmentId}_` : "", from, to, map: toMovement,
  }, CAP);

const top = (m: Map<string, number>, n = 10) =>
  [...m].map(([name, value]) => ({ name, value: round2(value) })).sort((a, b) => b.value - a.value).slice(0, n);
const tally = <T>(rows: T[], key: (r: T) => string, value: (r: T) => number = () => 1) => {
  const m = new Map<string, number>();
  for (const r of rows) m.set(key(r), (m.get(key(r)) ?? 0) + value(r));
  return m;
};

export interface ReportQuery { type: ReportType; from: string; to: string; departmentId?: string; categoryId?: string }

export async function buildReport(actor: Actor, q: ReportQuery, l: Lang): Promise<Report> {
  const t = (s: string) => translate(l, s);
  const labelled = (r: Report): Report => ({ ...r, columns: r.columns.map((c) => ({ ...c, label: t(c.label) })), chart: r.chart && { ...r.chart, title: t(r.chart.title), unit: t(r.chart.unit) } });
  return labelled(await reportRows(actor, q, l, t));
}

async function reportRows(actor: Actor, q: ReportQuery, l: Lang, t: (s: string) => string): Promise<Report> {
  if (!isManagement(actor.role)) throw forbidden();
  if (q.type === "activity" && actor.role !== "admin") throw forbidden("Only an Admin can see user activity.");
  const [departments, categories, items, { timezone: tz }] = await Promise.all([listDepartments(), listCategories(), listItems(actor), getSettings()]);
  const dept = (id: string) => t(departments.find((d) => d.id === id)?.name ?? "");
  const cat = (id: string) => t(categories.find((c) => c.id === id)?.name ?? "");
  const from = startOfDay(q.from, tz);
  const to = startOfDay(addDays(q.to, 1), tz);
  const inScope = (i: Item) =>
    (!q.departmentId || i.departmentIds.includes(q.departmentId)) && (!q.categoryId || i.categoryId === q.categoryId);
  const categoryItems = q.categoryId ? new Set(items.filter((i) => i.categoryId === q.categoryId).map((i) => i.id)) : null;
  const base = { type: q.type, truncated: false };

  switch (q.type) {
    case "inventory":
    case "low-stock":
    case "out-of-stock":
    case "department": {
      const rows = items.filter(inScope).filter((i) =>
        q.type === "low-stock" ? i.status === "LOW_STOCK" : q.type === "out-of-stock" ? i.status === "OUT_OF_STOCK" : true);
      const columns: Report["columns"] = [
        { key: "name", label: "Product" }, { key: "sku", label: "SKU" }, { key: "category", label: "Category" },
        { key: "department", label: "Department" }, { key: "quantity", label: "Quantity", numeric: true },
        { key: "min", label: "Minimum", numeric: true }, { key: "unit", label: "Unit" }, { key: "status", label: "Status" },
        { key: "location", label: "Location" },
      ];
      const row = (i: Item, department: string) => ({
        name: i.name, sku: i.sku, category: cat(i.categoryId), department, quantity: i.quantity, min: i.minStock,
        unit: t(i.unit), status: t(STOCK_LABEL[i.status]), location: i.location,
      });
      if (q.type === "department") {
        const shown = departments.filter((d) => !q.departmentId || d.id === q.departmentId);
        const perDept = shown.flatMap((d) => rows.filter((i) => i.departmentIds.includes(d.id)).map((i) => row(i, t(d.name))));
        return {
          ...base, columns: [columns[3], ...columns.filter((c) => c.key !== "department")], rows: perDept,
          chart: { title: "Items per department", unit: "items", data: top(tally(perDept, (r) => r.department)) },
        };
      }
      return {
        ...base, columns, rows: rows.map((i) => row(i, i.departmentIds.map(dept).join(", "))),
        chart: rows.length
          ? { title: q.type === "inventory" ? "Items per category" : "Items to restock, by category", unit: "items", data: top(tally(rows, (i) => cat(i.categoryId))) }
          : null,
      };
    }
    case "movements":
    case "usage": {
      const found = await movementsBetween(from, to, q.departmentId);
      const rows = found.rows.filter((m) => !categoryItems || categoryItems.has(m.itemId));
      if (q.type === "movements") {
        return {
          ...base, truncated: found.truncated,
          columns: [
            { key: "at", label: "Date and time" }, { key: "item", label: "Product" }, { key: "type", label: "Type" },
            { key: "previous", label: "Before", numeric: true }, { key: "change", label: "Change", numeric: true },
            { key: "next", label: "After", numeric: true }, { key: "unit", label: "Unit" }, { key: "user", label: "User" },
            { key: "department", label: "Department" }, { key: "notes", label: "Notes" },
          ],
          rows: rows.map((m) => ({
            at: stampIn(tz, m.createdAt, l), item: m.itemName, type: t(MOVEMENT_LABEL[m.type]), previous: m.previousQuantity, change: m.change,
            next: m.newQuantity, unit: t(m.unit), user: m.userName, department: t(m.departmentName), notes: t(m.notes),
          })),
          chart: rows.length ? { title: "Transactions per day", unit: "transactions", data: [...tally(rows, (m) => dayIn(tz, m.createdAt))].map(([name, value]) => ({ name, value })).sort((a, b) => a.name.localeCompare(b.name)).slice(-31) } : null,
        };
      }
      const groups = new Map<string, { m: Movement; used: number; times: number }>();
      for (const m of rows.filter((x) => x.type === "STOCK_OUT")) {
        const key = `${m.itemId}|${m.departmentId}`;
        const g = groups.get(key) ?? { m, used: 0, times: 0 };
        g.used = round2(g.used - m.change);
        g.times++;
        groups.set(key, g);
      }
      const usage = [...groups.values()].sort((a, b) => b.times - a.times);
      return {
        ...base, truncated: found.truncated,
        columns: [
          { key: "item", label: "Product" }, { key: "department", label: "Department" }, { key: "used", label: "Quantity used", numeric: true },
          { key: "unit", label: "Unit" }, { key: "times", label: "Times recorded", numeric: true },
        ],
        rows: usage.map((g) => ({ item: g.m.itemName, department: t(g.m.departmentName), used: g.used, unit: t(g.m.unit), times: g.times })),
        // Counts, not quantities: adding boxes to liters would mean nothing.
        chart: usage.length ? { title: "Most used items, by times recorded", unit: "times", data: top(tally(usage, (g) => g.m.itemName, (g) => g.times)) } : null,
      };
    }
    case "requests": {
      const found = await allInRange({
        collection: col.requests(), key: q.departmentId ? "departmentKey" : "sortKey", prefix: q.departmentId ? `${q.departmentId}_` : "",
        from, to, map: (id, d) => toRequest(id, d, actor),
      }, CAP);
      const rows = found.rows.filter((r) => !categoryItems || categoryItems.has(r.itemId));
      const byStatus = tally(rows, (r) => r.status);
      return {
        ...base, truncated: found.truncated,
        columns: [
          { key: "code", label: "Request" }, { key: "at", label: "Requested" }, { key: "item", label: "Product" },
          { key: "department", label: "Department" }, { key: "by", label: "Requested by" }, { key: "requested", label: "Requested", numeric: true },
          { key: "received", label: "Received", numeric: true }, { key: "difference", label: "Difference", numeric: true },
          { key: "unit", label: "Unit" }, { key: "status", label: "Status" }, { key: "reason", label: "Reason" },
        ],
        rows: rows.map((r) => ({
          code: r.code, at: stampIn(tz, r.createdAt, l), item: r.itemName, department: t(r.departmentName), by: r.requestedByName,
          requested: r.quantityRequested, received: r.quantityReceived ?? "", difference: r.discrepancy ?? "", unit: t(r.unit),
          status: t(REQUEST_LABEL[r.status]), reason: r.reason,
        })),
        chart: rows.length ? { title: "Requests by status", unit: "requests", data: REQUEST_STATUSES.map((s) => ({ name: t(REQUEST_LABEL[s]), value: byStatus.get(s) ?? 0 })) } : null,
      };
    }
    case "activity": {
      const found = await allInRange({ collection: col.logs(), key: "sortKey", from, to, map: toLog(l) }, CAP);
      const rows = found.rows.filter((x) => !q.departmentId || x.departmentId === q.departmentId);
      return {
        ...base, truncated: found.truncated,
        columns: [
          { key: "at", label: "Date and time" }, { key: "user", label: "User" }, { key: "role", label: "Role" },
          { key: "department", label: "Department" }, { key: "description", label: "Activity" },
        ],
        rows: rows.map((x) => ({ at: stampIn(tz, x.createdAt, l), user: x.userName, role: t(ROLE_LABEL[x.role]), department: t(x.departmentName), description: x.description })),
        chart: rows.length ? { title: "Actions per user", unit: "actions", data: top(tally(rows, (x) => x.userName)) } : null,
      };
    }
  }
}

const CHART_DAYS = 14;

/** One payload for all four dashboards. Staff only ever get their own department's rows. */
export async function buildDashboard(actor: Actor) {
  const [items, open, departments, settings] = await Promise.all([listItems(actor), listOpenRequests(actor), listDepartments(), getSettings()]);
  const today = dayIn(settings.timezone, new Date());
  const firstDay = addDays(today, -(CHART_DAYS - 1));
  const scope = isStaff(actor.role) ? actor.departmentId : null;
  const [{ rows: movements }, recentRequests, users] = await Promise.all([
    movementsBetween(startOfDay(firstDay, settings.timezone), startOfDay(addDays(today, 1), settings.timezone), scope),
    allInRange({
      collection: col.requests(), key: scope ? "departmentKey" : "sortKey", prefix: scope ? `${scope}_` : "",
      map: (id, d) => toRequest(id, d, actor),
    }, 40),
    actor.role === "admin" ? listUsers() : Promise.resolve(null),
  ]);
  const days = Array.from({ length: CHART_DAYS }, (_, i) => ({ day: addDays(firstDay, i), in: 0, out: 0 }));
  const byDay = new Map(days.map((d) => [d.day, d]));
  for (const m of movements) {
    const d = byDay.get(dayIn(settings.timezone, m.createdAt));
    if (d) d[m.change >= 0 ? "in" : "out"]++;
  }
  const status = (s: Item["status"]) => items.filter((i) => i.status === s).length;
  const requests = (s: string) => open.filter((r) => r.status === s).length;
  const priority = { OUT_OF_STOCK: 0, LOW_STOCK: 1, IN_STOCK: 2 };
  const withOpenRequest = new Set(open.map((r) => r.itemId));
  // Quantity against minimum, so boxes, bottles and liters can share one chart.
  const levels = items.filter((i) => i.minStock > 0).sort((a, b) => a.quantity / a.minStock - b.quantity / b.minStock || a.name.localeCompare(b.name))
    .slice(0, 10).map(({ id, name, quantity, minStock, unit, status: s }) => ({ id, name, quantity, minStock, unit, status: s }));
  return {
    levels,
    counts: {
      items: items.length, quantity: round2(items.reduce((n, i) => n + i.quantity, 0)),
      inStock: status("IN_STOCK"), low: status("LOW_STOCK"), out: status("OUT_OF_STOCK"),
      pending: requests("PENDING"), approved: requests("APPROVED"), sending: requests("SENDING"), received: requests("RECEIVED"),
      departments: departments.length, users: users?.filter((u) => u.active).length ?? null,
    },
    attention: items.filter((i) => i.status !== "IN_STOCK")
      .sort((a, b) => priority[a.status] - priority[b.status] || a.name.localeCompare(b.name))
      .slice(0, 6).map((i) => ({ ...i, hasOpenRequest: withOpenRequest.has(i.id) })),
    openRequests: open.slice(0, 20),
    recentRequests: recentRequests.rows.sort((a, b) => b.updatedAt.localeCompare(a.updatedAt)).slice(0, 5),
    recentlyStocked: recentRequests.rows.filter((r) => r.status === "STOCKED").slice(0, 5),
    recentMovements: movements.slice(0, 6),
    recentUsage: movements.filter((m) => m.type === "STOCK_OUT").slice(0, 5),
    chart: days,
    departments: isStaff(actor.role) ? [] : departments.map((d) => {
      const own = items.filter((i) => i.departmentIds.includes(d.id));
      return {
        id: d.id, name: d.name, items: own.length, ok: own.filter((i) => i.status === "IN_STOCK").length,
        low: own.filter((i) => i.status === "LOW_STOCK").length, out: own.filter((i) => i.status === "OUT_OF_STOCK").length,
      };
    }),
  };
}
export type Dashboard = Awaited<ReturnType<typeof buildDashboard>>;
