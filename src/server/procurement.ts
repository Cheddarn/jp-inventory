import "server-only";
import { round2, type Plan } from "@/lib/types";
import type { Actor } from "./auth";
import { getSettings } from "./departments";
import { listItems } from "./inventory";
import { addDays, dayIn, movementsBetween, startOfDay } from "./reports";
import { listOpenRequests } from "./requests";

const WINDOW = 30;

/** The facts behind the purchase plan. The amounts to buy are worked out from these in lib/procurement.ts. */
export async function purchasePlan(actor: Actor): Promise<Plan> {
  const { timezone } = await getSettings();
  const today = dayIn(timezone, new Date());
  const [items, open, movements] = await Promise.all([
    listItems(actor), listOpenRequests(actor),
    movementsBetween(startOfDay(addDays(today, -(WINDOW - 1)), timezone), startOfDay(addDays(today, 1), timezone)),
  ]);
  const used = new Map<string, number>(), requested = new Map<string, number>(), incoming = new Map<string, number>();
  const add = (m: Map<string, number>, id: string, n: number) => m.set(id, round2((m.get(id) ?? 0) + n));
  for (const x of movements.rows) if (x.type === "STOCK_OUT") add(used, x.itemId, -x.change);
  for (const r of open) {
    if (r.status === "PENDING" || r.status === "APPROVED") add(requested, r.itemId, r.quantityRequested);
    else add(incoming, r.itemId, r.quantityReceived ?? r.quantityRequested);
  }
  return {
    truncated: movements.truncated,
    items: items.map((i) => {
      // A new item's usage is averaged over the days it has existed, but at least a week, so one busy day doesn't cause a huge order.
      const days = Math.min(WINDOW, Math.max(7, Math.ceil((Date.now() - new Date(i.createdAt).getTime()) / 86_400_000)));
      return {
        id: i.id, name: i.name, sku: i.sku, photoId: i.photoId, unit: i.unit, departmentIds: i.departmentIds, supplier: i.supplier ?? "", price: i.price ?? null,
        quantity: i.quantity, minStock: i.minStock, status: i.status, used: used.get(i.id) ?? 0, perDay: (used.get(i.id) ?? 0) / days,
        requested: requested.get(i.id) ?? 0, incoming: incoming.get(i.id) ?? 0,
      };
    }),
  };
}
