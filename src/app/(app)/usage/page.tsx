"use client";
import { t } from "@/lib/i18n";
import { useState } from "react";
import { Loaded, PageHeader } from "@/components/common";
import { ItemPicker } from "@/components/item-picker";
import { MovementDialog } from "@/components/movement-dialog";
import { useApi } from "@/lib/client";
import type { Item } from "@/lib/types";

export default function UsagePage() {
  const { data, error, mutate } = useApi<Item[]>("/api/items");
  const [item, setItem] = useState<Item | null>(null);
  return (
    <>
      <PageHeader title={t("Record usage")} description={t("Tap what you used, then enter how many.")} />
      <Loaded data={data} error={error} retry={mutate}>{(items) => <ItemPicker items={items} onPick={setItem} disabled={(i) => i.quantity === 0} />}</Loaded>
      {item && <MovementDialog item={item} action="STOCK_OUT" onClose={() => setItem(null)} />}
    </>
  );
}
