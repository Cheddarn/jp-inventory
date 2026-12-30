import "server-only";
import type { DocumentData, DocumentReference } from "firebase-admin/firestore";
import type { ActivityLog, Role } from "@/lib/types";
import { col, iso, now } from "./firebase";
import { pageQuery } from "./paging";

/** Works with both a transaction and a batch, so a log is saved with the change it describes or not at all. */
export interface Writer {
  set(ref: DocumentReference, data: DocumentData): unknown;
}
export interface LogActor { id: string; name: string; role: Role; departmentId: string | null; departmentName: string }

export function addLog(w: Writer, actor: LogActor, action: string, targetId: string | null, description: string) {
  const ref = col.logs().doc();
  const at = now();
  w.set(ref, {
    userId: actor.id, userName: actor.name, role: actor.role,
    departmentId: actor.departmentId, departmentName: actor.departmentName,
    action, targetId, description, createdAt: at, sortKey: `${iso(at)}_${ref.id}`,
  });
}

export function toLog(id: string, d: DocumentData): ActivityLog {
  return {
    id, userId: d.userId, userName: d.userName, role: d.role, departmentId: d.departmentId,
    departmentName: d.departmentName, action: d.action, targetId: d.targetId, description: d.description,
    createdAt: iso(d.createdAt),
  };
}

export const listLogs = (cursor: string | null, search: string) =>
  pageQuery({
    collection: col.logs(), key: "sortKey", cursor, map: toLog,
    filter: (l) => !search || `${l.userName} ${l.action} ${l.description}`.toLowerCase().includes(search.toLowerCase()),
  });
