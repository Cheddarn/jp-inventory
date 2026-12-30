import "server-only";
import type { CollectionReference, DocumentData, Query } from "firebase-admin/firestore";
import type { Page } from "@/lib/types";

/**
 * Every feed document carries a sortable text key such as "<department>_<time>_<id>".
 * A range on that one field gives "this department, newest first, between two dates"
 * without composite indexes, so there is nothing to deploy to Firestore.
 */
interface Options<T> {
  collection: CollectionReference;
  key: string;
  prefix?: string;
  from?: string;
  to?: string;
  cursor?: string | null;
  size?: number;
  map: (id: string, d: DocumentData) => T;
  filter?: (row: T) => boolean;
}

export function rangeQuery({ collection, key, prefix = "", from, to }: Pick<Options<unknown>, "collection" | "key" | "prefix" | "from" | "to">): Query {
  return collection
    .where(key, ">=", prefix + (from ?? ""))
    .where(key, "<", to ? prefix + to : prefix + "\uf8ff")
    .orderBy(key, "desc");
}

const BATCH = 60;
const MAX_BATCHES = 12;

export async function pageQuery<T>(o: Options<T>): Promise<Page<T>> {
  const size = o.size ?? 30;
  const base = rangeQuery(o);
  const rows: T[] = [];
  let cursor = o.cursor || null;
  for (let i = 0; i < MAX_BATCHES; i++) {
    const snap = await (cursor ? base.startAfter(cursor) : base).limit(BATCH).get();
    for (const doc of snap.docs) {
      const row = o.map(doc.id, doc.data());
      if (o.filter && !o.filter(row)) { cursor = doc.get(o.key); continue; }
      if (rows.length === size) return { rows, nextCursor: cursor };
      rows.push(row);
      cursor = doc.get(o.key);
    }
    if (snap.size < BATCH) return { rows, nextCursor: null };
  }
  return { rows, nextCursor: cursor };
}

/** Everything in a range, up to a safety cap. Used by reports and charts. */
export async function allInRange<T>(o: Options<T>, cap: number): Promise<{ rows: T[]; truncated: boolean }> {
  const snap = await rangeQuery(o).limit(cap + 1).get();
  const rows = snap.docs.slice(0, cap).map((d) => o.map(d.id, d.data())).filter(o.filter ?? (() => true));
  return { rows, truncated: snap.size > cap };
}
