import { route } from "@/server/http";
import { remindDepartment } from "@/server/inventory";

export const POST = route(["admin", "manager"], ({ actor, params }) => remindDepartment(actor, params.id));
