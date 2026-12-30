"use client";
import { t } from "@/lib/i18n";
import { PageHeader } from "@/components/common";
import { ItemForm } from "@/components/item-form";

export default function NewItemPage() {
  return <><PageHeader back={{ href: "/inventory", label: "Inventory" }} title={t("Add item")} /><ItemForm /></>;
}
