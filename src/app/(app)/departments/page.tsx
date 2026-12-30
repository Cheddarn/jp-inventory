"use client";
import { t } from "@/lib/i18n";
import { MapPin, Pencil, Phone, Plus, Trash2, UserRound } from "lucide-react";
import Link from "next/link";
import { useState } from "react";
import { toast } from "sonner";
import { Empty, PageHeader, SearchInput } from "@/components/common";
import { useMeta } from "@/components/meta";
import { Button } from "@/components/ui/button";
import { Card } from "@/components/ui/card";
import { ConfirmDialog, Dialog } from "@/components/ui/dialog";
import { Field, Input, Select, Textarea } from "@/components/ui/form";
import { api, attempt, refresh, useApi, useSubmit } from "@/lib/client";
import { departmentSchema } from "@/lib/schemas";
import { ROLE_LABEL, type Department, type Item, type UserRow } from "@/lib/types";

export default function DepartmentsPage() {
  const { departments } = useMeta();
  const { data: users } = useApi<UserRow[]>("/api/users");
  const { data: items } = useApi<Item[]>("/api/items");
  const [search, setSearch] = useState("");
  const [editing, setEditing] = useState<Department | "new" | null>(null);
  const q = search.trim().toLowerCase();
  const rows = departments.filter((d) => !q || `${d.name} ${d.code} ${d.head}`.toLowerCase().includes(q));
  return (
    <>
      <PageHeader title={t("Departments")} description={t("Each department sees only its own stock and requests.")} action={<Button onClick={() => setEditing("new")}><Plus />{t("Add department")}</Button>} />
      {departments.length > 4 && <SearchInput className="mb-4" value={search} onChange={setSearch} placeholder={t("Search name, code or person")} />}
      {rows.length === 0 && <Card><Empty title={t("No departments match")}>{t("Try a different name or code.")}</Empty></Card>}
      <div className="grid gap-4 lg:grid-cols-2">
        {rows.map((d) => {
          const own = items?.filter((i) => i.departmentIds.includes(d.id));
          const low = own?.filter((i) => i.status !== "IN_STOCK").length;
          const staff = users?.filter((u) => u.departmentId === d.id && u.active);
          const facts = [[UserRound, d.head], [Phone, d.phone], [MapPin, d.location]] as const;
          return (
            <Card key={d.id} className="flex flex-col p-5">
              <div className="flex items-start gap-3.5">
                <span className="grid h-12 min-w-12 place-items-center rounded-2xl bg-primary px-2 text-sm font-bold text-mint">{d.code || d.name.slice(0, 2).toUpperCase()}</span>
                <div className="min-w-0 flex-1"><h2 className="text-lg leading-snug font-bold">{t(d.name)}</h2><p className="text-sm text-muted-foreground">{t("Staffed by {role}", { role: t(ROLE_LABEL[d.staffRole]) })}</p></div>
                <div className="-mt-1 -mr-2 flex">
                  <Button variant="ghost" size="icon" aria-label={t("Edit {name}", { name: t(d.name) })} onClick={() => setEditing(d)}><Pencil /></Button>
                  <ConfirmDialog destructive title={t("Delete {name}?", { name: t(d.name) })} description={t("Move its items and users to another department first.")} confirm={t("Delete department")}
                    trigger={<Button variant="ghost" size="icon" className="text-out" aria-label={t("Delete {name}", { name: t(d.name) })}><Trash2 /></Button>} onConfirm={() => attempt(() => api("DELETE", `/api/departments/${d.id}`), t("Department deleted"))} />
                </div>
              </div>
              {facts.some(([, v]) => v) && <ul className="mt-4 grid gap-2 text-[15px]">{facts.map(([Icon, v], i) => v && <li key={i} className="flex items-center gap-2.5"><Icon className="size-4 shrink-0 text-muted-foreground" aria-hidden />{v}</li>)}</ul>}
              {d.description && <p className="mt-3 text-[15px] text-muted-foreground">{d.description}</p>}
              <div className="mt-auto grid grid-cols-3 gap-2 pt-5">
                {([[t("Items"), own?.length, `/inventory?department=${d.id}`], [t("To restock"), low, `/inventory?department=${d.id}`], [t("Staff"), staff?.length, "/users"]] as const).map(([label, n, href]) => (
                  <Link key={label} href={href} className="rounded-2xl bg-background px-3 py-2.5 transition-colors hover:bg-muted"><span className="nums block text-xl font-bold">{n ?? "–"}</span><span className="text-sm text-muted-foreground">{label}</span></Link>
                ))}
              </div>
            </Card>
          );
        })}
      </div>
      <Dialog open={editing !== null} onOpenChange={(o) => !o && setEditing(null)} title={editing === "new" ? t("Add department") : t("Edit department")}>
        {editing && <Form department={editing === "new" ? null : editing} onDone={() => setEditing(null)} />}
      </Dialog>
    </>
  );
}

function Form({ department, onDone }: { department: Department | null; onDone: () => void }) {
  const [f, setF] = useState({
    name: department?.name ?? "", code: department?.code ?? "", staffRole: department?.staffRole ?? "physiotherapist", head: department?.head ?? "",
    phone: department?.phone ?? "", location: department?.location ?? "", description: department?.description ?? "",
  });
  const { busy, errors, submit } = useSubmit();
  const text = (key: "name" | "code" | "head" | "phone" | "location") => ({ value: f[key], onChange: (e: React.ChangeEvent<HTMLInputElement>) => setF({ ...f, [key]: e.target.value }) });
  return (
    <form className="grid grid-cols-2 gap-x-3 gap-y-5" onSubmit={async (e) => {
      e.preventDefault();
      if (await submit(departmentSchema, f, (d) => (department ? api("PUT", `/api/departments/${department.id}`, d) : api("POST", "/api/departments", d)))) { toast.success(t("Department saved")); onDone(); await refresh(); }
    }}>
      <Field label={t("Name")} error={errors.name} className="col-span-2">{(p) => <Input {...p} {...text("name")} />}</Field>
      <Field label={t("Code")} error={errors.code} hint={t("Short, like PHY")}>{(p) => <Input {...p} {...text("code")} autoCapitalize="characters" maxLength={10} />}</Field>
      <Field label={t("Staffed by")} error={errors.staffRole} hint={t("The role that can join")}>{(p) => <Select {...p} value={f.staffRole} onChange={(e) => setF({ ...f, staffRole: e.target.value as Department["staffRole"] })}><option value="physiotherapist">{t("Physiotherapist")}</option><option value="cleaning">{t("Cleaning Service")}</option></Select>}</Field>
      <Field label={t("Person in charge")} optional error={errors.head} className="col-span-2">{(p) => <Input {...p} {...text("head")} />}</Field>
      <Field label={t("Phone")} optional error={errors.phone} className="col-span-2 sm:col-span-1">{(p) => <Input {...p} type="tel" {...text("phone")} />}</Field>
      <Field label={t("Location")} optional error={errors.location} className="col-span-2 sm:col-span-1">{(p) => <Input {...p} placeholder={t("Floor 2, room 4")} {...text("location")} />}</Field>
      <Field label={t("Notes")} optional error={errors.description} className="col-span-2">{(p) => <Textarea {...p} rows={2} value={f.description} onChange={(e) => setF({ ...f, description: e.target.value })} />}</Field>
      <Button type="submit" busy={busy} className="col-span-2">{t("Save department")}</Button>
    </form>
  );
}
