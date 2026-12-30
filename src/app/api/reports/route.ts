import { z } from "zod";
import { REPORT_TYPES } from "@/lib/types";
import { AppError } from "@/server/errors";
import { route } from "@/server/http";
import { buildReport } from "@/server/reports";

const day = z.iso.date("Choose a valid date");
const schema = z.object({ type: z.enum(REPORT_TYPES), from: day, to: day, departmentId: z.string().max(128), categoryId: z.string().max(128) });

export const GET = route(["admin", "manager"], ({ lang, actor, query }) => {
  const q = schema.parse({
    type: query.get("type"), from: query.get("from"), to: query.get("to"),
    departmentId: query.get("department") ?? "", categoryId: query.get("category") ?? "",
  });
  if (q.from > q.to) throw new AppError(422, "The start date is after the end date.");
  return buildReport(actor, q, lang);
});
