import { route } from "@/server/http";
import { enableRealtime, realtimeEnabled, rulesText } from "@/server/realtime";

export const GET = route(["admin"], async () => ({ enabled: await realtimeEnabled(), rules: rulesText() }));
export const POST = route(["admin"], () => enableRealtime());
