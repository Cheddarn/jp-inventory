import { internalNoteSchema } from "@/lib/schemas";
import { body, route } from "@/server/http";
import { addInternalNote } from "@/server/requests";

export const POST = route(["admin", "manager"], async ({ req, actor, params }) =>
  addInternalNote(actor, params.id, (await body(req, internalNoteSchema)).note));
