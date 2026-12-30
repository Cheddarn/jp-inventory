"use client";
import { t } from "@/lib/i18n";
import { Pencil, UserPlus } from "lucide-react";
import { useState } from "react";
import { toast } from "sonner";
import { DataTable, Loaded, PageHeader, SearchInput } from "@/components/common";
import { useMeta } from "@/components/meta";
import { Button } from "@/components/ui/button";
import { Card } from "@/components/ui/card";
import { Dialog } from "@/components/ui/dialog";
import { Field, Input, Select } from "@/components/ui/form";
import { api, refresh, timeAgo, useApi, useSubmit } from "@/lib/client";
import { editUserSchema, newUserSchema } from "@/lib/schemas";
import { isStaff, ROLE_LABEL, ROLES, type Role, type UserRow } from "@/lib/types";

export default function UsersPage() {
  const { departmentNames } = useMeta();
  const { data, error, mutate } = useApi<UserRow[]>("/api/users");
  const [search, setSearch] = useState("");
  const [editing, setEditing] = useState<UserRow | "new" | null>(null);
  const q = search.toLowerCase();
  const status = (u: UserRow) => u.active ? <span className="font-medium text-ok">{t("Active")}</span> : <span className="font-medium text-out">{t("Deactivated")}</span>;
  const edit = (u: UserRow) => <Button variant="outline" size="sm" aria-label={t("Edit {name}", { name: u.name })} onClick={() => setEditing(u)}><Pencil />{t("Edit")}</Button>;
  return (
    <>
      <PageHeader title={t("User management")} action={<Button onClick={() => setEditing("new")}><UserPlus />{t("Add user")}</Button>} />
      <SearchInput className="mb-4" value={search} onChange={setSearch} placeholder={t("Search name or email")} />
      <Card>
        <Loaded data={data?.filter((u) => `${u.name} ${u.email}`.toLowerCase().includes(q))} error={error} retry={mutate} empty={<p className="p-6 text-center text-muted-foreground">{t("No users match your search.")}</p>}>
          {(rows) => (
            <DataTable rows={rows} rowKey={(u) => u.id} title={(u) => <>{u.name}<span className="block truncate text-sm font-normal text-muted-foreground">{u.email}</span></>} aside={edit} mobile={["Role", "Department", "Status", "Last sign-in"]} columns={[
              { label: "Name", cell: (u) => <><span className="block font-semibold">{u.name}</span><span className="text-sm text-muted-foreground">{u.email}</span></> },
              { label: "Role", cell: (u) => t(ROLE_LABEL[u.role]) }, { label: "Department", cell: (u) => (u.departmentId ? departmentNames([u.departmentId]) : t("All")) },
              { label: "Status", cell: status }, { label: "Last sign-in", cell: (u) => (u.lastLoginAt ? timeAgo(u.lastLoginAt) : t("Never")) }, { label: "", cell: edit, numeric: true },
            ]} />
          )}
        </Loaded>
      </Card>
      <Dialog open={editing !== null} onOpenChange={(o) => !o && setEditing(null)} title={editing === "new" ? t("Add user") : t("Edit user")} description={editing && editing !== "new" ? editing.email : undefined}>
        {editing && <Form user={editing === "new" ? null : editing} onDone={() => setEditing(null)} />}
      </Dialog>
    </>
  );
}

function Form({ user, onDone }: { user: UserRow | null; onDone: () => void }) {
  const { departments, me } = useMeta();
  const [f, setF] = useState({ name: user?.name ?? "", email: "", password: "", role: (user?.role ?? "physiotherapist") as Role, departmentId: user?.departmentId ?? "", active: user?.active ?? true });
  const { busy, errors, submit } = useSubmit();
  const self = user?.id === me.id;
  const choices = departments.filter((d) => d.staffRole === f.role);
  const departmentId = isStaff(f.role) ? (choices.some((d) => d.id === f.departmentId) ? f.departmentId : choices[0]?.id ?? null) : null;
  return (
    <form noValidate className="grid gap-5" onSubmit={async (e) => {
      e.preventDefault();
      const ok = user
        ? await submit(editUserSchema, { name: f.name, role: f.role, departmentId, active: f.active, password: f.password || undefined }, (d) => api("PUT", `/api/users/${user.id}`, d))
        : await submit(newUserSchema, { name: f.name, email: f.email.trim(), password: f.password, role: f.role, departmentId }, (d) => api("POST", "/api/users", d));
      if (ok) { toast.success(user ? t("User updated") : t("{name} can now sign in", { name: f.name })); onDone(); await refresh(); }
    }}>
      <Field label={t("Name")} error={errors.name}>{(p) => <Input {...p} value={f.name} autoComplete="off" onChange={(e) => setF({ ...f, name: e.target.value })} />}</Field>
      {!user && <Field label={t("Email")} error={errors.email}>{(p) => <Input {...p} type="email" autoComplete="off" autoCapitalize="none" value={f.email} onChange={(e) => setF({ ...f, email: e.target.value })} />}</Field>}
      <Field label={t("Role")} error={errors.role} hint={self ? t("You can't change your own role") : undefined}>{(p) => <Select {...p} disabled={self} value={f.role} onChange={(e) => setF({ ...f, role: e.target.value as Role })}>{ROLES.map((r) => <option key={r} value={r}>{t(ROLE_LABEL[r])}</option>)}</Select>}</Field>
      {isStaff(f.role) && <Field label={t("Department")} error={errors.departmentId}>{(p) => <Select {...p} value={departmentId ?? ""} onChange={(e) => setF({ ...f, departmentId: e.target.value })}>{choices.map((d) => <option key={d.id} value={d.id}>{t(d.name)}</option>)}</Select>}</Field>}
      <Field label={user ? t("New password") : t("Temporary password")} optional={Boolean(user)} error={errors.password} hint={user ? t("Leave empty to keep the current one. Changing it signs them out.") : t("At least 8 characters. They can change it under Profile.")}>{(p) => <Input {...p} type="password" autoComplete="new-password" value={f.password} onChange={(e) => setF({ ...f, password: e.target.value })} />}</Field>
      {user && !self && <label className="flex min-h-12 cursor-pointer items-center gap-3 rounded-xl bg-muted px-4"><input type="checkbox" className="size-5 accent-primary" checked={f.active} onChange={(e) => setF({ ...f, active: e.target.checked })} />{t("Active, can sign in")}</label>}
      <Button type="submit" busy={busy}>{user ? t("Save changes") : t("Add user")}</Button>
    </form>
  );
}
