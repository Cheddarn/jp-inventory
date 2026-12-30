import { movementSchema } from "@/lib/schemas";
import { body, route } from "@/server/http";
import { listMovements, recordMovement } from "@/server/inventory";

export const GET = route("any", ({ actor, query }) =>
  listMovements(actor, {
    cursor: query.get("cursor"), itemId: query.get("item") || undefined, type: query.get("type") || undefined,
    departmentId: query.get("department") || undefined, search: query.get("search") || undefined,
  }));
export const POST = route("any", async ({ req, actor }) => recordMovement(actor, await body(req, movementSchema)));
