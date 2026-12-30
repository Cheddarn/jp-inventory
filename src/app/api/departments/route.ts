import { departmentSchema } from "@/lib/schemas";
import { saveDepartment } from "@/server/departments";
import { body, route } from "@/server/http";

export const POST = route(["admin"], async ({ req, actor }) => saveDepartment(actor, null, await body(req, departmentSchema)));
