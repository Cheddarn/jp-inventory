import { affects } from "@/server/realtime";
import { categorySchema } from "@/lib/schemas";
import { deleteCategory, saveCategory } from "@/server/departments";
import { body, route } from "@/server/http";

export const PUT = route(["admin"], async ({ req, actor, params }) => {
  affects("everyone");
  return saveCategory(actor, params.id, await body(req, categorySchema));
});
export const DELETE = route(["admin"], ({ actor, params }) => {
  affects("everyone");
  return deleteCategory(actor, params.id);
});
