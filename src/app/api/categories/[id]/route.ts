import { categorySchema } from "@/lib/schemas";
import { deleteCategory, saveCategory } from "@/server/departments";
import { body, route } from "@/server/http";

export const PUT = route(["admin"], async ({ req, actor, params }) => saveCategory(actor, params.id, await body(req, categorySchema)));
export const DELETE = route(["admin"], ({ actor, params }) => deleteCategory(actor, params.id));
