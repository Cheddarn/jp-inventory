import { route } from "@/server/http";
import { purchasePlan } from "@/server/procurement";

export const GET = route(["admin", "manager"], ({ actor }) => purchasePlan(actor));
