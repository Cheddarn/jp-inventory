"use client";
import { t } from "@/lib/i18n";
import { Plus } from "lucide-react";
import Link from "next/link";
import { useSearchParams } from "next/navigation";
import { useDeferredValue, useState } from "react";
import { Chips, Empty, Loaded, LoadMore, PageHeader, SearchInput } from "@/components/common";
import { useMeta } from "@/components/meta";
import { RequestActions, RequestRow, useRequestActions } from "@/components/request-parts";
import { Button } from "@/components/ui/button";
import { Card } from "@/components/ui/card";
import { Select } from "@/components/ui/form";
import { useApi, usePages } from "@/lib/client";
import { canOpen } from "@/lib/nav";
import { OPEN_STATUSES, REQUEST_LABEL, REQUEST_STATUSES, type RestockRequest } from "@/lib/types";

type Tab = (typeof OPEN_STATUSES)[number] | "OPEN" | "ALL";

export default function RequestsPage() {
  const { me, isStaff } = useMeta();
  const params = useSearchParams();
  const open = useApi<RestockRequest[]>("/api/requests?open=1", { refreshInterval: 60_000 });
  const initial = params.get("status") as Tab | null;
  const [tab, setTab] = useState<Tab>(initial && [...OPEN_STATUSES, "ALL"].includes(initial) ? initial : isStaff ? "OPEN" : "PENDING");
  const count = (s: string) => open.data?.filter((r) => r.status === s).length ?? 0;
  const rows = open.data?.filter((r) => tab === "OPEN" || r.status === tab);
  return (
    <>
      <PageHeader title={isStaff ? t("Department requests") : t("Restock requests")} action={canOpen(me.role, "/requests/new") && <Button asChild><Link href="/requests/new"><Plus />{t("Request restock")}</Link></Button>} />
      <div className="mb-4">
        <Chips<Tab> label={t("Request status")} value={tab} onChange={setTab} options={[
          ...(isStaff ? [{ value: "OPEN" as const, label: "In progress", count: open.data?.length ?? 0 }] : []),
          ...OPEN_STATUSES.map((s) => ({ value: s, label: t(REQUEST_LABEL[s]), count: count(s) })), { value: "ALL", label: "History" },
        ]} />
      </div>
      {tab === "ALL" ? <History /> : (
        <Card>
          <Loaded data={rows} error={open.error} retry={open.mutate} empty={<Empty title={tab === "OPEN" ? t("No requests in progress") : t("No requests with status {status}", { status: t(REQUEST_LABEL[tab]).toLowerCase() })}>{tab === "PENDING" && !isStaff ? t("New requests from departments appear here.") : t("Finished requests are under History.")}</Empty>}>
            {(list) => <ul className="divide-y">{list.map((r) => <Row key={r.id} request={r} />)}</ul>}
          </Loaded>
        </Card>
      )}
    </>
  );
}
function Row({ request }: { request: RestockRequest }) {
  const actions = useRequestActions(request);
  return <RequestRow request={request} action={actions.length ? <RequestActions request={request} size="sm" /> : undefined} />;
}

function History() {
  const { isStaff, departments } = useMeta();
  const [search, setSearch] = useState("");
  const [status, setStatus] = useState("");
  const [department, setDepartment] = useState("");
  const q = useDeferredValue(search);
  const pages = usePages<RestockRequest>(`/api/requests?${new URLSearchParams({ search: q, status, department })}`);
  return (
    <>
      <div className="mb-4 grid gap-2 sm:grid-cols-[1fr_auto_auto] [&>select]:bg-card [&>select]:shadow-card">
        <SearchInput value={search} onChange={setSearch} placeholder={t("Search item, person or request number")} />
        <Select aria-label={t("Status")} value={status} onChange={(e) => setStatus(e.target.value)}><option value="">{t("Any status")}</option>{REQUEST_STATUSES.map((s) => <option key={s} value={s}>{t(REQUEST_LABEL[s])}</option>)}</Select>
        {!isStaff && <Select aria-label={t("Department")} value={department} onChange={(e) => setDepartment(e.target.value)}><option value="">{t("All departments")}</option>{departments.map((d) => <option key={d.id} value={d.id}>{t(d.name)}</option>)}</Select>}
      </div>
      <Card>
        <Loaded data={pages.rows} error={pages.error} retry={pages.retry} empty={<Empty title={t("No requests found")}>{t("Try a different search or status.")}</Empty>}>
          {(rows) => <><ul className="divide-y">{rows.map((r) => <RequestRow key={r.id} request={r} />)}</ul><LoadMore more={pages.more} busy={pages.loadingMore} onClick={pages.loadMore} /></>}
        </Loaded>
      </Card>
    </>
  );
}
