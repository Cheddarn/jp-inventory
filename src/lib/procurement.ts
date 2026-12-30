import type { PlanItem } from "./types";

/** Clears floating point dust, so 12.000000001 isn't rounded up to 13. */
const tidy = (n: number) => Math.round(n * 1000) / 1000;

export const COVER_DAYS = [14, 28, 56] as const;

/** What to hold so the item lasts `cover` days without dropping below its minimum. With no usage on record: twice the minimum. */
export const targetStock = (i: Pick<PlanItem, "minStock" | "perDay">, cover: number) =>
  Math.ceil(tidy(i.minStock + (i.perDay > 0 ? i.perDay * cover : i.minStock)));

/** Target, less what is on the shelf or on its way, and never less than departments have already asked for. */
export function toBuy(i: PlanItem, cover: number) {
  const available = i.quantity + i.incoming;
  // An item nobody uses is only worth buying once it is actually low.
  const needed = i.perDay > 0 || available <= i.minStock ? targetStock(i, cover) - available : 0;
  return Math.max(0, Math.ceil(tidy(Math.max(needed, i.requested))));
}

/** Whole days until the shelf is empty at the current pace. Null when there is no usage to go by. */
export const daysLeft = (i: PlanItem) => (i.quantity <= 0 ? 0 : i.perDay > 0 ? Math.floor(tidy(i.quantity / i.perDay)) : null);

export const rupiah = (n: number) => `Rp\u00a0${Math.round(n).toLocaleString("id-ID")}`;
