import { route } from "@/server/http";
import { listLogs } from "@/server/logs";

export const GET = route(["admin"], ({ query }) => listLogs(query.get("cursor"), query.get("search") ?? ""));
