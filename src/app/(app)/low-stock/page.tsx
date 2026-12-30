"use client";
import { t } from "@/lib/i18n";
import { BellRing, CircleCheck, ShoppingCart } from "lucide-react";
import Link from "next/link";
import { useState } from "react";
import { Chips, Empty, Loaded, PageHeader } from "@/components/common";
import { useMeta } from "@/components/meta";
import { Photo } from "@/components/photos";
import { StockBadge, StockGauge } from "@/components/stock";
import { Button } from "@/components/ui/button";
import { Card } from "@/components/ui/card";
import { amount, api, attempt, formatNumber, useApi } from "@/lib/client";
import type { Item, RestockRequest } from "@/lib/types";

export default function LowStockPage() {
  const { isManagement, isAdmin, departmentNames } = useMeta();
  const items = useApi<Item[]>("/api/items");
  const open = useApi<RestockRequest[]>("/api/requests?open=1");
  const [show, setShow] = useState<"all" | "LOW_STOCK" | "OUT_OF_STOCK">("all");
  const [reminded, setReminded] = useState<string[]>([]);
  const low = items.data?.filter((i) => i.status !== "IN_STOCK").sort((a, b) => a.quantity / (a.minStock || 1) - b.quantity / (b.minStock || 1));
  const rows = low?.filter((i) => show === "all" || i.status === show);
  const count = (s: string) => low?.filter((i) => i.status === s).length ?? 0;
  return (
    <>
      <PageHeader title={t("Low Stock")} description={t("Items at or below their minimum level, most urgent first")} action={isManagement && <Button asChild><Link href="/procurement"><ShoppingCart />{t("Purchase Plan")}</Link></Button>} />
      <div className="mb-4"><Chips label={t("Stock status")} value={show} onChange={setShow} options={[{ value: "all", label: "All", count: low?.length ?? 0 }, { value: "OUT_OF_STOCK", label: "Out of stock", count: count("OUT_OF_STOCK") }, { value: "LOW_STOCK", label: "Low stock", count: count("LOW_STOCK") }]} /></div>
      <Card>
        <Loaded data={rows} error={items.error} retry={items.mutate} empty={<Empty icon={CircleCheck} title={t("Nothing to restock")}>{t("Every item here is above its minimum.")}</Empty>}>
          {(list) => (
            <ul className="divide-y">
              {list.map((i) => {
                const request = open.data?.find((r) => r.itemId === i.id);
                return (
                  <li key={i.id} className="flex flex-wrap items-center gap-x-4 gap-y-3 p-4 sm:px-5">
                    <Link href={`/inventory/${i.id}`} className="group flex min-w-0 flex-1 basis-72 items-center gap-3.5">
                      <Photo id={i.photoId} alt={i.name} className="size-16 shrink-0" />
                      <span className="grid min-w-0 flex-1 gap-1.5">
                        <span className="flex items-start justify-between gap-2"><span className="font-semibold group-hover:text-primary">{i.name}</span><StockBadge status={i.status} /></span>
                        <StockGauge item={i} />
                        <span className="nums text-sm text-muted-foreground">{t("{a} left, minimum {n}", { a: amount(i.quantity, i.unit), n: i.minStock })}</span><span className="text-sm text-muted-foreground">{departmentNames(i.departmentIds)}</span>
                      </span>
                    </Link>
                    <div className="grid w-full gap-2 sm:w-44">
                      {request ? <Button asChild variant="outline" size="sm"><Link href={`/requests/${request.id}`}>{t("View {code}", { code: request.code })}</Link></Button>
                        : <>
                            {(!isManagement || isAdmin) && <Button asChild size="sm"><Link href={`/requests/new?item=${i.id}`}>{t("Request restock")}</Link></Button>}
                            {isManagement && !isAdmin && <Button size="sm" variant="soft" disabled={reminded.includes(i.id)} onClick={async () => { if (await attempt(() => api("POST", `/api/items/${i.id}/remind`), t("Department asked to request a restock"))) setReminded([...reminded, i.id]); }}><BellRing />{reminded.includes(i.id) ? t("Asked") : t("Ask to request")}</Button>}
                          </>}
                    </div>
                  </li>
                );
              })}
            </ul>
          )}
        </Loaded>
      </Card>
    </>
  );
}
