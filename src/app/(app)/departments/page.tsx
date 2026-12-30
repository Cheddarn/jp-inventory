"use client";
import { Pencil, Plus, Trash2 } from "lucide-react";
import { useState } from "react";
import { toast } from "sonner";
import { PageHeader } from "@/components/common";
import { useMeta } from "@/components/meta";
import { Button } from "@/components/ui/button";
import { Card } from "@/components/ui/card";
import { ConfirmDialog, Dialog } from "@/components/ui/dialog";
import { Field, Input, Select } from "@/components/ui/form";
import { api, attempt, refresh, useApi, useSubmit } from "@/lib/client";
import { departmentSchema } from "@/lib/schemas";
import { ROLE_LABEL, type Department, type Item, type UserRow } from "@/lib/types";

export default function DepartmentsPage() {
  const { departments } = useMeta();
  const { data: users } = useApi<UserRow[]>("/api/users");
  const { data: items } = useApi<Item[]>("/api/items");
  const [editing, setEditing] = useState<Department | "new" | null>(null);
  return (
    <>
      <PageHeader title="Departments" description="Each department sees only its own stock and requests." action={<Button onClick={() => setEditing("new")}><Plus />Add department</Button>} />
      <div className="grid gap-4 sm:grid-cols-2">
        {departments.map((d) => (
          <Card key={d.id} className="p-4 sm:p-5">
            <div className="flex items-start justify-between gap-2">
              <h2 className="text-lg font-bold">{d.name}</h2>
              <div className="-mt-1.5 -mr-2 flex">
                <Button variant="ghost" size="icon" aria-label={`Edit ${d.name}`} onClick={() => setEditing(d)}><Pencil /></Button>
                <ConfirmDialog destructive title={`Delete ${d.name}?`} description="Move its items and users to another department first." confirm="Delete department"
                  trigger={<Button variant="ghost" size="icon" className="text-out" aria-label={`Delete ${d.name}`}><Trash2 /></Button>} onConfirm={() => attempt(() => api("DELETE", `/api/departments/${d.id}`), "Department deleted")} />
              </div>
            </div>
            {d.description && <p className="mt-1 text-muted-foreground">{d.description}</p>}
            <dl className="mt-3 grid grid-cols-3 gap-3">
              {[["Staff role", ROLE_LABEL[d.staffRole]], ["Users", users?.filter((u) => u.departmentId === d.id && u.active).length ?? "–"], ["Items", items?.filter((i) => i.departmentIds.includes(d.id)).length ?? "–"]].map(([k, v]) => <div key={k}><dt className="text-sm text-muted-foreground">{k}</dt><dd className="nums font-medium">{v}</dd></div>)}
            </dl>
          </Card>
        ))}
      </div>
      <Dialog open={editing !== null} onOpenChange={(o) => !o && setEditing(null)} title={editing === "new" ? "Add department" : "Edit department"}>
        {editing && <Form department={editing === "new" ? null : editing} onDone={() => setEditing(null)} />}
      </Dialog>
    </>
  );
}
function Form({ department, onDone }: { department: Department | null; onDone: () => void }) {
  const [f, setF] = useState({ name: department?.name ?? "", staffRole: department?.staffRole ?? "physiotherapist", description: department?.description ?? "" });
  const { busy, errors, submit } = useSubmit();
  return (
    <form className="grid gap-5" onSubmit={async (e) => {
      e.preventDefault();
      if (await submit(departmentSchema, f, (d) => (department ? api("PUT", `/api/departments/${department.id}`, d) : api("POST", "/api/departments", d)))) { toast.success("Department saved"); onDone(); await refresh(); }
    }}>
      <Field label="Name" error={errors.name}>{(p) => <Input {...p} value={f.name} onChange={(e) => setF({ ...f, name: e.target.value })} />}</Field>
      <Field label="Staffed by" error={errors.staffRole} hint="Only users with this role can be assigned here">{(p) => <Select {...p} value={f.staffRole} onChange={(e) => setF({ ...f, staffRole: e.target.value as Department["staffRole"] })}><option value="physiotherapist">Physiotherapist</option><option value="cleaning">Cleaning Service</option></Select>}</Field>
      <Field label="Description" optional error={errors.description}>{(p) => <Input {...p} value={f.description} onChange={(e) => setF({ ...f, description: e.target.value })} />}</Field>
      <Button type="submit" busy={busy}>Save department</Button>
    </form>
  );
}
