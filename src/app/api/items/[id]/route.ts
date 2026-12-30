import { itemSchema } from "@/lib/schemas";
import { body, route } from "@/server/http";
import { deleteItem, getItem, updateItem } from "@/server/inventory";

export const GET = route("any", ({ actor, params }) => getItem(actor, params.id));
export const PUT = route(["admin"], async ({ req, actor, params }) => updateItem(actor, params.id, await body(req, itemSchema)));
export const DELETE = route(["admin"], ({ actor, params }) => deleteItem(actor, params.id));
