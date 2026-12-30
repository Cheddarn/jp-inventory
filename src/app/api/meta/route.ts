import { getMeta } from "@/server/departments";
import { route } from "@/server/http";

export const GET = route("any", ({ actor }) => getMeta(actor));
