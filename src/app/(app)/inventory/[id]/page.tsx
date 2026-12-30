"use client";
import { t } from "@/lib/i18n";
import { ClipboardList, Pencil, Trash2 } from "lucide-react";
import Link from "next/link";
import { useParams, useRouter } from "next/navigation";
import { useState } from "react";
import { toast } from "sonner";
import { Empty, Loaded, LoadMore, PageHeader } from "@/components/common";
import { useMeta } from "@/components/meta";
import { MovementDialog, type StockAction } from "@/components/movement-dialog";
import { MovementTable } from "@/components/movement-table";
import { Photo, PhotoStrip } from "@/components/photos";
import { StockBadge, StockGauge } from "@/components/stock";
import { Button } from "@/components/ui/button";
import { Card, CardHeader } from "@/components/ui/card";
import { ConfirmDialog } from "@/components/ui/dialog";
import { api, formatDate, formatNumber, refresh, useApi, usePages } from "@/lib/client";
import { rupiah } from "@/lib/procurement";
import { REQUEST_LABEL, type Item, type Movement, type RequestStatus } from "@/lib/types";

interface Detail { item: Item; openRequests: { id: string; code: string; status: RequestStatus; departmentName: string }[] }

export default function ItemPage() {
  const { id } = useParams<{ id: string }>();
  const { data, error, mutate } = useApi<Detail>(`/api/items/${id}`);
  return <Loaded data={data} error={error} retry={mutate}>{(d) => <ItemView {...d} />}</Loaded>;
}

function ItemView({ item, openRequests }: Detail) {
  const router = useRouter();
  const { isAdmin, isStaff, isManagement, departmentNames, categoryName } = useMeta();
  const [action, setAction] = useState<StockAction | null>(null);
  const history = usePages<Movement>(`/api/movements?item=${item.id}`);
  const facts = [
    ["SKU", item.sku], [t("Category"), categoryName(item.categoryId)], [t("Department"), departmentNames(item.departmentIds)],
    [t("Location"), item.location || t("Not set")], [t("Added"), formatDate(item.createdAt)], [t("Last updated"), formatDate(item.updatedAt)],
    ...(isManagement ? [[t("Price"), item.price != null ? rupiah(item.price) : t("Not set")], [t("Supplier"), item.supplier || t("Not set")]] : []),
  ];
  return (
    <>
      <PageHeader back={{ href: "/inventory", label: isStaff ? "Department stock" : "Inventory" }} title={item.name} action={isAdmin && (
        <>
          <Button asChild variant="outline" size="sm"><Link href={`/inventory/${item.id}/edit`}><Pencil />{t("Edit")}</Link></Button>
          <ConfirmDialog destructive trigger={<Button variant="outline" size="sm" className="text-out"><Trash2 />{t("Delete")}</Button>} title={t("Delete {name}?", { name: item.name })} confirm={t("Delete item")}
            description={t("The item and its photo are removed for good. Its past stock movements stay in the history.")}
            onConfirm={async () => {
              try { await api("DELETE", `/api/items/${item.id}`); toast.success(t("{name} deleted", { name: item.name })); router.replace("/inventory"); await refresh(); } catch (e) { toast.error((e as Error).message); }
            }} />
        </>
      )} />
      <div className="grid gap-5 lg:grid-cols-[20rem_1fr] lg:items-start">
        <Card className="p-4 sm:p-5">
          <div className="flex gap-4 lg:block">
            {item.photoId ? <div className="lg:hidden"><PhotoStrip photos={[{ id: item.photoId, kind: "product" }]} /></div> : <Photo id={null} alt={item.name} className="size-24 lg:hidden" />}
            <Photo id={item.photoId} alt={item.name} size="full" className="hidden aspect-square w-full lg:block lg:[&:is(span)]:grid" />
            <div className="min-w-0 flex-1 lg:mt-4">
              <StockBadge status={item.status} />
              <p className="nums mt-2 text-4xl font-bold">{formatNumber(item.quantity)} <span className="text-lg font-medium text-muted-foreground">{t(item.unit).toLowerCase()}</span></p>
            </div>
          </div>
          <div className="mt-5"><StockGauge item={item} showLabels /></div>
          <div className="mt-4 grid gap-2.5">
            {isAdmin && <div className="grid grid-cols-2 gap-2.5"><Button onClick={() => setAction("STOCK_IN")}>{t("Add stock")}</Button><Button variant="outline" onClick={() => setAction("STOCK_OUT")} disabled={item.quantity === 0}>{t("Record usage")}</Button><Button variant="outline" className="col-span-2" onClick={() => setAction("ADJUSTMENT")}>{t("Adjust quantity")}</Button></div>}
            {isStaff && <div className="grid grid-cols-2 gap-2.5"><Button onClick={() => setAction("STOCK_OUT")} disabled={item.quantity === 0}>{t("Record usage")}</Button><Button asChild variant="outline"><Link href={`/requests/new?item=${item.id}`}>{t("Request restock")}</Link></Button></div>}
            {openRequests.map((r) => (
              <Link key={r.id} href={`/requests/${r.id}`} className="flex min-h-12 items-center gap-2.5 rounded-lg bg-primary-soft px-3.5 py-2 text-[15px] font-medium text-primary hover:bg-[#d3e8d8]"><ClipboardList className="size-5 shrink-0" aria-hidden />{t("{code} is {status}", { code: r.code, status: t(REQUEST_LABEL[r.status]).toLowerCase() })}</Link>
            ))}
          </div>
        </Card>
        <div className="grid gap-5">
          <Card className="p-4 sm:p-5">
            <dl className="grid grid-cols-2 gap-x-4 gap-y-4 sm:grid-cols-3">{facts.map(([k, v]) => <div key={k}><dt className="text-sm text-muted-foreground">{t(k)}</dt><dd className="font-medium break-words">{v}</dd></div>)}</dl>
            {item.description && <p className="mt-4 max-w-[70ch] border-t pt-4 whitespace-pre-line">{item.description}</p>}
          </Card>
          <Card>
            <CardHeader title={t("Stock history")} />
            <Loaded data={history.rows} error={history.error} retry={history.retry} empty={<Empty title={t("No stock movements yet")}>{t("Every change to this item will be listed here.")}</Empty>}>
              {(rows) => <><MovementTable rows={rows} hideItem /><LoadMore more={history.more} busy={history.loadingMore} onClick={history.loadMore} /></>}
            </Loaded>
          </Card>
        </div>
      </div>
      <MovementDialog item={item} action={action} onClose={() => setAction(null)} />
    </>
  );
}
