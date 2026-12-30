"use client";
import { useDeferredValue, useState } from "react";
import { DataTable, Empty, Loaded, LoadMore, PageHeader, SearchInput } from "@/components/common";
import { Card } from "@/components/ui/card";
import { formatDateTime, usePages } from "@/lib/client";
import { ROLE_LABEL, type ActivityLog } from "@/lib/types";

export default function ActivityPage() {
  const [search, setSearch] = useState("");
  const pages = usePages<ActivityLog>(`/api/activity?${new URLSearchParams({ search: useDeferredValue(search) })}`);
  return (
    <>
      <PageHeader title="Activity logs" description="A permanent record. Nobody can edit or delete these entries in the app." />
      <SearchInput className="mb-4" value={search} onChange={setSearch} placeholder="Search person or activity" />
      <Card>
        <Loaded data={pages.rows} error={pages.error} retry={pages.retry} empty={<Empty title="No activity found" />}>
          {(rows) => (
            <>
              <DataTable rows={rows} rowKey={(l) => l.id} title={(l) => l.description} mobile={["Date and time", "User", "Role", "Department"]} columns={[
                { label: "Date and time", cell: (l) => formatDateTime(l.createdAt), className: "whitespace-nowrap" }, { label: "Activity", cell: (l) => l.description },
                { label: "User", cell: (l) => l.userName }, { label: "Role", cell: (l) => ROLE_LABEL[l.role] }, { label: "Department", cell: (l) => l.departmentName },
              ]} />
              <LoadMore more={pages.more} busy={pages.loadingMore} onClick={pages.loadMore} />
            </>
          )}
        </Loaded>
      </Card>
    </>
  );
}
