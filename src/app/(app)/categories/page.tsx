"use client";
import { t } from "@/lib/i18n";
import { Pencil, Plus, Trash2 } from "lucide-react";
import { useState } from "react";
import { toast } from "sonner";
import { Empty, PageHeader } from "@/components/common";
import { useMeta } from "@/components/meta";
import { Button } from "@/components/ui/button";
import { Card } from "@/components/ui/card";
import { ConfirmDialog, Dialog } from "@/components/ui/dialog";
import { Field, Input } from "@/components/ui/form";
import { api, attempt, refresh, useSubmit } from "@/lib/client";
import { categorySchema } from "@/lib/schemas";
import type { Category } from "@/lib/types";

export default function CategoriesPage() {
  const { categories } = useMeta();
  const [editing, setEditing] = useState<Category | "new" | null>(null);
  return (
    <>
      <PageHeader title={t("Categories")} description={t("Group items so they are easier to find and report on.")} action={<Button onClick={() => setEditing("new")}><Plus />{t("Add category")}</Button>} />
      <Card>
        {categories.length === 0 ? <Empty title={t("No categories yet")}>{t("Items need a category, so add one first.")}</Empty> : (
          <ul className="divide-y">
            {categories.map((c) => (
              <li key={c.id} className="flex items-center gap-1 py-2 pr-2 pl-4 sm:pl-5">
                <span className="min-w-0 flex-1 font-medium">{t(c.name)}</span>
                <Button variant="ghost" size="icon" aria-label={t("Rename {name}", { name: c.name })} onClick={() => setEditing(c)}><Pencil /></Button>
                <ConfirmDialog destructive title={t("Delete {name}?", { name: c.name })} description={t("You can only delete a category that no item uses.")} confirm={t("Delete category")}
                  trigger={<Button variant="ghost" size="icon" className="text-out" aria-label={t("Delete {name}", { name: c.name })}><Trash2 /></Button>} onConfirm={() => attempt(() => api("DELETE", `/api/categories/${c.id}`), t("Category deleted"))} />
              </li>
            ))}
          </ul>
        )}
      </Card>
      <Dialog open={editing !== null} onOpenChange={(o) => !o && setEditing(null)} title={editing === "new" ? t("Add category") : t("Rename category")}>
        {editing && <Form category={editing === "new" ? null : editing} onDone={() => setEditing(null)} />}
      </Dialog>
    </>
  );
}
function Form({ category, onDone }: { category: Category | null; onDone: () => void }) {
  const [name, setName] = useState(category?.name ?? "");
  const { busy, errors, submit } = useSubmit();
  return (
    <form className="grid gap-5" onSubmit={async (e) => {
      e.preventDefault();
      if (await submit(categorySchema, { name }, (d) => (category ? api("PUT", `/api/categories/${category.id}`, d) : api("POST", "/api/categories", d)))) { toast.success(t("Category saved")); onDone(); await refresh(); }
    }}>
      <Field label={t("Name")} error={errors.name}>{(p) => <Input {...p} value={name} onChange={(e) => setName(e.target.value)} />}</Field>
      <Button type="submit" busy={busy}>{t("Save category")}</Button>
    </form>
  );
}
