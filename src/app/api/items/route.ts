import { newItemSchema } from "@/lib/schemas";
import { body, route } from "@/server/http";
import { createItem, listItems } from "@/server/inventory";

export const GET = route("any", ({ actor }) => listItems(actor));
export const POST = route(["admin"], async ({ req, actor }) => createItem(actor, await body(req, newItemSchema)));
