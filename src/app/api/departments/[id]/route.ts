import { affects } from "@/server/realtime";
import { departmentSchema } from "@/lib/schemas";
import { deleteDepartment, saveDepartment } from "@/server/departments";
import { body, route } from "@/server/http";

export const PUT = route(["admin"], async ({ req, actor, params }) => {
  affects("everyone");
  return saveDepartment(actor, params.id, await body(req, departmentSchema));
});
export const DELETE = route(["admin"], ({ actor, params }) => {
  affects("everyone");
  return deleteDepartment(actor, params.id);
});
