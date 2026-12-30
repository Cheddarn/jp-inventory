"use client";
import { t } from "@/lib/i18n";
import { useParams } from "next/navigation";
import { Loaded, PageHeader } from "@/components/common";
import { ItemForm } from "@/components/item-form";
import { useApi } from "@/lib/client";
import type { Item } from "@/lib/types";

export default function EditItemPage() {
  const { id } = useParams<{ id: string }>();
  const { data, error, mutate } = useApi<{ item: Item }>(`/api/items/${id}`);
  return (
    <>
      <PageHeader back={{ href: `/inventory/${id}`, label: data?.item.name ?? "Item" }} title={t("Edit item")} />
      <Loaded data={data} error={error} retry={mutate}>{(d) => <ItemForm key={d.item.id} item={d.item} />}</Loaded>
    </>
  );
}
