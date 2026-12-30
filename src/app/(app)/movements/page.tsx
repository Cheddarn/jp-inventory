"use client";
import { t } from "@/lib/i18n";
import { useDeferredValue, useState } from "react";
import { Empty, Loaded, LoadMore, PageHeader, SearchInput } from "@/components/common";
import { useMeta } from "@/components/meta";
import { MovementTable } from "@/components/movement-table";
import { Card } from "@/components/ui/card";
import { Select } from "@/components/ui/form";
import { usePages } from "@/lib/client";
import { MOVEMENT_LABEL, type Movement } from "@/lib/types";

export default function MovementsPage() {
  const { departments } = useMeta();
  const [search, setSearch] = useState("");
  const [type, setType] = useState("");
  const [department, setDepartment] = useState("");
  const q = useDeferredValue(search);
  const pages = usePages<Movement>(`/api/movements?${new URLSearchParams({ search: q, type, department })}`);
  return (
    <>
      <PageHeader title={t("Stock movements")} description={t("Every change to every quantity, newest first")} />
      <div className="mb-4 grid grid-cols-2 gap-2 sm:grid-cols-[1fr_auto_auto] [&>select]:bg-card [&>select]:shadow-card">
        <SearchInput className="col-span-2 sm:col-span-1" value={search} onChange={setSearch} placeholder={t("Search item or person")} />
        <Select aria-label={t("Type")} value={type} onChange={(e) => setType(e.target.value)}><option value="">{t("All types")}</option>{Object.entries(MOVEMENT_LABEL).map(([v, l]) => <option key={v} value={v}>{t(l)}</option>)}</Select>
        <Select aria-label={t("Department")} value={department} onChange={(e) => setDepartment(e.target.value)}><option value="">{t("All departments")}</option>{departments.map((d) => <option key={d.id} value={d.id}>{t(d.name)}</option>)}</Select>
      </div>
      <Card>
        <Loaded data={pages.rows} error={pages.error} retry={pages.retry} empty={<Empty title={t("No stock movements found")}>{t("Movements appear when stock is added, used or adjusted.")}</Empty>}>
          {(rows) => <><MovementTable rows={rows} /><LoadMore more={pages.more} busy={pages.loadingMore} onClick={pages.loadMore} /></>}
        </Loaded>
      </Card>
    </>
  );
}
