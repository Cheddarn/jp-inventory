import { newRequestSchema } from "@/lib/schemas";
import { body, route } from "@/server/http";
import { createRequest, listOpenRequests, listRequestHistory } from "@/server/requests";

export const GET = route("any", async ({ actor, query }) =>
  query.get("open")
    ? listOpenRequests(actor)
    : listRequestHistory(actor, {
        cursor: query.get("cursor"), status: query.get("status") || undefined,
        departmentId: query.get("department") || undefined, search: query.get("search") || undefined,
      }));
export const POST = route("any", async ({ req, actor }) => createRequest(actor, await body(req, newRequestSchema)));
