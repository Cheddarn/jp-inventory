import { affects } from "@/server/realtime";
import { categorySchema } from "@/lib/schemas";
import { saveCategory } from "@/server/departments";
import { body, route } from "@/server/http";

export const POST = route(["admin"], async ({ req, actor }) => {
  affects("everyone");
  return saveCategory(actor, null, await body(req, categorySchema));
});
