"use client";
import { createContext, useContext } from "react";
import useSWR from "swr";
import { api } from "@/lib/client";
import { isManagement, isStaff, type Meta } from "@/lib/types";

const Ctx = createContext<Meta | null>(null);
export function MetaProvider({ initial, children }: { initial: Meta; children: React.ReactNode }) {
  const { data } = useSWR<Meta>("/api/meta", (u: string) => api<Meta>("GET", u), { fallbackData: initial, revalidateOnMount: false });
  return <Ctx.Provider value={data ?? initial}>{children}</Ctx.Provider>;
}
export function useMeta() {
  const meta = useContext(Ctx);
  if (!meta) throw new Error("useMeta outside MetaProvider");
  const { role } = meta.me;
  return {
    ...meta, isAdmin: role === "admin", isManagement: isManagement(role), isStaff: isStaff(role),
    departmentNames: (ids: string[]) => ids.map((id) => meta.departments.find((d) => d.id === id)?.name).filter(Boolean).join(", "),
    categoryName: (id: string) => meta.categories.find((c) => c.id === id)?.name ?? "Uncategorised",
  };
}
