import { route } from "@/server/http";
import { realtimeToken } from "@/server/realtime";

export const GET = route("any", ({ actor }) => realtimeToken(actor));
