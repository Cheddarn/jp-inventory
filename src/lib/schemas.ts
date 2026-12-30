import { z } from "zod";
import { m, translate, type Lang } from "./i18n";
import { PHOTO_KINDS, ROLES, UNITS } from "./types";

const text = (max: number) => z.string().trim().max(max, m("Keep this under {n} characters", { n: max }));
const required = (label: string, max = 120) => text(max).min(1, m("{field} is required", { field: { t: label } }));
const id = z.string().regex(/^[\w-]{1,128}$/, "Choose an option");
const twoDecimals = (n: number) => Math.abs(n * 100 - Math.round(n * 100)) < 1e-6;
const amount = z.number({ error: "Enter a number" }).finite().max(1_000_000, "That number is too large")
  .refine(twoDecimals, "Use at most 2 decimals");
const quantity = amount.positive("Enter a quantity above zero");
const level = amount.min(0, "This can't be negative");
const isRealDate = (s: string) => {
  const d = new Date(`${s}T00:00:00Z`);
  return !Number.isNaN(d.getTime()) && d.toISOString().startsWith(s);
};
const day = z.string().regex(/^\d{4}-\d{2}-\d{2}$/, "Choose a date").refine(isRealDate, "Choose a valid date");
/** Created once per form by the browser. Makes a double tap or a network retry harmless. */
const opId = z.uuid();
const photo = z.object({ id, kind: z.enum(PHOTO_KINDS) });

export const itemSchema = z.object({
  name: required("Product name"),
  sku: required("SKU", 40).regex(/^[\w./ -]+$/, "Use letters, numbers, dashes, dots or slashes"),
  categoryId: id,
  description: text(1000),
  minStock: level,
  unit: z.enum(UNITS),
  departmentIds: z.array(id).min(1, "Choose at least one department").max(20),
  location: text(120),
  price: z.number({ error: "Enter a number" }).int("Use a whole number of rupiah").min(0, "This can't be negative").max(1_000_000_000, "That number is too large").nullable().default(null),
  supplier: text(80).default(""),
  photoId: id.nullable(),
});
export const minimumSchema = z.object({ minStock: level });
/** A new item may leave the SKU out: the server then gives it the next one for its department. */
export const newItemSchema = itemSchema.extend({ quantity: level, opId, sku: z.union([z.literal(""), itemSchema.shape.sku]).default("") });

export const stockInSchema = z.object({
  type: z.literal("STOCK_IN"), opId, itemId: id, quantity, departmentId: id.optional(), transactionDate: day, notes: text(500),
});
export const stockOutSchema = z.object({
  type: z.literal("STOCK_OUT"), opId, itemId: id, quantity, departmentId: id.optional(), notes: text(500),
});
export const adjustSchema = z.object({
  type: z.literal("ADJUSTMENT"), opId, itemId: id, newQuantity: level, departmentId: id.optional(),
  notes: required("A reason", 500),
});
export const movementSchema = z.discriminatedUnion("type", [stockInSchema, stockOutSchema, adjustSchema]);

export const newRequestSchema = z.object({
  opId, itemId: id, quantityRequested: quantity, departmentId: id.optional(),
  reason: required("A reason", 500), photos: z.array(photo).max(3),
});
export const transitionSchema = z.discriminatedUnion("action", [
  z.object({ action: z.literal("approve"), note: text(500), internalNote: text(500) }),
  z.object({ action: z.literal("reject"), note: required("A reason for rejecting", 500), internalNote: text(500) }),
  z.object({ action: z.literal("send"), note: text(500), internalNote: text(500) }),
  z.object({
    action: z.literal("receive"), quantityReceived: quantity, receivedOn: day, note: text(500), photos: z.array(photo).max(3),
  }),
  z.object({ action: z.literal("stock"), note: text(500) }),
]);
export const internalNoteSchema = z.object({ note: required("A note", 500) });

export const departmentSchema = z.object({
  name: required("Department name", 60), staffRole: z.enum(["physiotherapist", "cleaning"]), description: text(500),
  code: text(10).toUpperCase().regex(/^[A-Z0-9-]{2,10}$/, "Use 2 to 10 letters, numbers or dashes"),
  head: text(80), phone: text(30).regex(/^[+\d ()-]*$/, "Use only numbers, spaces and + - ( )"), location: text(120),
});
export const categorySchema = z.object({ name: required("Category name", 60) });

const password = z.string().min(8, "Use at least 8 characters").max(128);
export const newUserSchema = z.object({
  name: required("Name", 80), email: z.email("Enter a valid email").max(200), password,
  role: z.enum(ROLES), departmentId: id.nullable(),
});
export const editUserSchema = z.object({
  name: required("Name", 80), role: z.enum(ROLES), departmentId: id.nullable(), active: z.boolean(),
  password: password.optional(),
});
export const profileSchema = z.object({ name: required("Name", 80) });

export const pushSchema = z.object({
  endpoint: z.url().max(1000),
  keys: z.object({ p256dh: z.string().regex(/^[\w-]{80,100}=*$/), auth: z.string().regex(/^[\w-]{16,40}=*$/) }),
});

const timezone = z.string().max(60).refine((tz) => {
  try { new Intl.DateTimeFormat("en", { timeZone: tz }); return true; } catch { return false; }
}, "Choose a valid time zone");
export const settingsSchema = z.object({ clinicName: required("Clinic name", 60), timezone });
export const sessionSchema = z.object({ idToken: z.string().min(1).max(5000), timezone: timezone.catch("Asia/Jakarta") });

/** Flattens zod errors to { field: message } for forms. */
export function fieldErrors(error: z.ZodError, l: Lang): Record<string, string> {
  const out: Record<string, string> = {};
  for (const i of error.issues) out[i.path.join(".") || "form"] ??= translate(l, i.message);
  return out;
}
