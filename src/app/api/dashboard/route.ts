import { route } from "@/server/http";
import { buildDashboard } from "@/server/reports";

export const GET = route("any", ({ actor }) => buildDashboard(actor));
