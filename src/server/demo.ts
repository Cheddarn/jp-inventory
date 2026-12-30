import "server-only";
import { randomBytes, randomUUID } from "node:crypto";
import type { CollectionReference, DocumentData, DocumentReference } from "firebase-admin/firestore";
import { m, type Lang } from "@/lib/i18n";
import { round2, stockStatus, type MovementType, type RequestStatus, type Role } from "@/lib/types";
import { artFor } from "./demo-art";
import type { Actor } from "./auth";
import { AppError } from "./errors";
import { auth, col, db, iso, Timestamp } from "./firebase";
import { deletePhoto, storeImage } from "./photos";

/**
 * Sample data for trying the app out. Everything is marked `demo: true`, so it can be taken
 * out again without touching real records. Quantities, movements and requests all agree.
 */
const DAY = 86_400_000;
const PT = "physiotherapy", CL = "cleaning";
const DEPARTMENTS: Record<string, DocumentData> = {
  [PT]: { name: "Physiotherapy", code: "PHY", staffRole: "physiotherapist", description: "", head: "Dinda Putri", phone: "+62 61 555 0101", location: "Floor 1, treatment rooms" },
  [CL]: { name: "Cleaning Service", code: "CLN", staffRole: "cleaning", description: "", head: "Sari Handayani", phone: "+62 61 555 0102", location: "Ground floor, utility room" },
};
type Person = "manager" | "dinda" | "rizky" | "sari" | "andi";
const PEOPLE: Record<Person, { name: string; email: string; role: Role; departmentId: string | null }> = {
  manager: { name: "Maya Siregar", email: "manager@jadephysio.example", role: "manager", departmentId: null },
  dinda: { name: "Dinda Putri", email: "physio@jadephysio.example", role: "physiotherapist", departmentId: PT },
  rizky: { name: "Rizky Lubis", email: "physio2@jadephysio.example", role: "physiotherapist", departmentId: PT },
  sari: { name: "Sari Handayani", email: "cleaning@jadephysio.example", role: "cleaning", departmentId: CL },
  andi: { name: "Andi Nasution", email: "cleaning2@jadephysio.example", role: "cleaning", departmentId: CL },
};
const T = "Treatment supplies", E = "Exercise equipment", K = "Cleaning products", S = "Consumables";
/** name, sku, category, departments, unit, minimum, stock now, typical use, location, drawing, description */
type Spec = [string, string, string, string[], string, number, number, number, string, string, string];
const ITEMS: Spec[] = [
  ["Ultrasound gel", "PT-GEL-250", T, [PT], "Bottles", 8, 3, 1, "Cabinet A, shelf 1", "gel", "Water-based gel for ultrasound therapy, 250 ml."],
  ["Therapy tape", "PT-TAPE-05", T, [PT], "Rolls", 10, 0, 2, "Cabinet A, shelf 2", "tape", "Elastic therapy tape, 5 cm x 5 m."],
  ["Electrode pads", "PT-PAD-04", T, [PT], "Packs", 10, 6, 2, "Cabinet A, shelf 3", "pads", "Self-adhesive pads for TENS, 4 per pack."],
  ["Resistance bands", "PT-BAND-SET", E, [PT], "Sets", 6, 14, 1, "Exercise room, rack 1", "bands", "Light, medium and strong band in each set."],
  ["Exercise mats", "PT-MAT-10", E, [PT], "Pieces", 5, 12, 1, "Exercise room, rack 2", "mat", "Non-slip mat, 10 mm."],
  ["Foam rollers", "PT-ROLL-45", E, [PT], "Pieces", 3, 8, 1, "Exercise room, rack 2", "roller", "Medium density, 45 cm."],
  ["Exercise balls", "PT-BALL-65", E, [PT], "Pieces", 3, 5, 1, "Exercise room", "ball", "Anti-burst ball, 65 cm."],
  ["Cold packs", "PT-ICE-01", T, [PT], "Pieces", 8, 19, 2, "Treatment room fridge", "ice", "Reusable gel pack."],
  ["Treatment kits", "PT-KIT-01", T, [PT], "Boxes", 4, 9, 1, "Cabinet B, shelf 1", "box", "Gauze, bandages and single-use tools."],
  ["Disposable towels", "SH-TOWEL-50", S, [PT, CL], "Packs", 15, 42, 3, "Store room, shelf 1", "towels", "Soft paper towels, 50 per pack. Shared by both departments."],
  ["Disposable gloves", "SH-GLOVE-M", S, [PT, CL], "Boxes", 10, 16, 1, "Store room, shelf 2", "gloves", "Nitrile, size M, 100 per box. Shared by both departments."],
  ["Disinfectant", "CL-DIS-5L", K, [CL], "Liters", 10, 22.5, 1.5, "Utility room, floor rack", "spray", "Surface disinfectant concentrate."],
  ["Hand soap", "CL-SOAP-500", K, [CL], "Bottles", 8, 3, 1, "Utility room, shelf 1", "soap", "Pump bottle, 500 ml."],
  ["Floor cleaner", "CL-FLOOR-4L", K, [CL], "Liters", 8, 17.25, 1.25, "Utility room, floor rack", "floor", "Neutral cleaner for vinyl floors."],
  ["Garbage bags", "CL-BAG-60", S, [CL], "Packs", 6, 5, 1, "Utility room, shelf 2", "bag", "60 liters, 20 per pack."],
  ["Mop heads", "CL-MOP-01", K, [CL], "Pieces", 4, 0, 1, "Utility room, hooks", "mop", "Microfiber replacement head."],
];
const MEDICAL = "Contoh Medis Jaya", CLEAN = "Contoh Bersih Sentosa", SPORT = "Contoh Sport Rehab";
/** Made-up suppliers and prices in rupiah, so the purchase plan has a total. */
const BUYING: Record<string, [string, number]> = {
  "PT-GEL-250": [MEDICAL, 35_000], "PT-TAPE-05": [MEDICAL, 45_000], "PT-PAD-04": [MEDICAL, 60_000], "PT-BAND-SET": [SPORT, 120_000], "PT-MAT-10": [SPORT, 185_000], "PT-ROLL-45": [SPORT, 150_000],
  "PT-BALL-65": [SPORT, 165_000], "PT-ICE-01": [MEDICAL, 28_000], "PT-KIT-01": [MEDICAL, 95_000], "SH-TOWEL-50": [CLEAN, 22_000], "SH-GLOVE-M": [MEDICAL, 75_000], "CL-DIS-5L": [CLEAN, 30_000],
  "CL-SOAP-500": [CLEAN, 25_000], "CL-FLOOR-4L": [CLEAN, 18_000], "CL-BAG-60": [CLEAN, 24_000], "CL-MOP-01": [CLEAN, 32_000],
};
/** item, status, who asked, quantity asked, quantity received, days ago, reason, manager's note or reason */
const REQUESTS: [string, RequestStatus, Person, number, number, number, string, string][] = [
  ["PT-GEL-250", "STOCKED", "rizky", 12, 10, 19, "Two ultrasound days this week", "Supplier was short, 2 to follow"],
  ["CL-DIS-5L", "STOCKED", "sari", 15, 15, 15, "Monthly refill", ""],
  ["SH-TOWEL-50", "STOCKED", "dinda", 30, 30, 11, "Busy week ahead", ""],
  ["PT-ROLL-45", "REJECTED", "rizky", 6, 0, 8, "Would like more for group class", "We still have 8. Let's check again next month."],
  ["SH-GLOVE-M", "RECEIVED", "dinda", 12, 12, 4, "Opening the last boxes", ""],
  ["PT-GEL-250", "SENDING", "dinda", 12, 0, 3, "Only 3 bottles left", "Arrives with the Tuesday delivery"],
  ["CL-SOAP-500", "SENDING", "andi", 12, 0, 2, "Restrooms are nearly out", ""],
  ["PT-PAD-04", "APPROVED", "rizky", 15, 0, 1, "TENS sessions are fully booked", ""],
  ["PT-TAPE-05", "PENDING", "dinda", 20, 0, 0.08, "Used the last roll this morning", ""],
  ["CL-MOP-01", "PENDING", "sari", 6, 0, 0.03, "The last head is worn out", ""],
];
/** The same samples in Indonesian. */
const INDONESIAN: Record<string, string> = {
  "Ultrasound gel": "Gel ultrasound", "Therapy tape": "Plester terapi", "Electrode pads": "Bantalan elektroda", "Resistance bands": "Karet resistensi",
  "Exercise mats": "Matras latihan", "Foam rollers": "Foam roller", "Exercise balls": "Bola latihan", "Cold packs": "Kompres dingin", "Treatment kits": "Paket perawatan",
  "Disposable towels": "Handuk sekali pakai", "Disposable gloves": "Sarung tangan sekali pakai", "Disinfectant": "Disinfektan", "Hand soap": "Sabun cuci tangan",
  "Floor cleaner": "Pembersih lantai", "Garbage bags": "Kantong sampah", "Mop heads": "Kepala pel",
  "Water-based gel for ultrasound therapy, 250 ml.": "Gel berbahan dasar air untuk terapi ultrasound, 250 ml.", "Elastic therapy tape, 5 cm x 5 m.": "Plester elastis, 5 cm x 5 m.",
  "Self-adhesive pads for TENS, 4 per pack.": "Bantalan perekat untuk TENS, isi 4.", "Light, medium and strong band in each set.": "Tiap set berisi karet ringan, sedang, dan kuat.",
  "Non-slip mat, 10 mm.": "Matras antiselip, 10 mm.", "Medium density, 45 cm.": "Kepadatan sedang, 45 cm.", "Anti-burst ball, 65 cm.": "Bola anti pecah, 65 cm.", "Reusable gel pack.": "Kompres gel yang bisa dipakai ulang.",
  "Gauze, bandages and single-use tools.": "Kasa, perban, dan alat sekali pakai.", "Soft paper towels, 50 per pack. Shared by both departments.": "Handuk kertas lembut, isi 50. Dipakai kedua departemen.",
  "Nitrile, size M, 100 per box. Shared by both departments.": "Nitril, ukuran M, isi 100. Dipakai kedua departemen.", "Surface disinfectant concentrate.": "Konsentrat disinfektan permukaan.", "Pump bottle, 500 ml.": "Botol pompa, 500 ml.",
  "Neutral cleaner for vinyl floors.": "Pembersih netral untuk lantai vinil.", "60 liters, 20 per pack.": "60 liter, isi 20.", "Microfiber replacement head.": "Kepala pel mikrofiber pengganti.",
  "Cabinet A, shelf 1": "Lemari A, rak 1", "Cabinet A, shelf 2": "Lemari A, rak 2", "Cabinet A, shelf 3": "Lemari A, rak 3", "Cabinet B, shelf 1": "Lemari B, rak 1", "Exercise room": "Ruang latihan", "Exercise room, rack 1": "Ruang latihan, rak 1", "Exercise room, rack 2": "Ruang latihan, rak 2",
  "Treatment room fridge": "Kulkas ruang terapi", "Store room, shelf 1": "Gudang, rak 1", "Store room, shelf 2": "Gudang, rak 2", "Utility room, floor rack": "Ruang utilitas, rak lantai", "Utility room, shelf 1": "Ruang utilitas, rak 1", "Utility room, shelf 2": "Ruang utilitas, rak 2", "Utility room, hooks": "Ruang utilitas, gantungan",
  "Floor 1, treatment rooms": "Lantai 1, ruang terapi", "Ground floor, utility room": "Lantai dasar, ruang utilitas",
  "Two ultrasound days this week": "Dua hari jadwal ultrasound minggu ini", "Monthly refill": "Isi ulang bulanan", "Busy week ahead": "Minggu depan padat", "Would like more for group class": "Ingin tambahan untuk kelas grup", "Opening the last boxes": "Tinggal kotak terakhir",
  "Only 3 bottles left": "Tinggal 3 botol", "Restrooms are nearly out": "Sabun toilet hampir habis", "TENS sessions are fully booked": "Jadwal TENS penuh", "Used the last roll this morning": "Rol terakhir dipakai tadi pagi", "The last head is worn out": "Kepala pel terakhir sudah aus",
  "Supplier was short, 2 to follow": "Stok pemasok kurang, 2 menyusul", "We still have 8. Let's check again next month.": "Masih ada 8. Kita cek lagi bulan depan.", "Arrives with the Tuesday delivery": "Datang bersama kiriman hari Selasa",
  "Morning sessions": "Sesi pagi", "Afternoon sessions": "Sesi siang", "Home visit": "Kunjungan rumah", "Treatment rooms": "Ruang terapi", "Reception and restrooms": "Resepsionis dan toilet", "Weekly deep clean": "Pembersihan mingguan",
  "Two bottles missing from the delivery": "Kurang dua botol dari kiriman",
};

const REACHED: Record<RequestStatus, RequestStatus[]> = {
  PENDING: ["PENDING"], REJECTED: ["PENDING", "REJECTED"], APPROVED: ["PENDING", "APPROVED"], SENDING: ["PENDING", "APPROVED", "SENDING"],
  RECEIVED: ["PENDING", "APPROVED", "SENDING", "RECEIVED"], STOCKED: ["PENDING", "APPROVED", "SENDING", "RECEIVED", "STOCKED"],
};

function random(seed: number) {
  return () => { seed = (seed + 0x6d2b79f5) | 0; let t = Math.imul(seed ^ (seed >>> 15), 1 | seed); t = (t + Math.imul(t ^ (t >>> 7), 61 | t)) ^ t; return ((t ^ (t >>> 14)) >>> 0) / 4294967296; };
}
async function inBatches<T>(rows: T[], write: (b: FirebaseFirestore.WriteBatch, row: T) => void) {
  for (let i = 0; i < rows.length; i += 400) {
    const batch = db().batch();
    rows.slice(i, i + 400).forEach((r) => write(batch, r));
    await batch.commit();
  }
}

export const demoLoaded = async () => (await col.system().doc("demo").get()).exists;

export async function loadDemo(actor: Actor, lang: Lang) {
  const lock = col.system().doc("demo");
  try { await lock.create({ at: Timestamp.now(), by: actor.id }); } catch (e) {
    if ((e as { code?: number }).code === 6) throw new AppError(409, "Demo data is already loaded. Remove it first to start over.");
    throw e;
  }
  try { return await build(actor, lang); } catch (e) {
    console.error(e);
    await clear().catch(console.error);
    throw new AppError(500, "The demo data couldn't be loaded, so nothing was kept. Try again in a moment.");
  }
}

async function build(actor: Actor, lang: Lang) {
  const say = (text: string) => (lang === "id" ? INDONESIAN[text] ?? text : text);
  const start = Date.now();
  const rand = random(20261230);
  const at = (daysAgo: number) => Timestamp.fromMillis(Math.min(start - daysAgo * DAY, start - 60_000));
  /** A moment during clinic hours (08:00 to 17:00 in Medan), as days before now. */
  const workday = (daysAgo: number) => {
    const midnight = Math.floor((start + 7 * 3_600_000) / DAY) * DAY - 7 * 3_600_000 - Math.floor(daysAgo) * DAY;
    const when = midnight + (8 + rand() * 9) * 3_600_000;
    return (start - (when > start ? when - DAY : when)) / DAY;
  };
  const writes: [DocumentReference, DocumentData][] = [];
  const add = (ref: DocumentReference, data: DocumentData) => { writes.push([ref, { ...data, demo: true }]); };

  // People. The password is random and shown once, because this app's code is public.
  const password = `Jade-${randomBytes(6).toString("base64url")}`;
  const ids = {} as Record<Person, string>;
  for (const [key, p] of Object.entries(PEOPLE) as [Person, (typeof PEOPLE)[Person]][]) {
    const user = await auth().getUserByEmail(p.email).then((u) => auth().updateUser(u.uid, { password, displayName: p.name, disabled: false }))
      .catch((e) => { if (e.code !== "auth/user-not-found") throw e; return auth().createUser({ email: p.email, password, displayName: p.name }); });
    await auth().setCustomUserClaims(user.uid, { role: p.role, departmentId: p.departmentId });
    ids[key] = user.uid;
    add(col.users().doc(user.uid), { ...p, active: true, createdAt: at(31), lastLoginAt: at(rand() * 2) });
  }
  const who = (key: Person | "admin") => key === "admin"
    ? { id: actor.id, name: actor.name, role: actor.role, departmentId: null as string | null }
    : { id: ids[key], name: PEOPLE[key].name, role: PEOPLE[key].role, departmentId: PEOPLE[key].departmentId };
  const deptName = (id: string | null) => (id ? DEPARTMENTS[id].name as string : "");
  const log = (key: Person | "admin", action: string, targetId: string, description: string, when: Timestamp) => {
    const ref = col.logs().doc(), p = who(key);
    add(ref, { userId: p.id, userName: p.name, role: p.role, departmentId: p.departmentId, departmentName: deptName(p.departmentId), action, targetId, description, createdAt: when, sortKey: `${iso(when)}_${ref.id}` });
  };
  const notice = (key: Person | "admin", title: string, body: string, link: string, kind: string, when: Timestamp) => {
    const ref = col.notifications().doc(), id = who(key).id;
    add(ref, { userId: id, title, body, link, kind, read: start - when.toMillis() > 2 * DAY, createdAt: when, userKey: `${id}_${iso(when)}_${ref.id}` });
  };

  // Departments and categories that exist are kept. Only empty details are filled in.
  for (const [id, d] of Object.entries(DEPARTMENTS)) {
    const old = (await col.departments().doc(id).get()).data();
    if (!old) add(col.departments().doc(id), { ...d, location: say(d.location), updatedAt: at(31) });
    else {
      const fill = Object.fromEntries(["code", "head", "phone", "location"].filter((k) => !old[k]).map((k) => [k, say(d[k])]));
      if (Object.keys(fill).length) await col.departments().doc(id).update(fill);
    }
  }
  const categoryIds = new Map((await col.categories().get()).docs.map((d) => [d.get("name") as string, d.id]));
  for (const name of [T, E, K, S]) if (!categoryIds.has(name)) { const ref = col.categories().doc(); categoryIds.set(name, ref.id); add(ref, { name, updatedAt: at(31) }); }

  // Photos are a bonus: if Firebase Storage isn't on, items simply show the placeholder.
  const photoIds = await Promise.all(ITEMS.map(async (s) => {
    try { const id = await storeImage(artFor(s[9])); return id; } catch (e) { console.error("demo photo skipped", (e as Error).message); return null; }
  }));

  const counter = ((await col.system().doc("request_counter").get()).get("value") as number | undefined) ?? 0;
  const requests = REQUESTS.map(([sku, status, by, asked, received, daysAgo, reason, note], i) => ({
    id: randomUUID(), code: `RR-${String(counter + i + 1).padStart(5, "0")}`, sku, status, by, asked, received, daysAgo, reason: say(reason), note: say(note),
  }));

  ITEMS.forEach(([english, sku, category, departmentIds, unit, minStock, quantity, use, place, , about], index) => {
    const name = say(english), location = say(place), description = say(about);
    const itemId = randomUUID(), photoId = photoIds[index];
    const created = at(30 + rand());
    add(col.items().doc(itemId), { name, sku, skuKey: sku.toLowerCase(), categoryId: categoryIds.get(category), description, quantity, minStock, unit, departmentIds, location, photoId, supplier: BUYING[sku][0], price: BUYING[sku][1], createdAt: created, updatedAt: at(rand()), createdBy: actor.id });
    if (photoId) add(col.photos().doc(photoId), { kind: "product", uploadedBy: actor.id, departmentIds, attached: true, createdAt: created });
    log("admin", "item.created", itemId, m("Added {name} ({sku})", { name, sku }), created);

    // Work backwards from today's quantity, so every "before" and "after" lines up.
    type Event = { when: number; type: MovementType; n: number; by: Person | "admin"; notes: string; request?: (typeof requests)[number] };
    const staff: Person[] = departmentIds.includes(PT) ? (departmentIds.includes(CL) ? ["dinda", "sari", "rizky", "andi"] : ["dinda", "rizky"]) : ["sari", "andi"];
    const events: Event[] = Array.from({ length: 6 + Math.floor(rand() * 4) }, () => ({
      when: workday(rand() * 27), type: "STOCK_OUT" as const, n: round2(use * (1 + Math.floor(rand() * 2))), by: staff[Math.floor(rand() * staff.length)],
      notes: say(departmentIds.includes(PT) ? ["Morning sessions", "Afternoon sessions", "Home visit", ""][Math.floor(rand() * 4)] : ["Treatment rooms", "Reception and restrooms", "Weekly deep clean", ""][Math.floor(rand() * 4)]),
    }));
    for (const r of requests.filter((x) => x.sku === sku && x.status === "STOCKED")) events.push({ when: r.daysAgo - 2.06, type: "RESTOCK", n: r.received, by: r.by, notes: m("Restock request {code}", { code: r.code }), request: r });
    events.sort((a, b) => a.when - b.when);
    let after = quantity;
    const stockAt: [number, number][] = [[0, quantity]];
    const movement = (id: string, e: Event, previous: number, next: number, when: Timestamp) => {
      const p = who(e.by), departmentId = p.departmentId ?? departmentIds[0];
      add(col.movements().doc(id), {
        itemId, itemName: name, unit, type: e.type, previousQuantity: previous, change: round2(next - previous), newQuantity: next, userId: p.id, userName: p.name,
        departmentId, departmentName: deptName(departmentId), notes: e.notes, transactionDate: iso(when).slice(0, 10), requestId: e.request?.id ?? null, createdAt: when,
        sortKey: `${iso(when)}_${id}`, departmentKey: `${departmentId}_${iso(when)}_${id}`, itemKey: `${itemId}_${iso(when)}_${id}`,
      });
    };
    for (const e of events) {
      if (e.type === "RESTOCK" && after < e.n) after = e.n; // cannot happen with the figures above; keeps stock from going below zero if they are edited
      const before = round2(e.type === "RESTOCK" ? after - e.n : after + e.n);
      const when = at(e.when), id = e.request ? `restock_${e.request.id}` : randomUUID();
      movement(id, e, before, after, when);
      if (e.when < 6 && e.type === "STOCK_OUT") log(e.by, "stock.deducted", itemId, m("{name}: {from} to {a}", { name, from: before, a: { q: after, u: unit } }), when);
      after = before;
      stockAt.push([e.when, before]);
    }
    movement(`opening_${itemId}`, { when: 30, type: "STOCK_IN", n: after, by: "admin", notes: "Opening stock" }, 0, after, created);
    const status = stockStatus(quantity, minStock);
    if (status !== "IN_STOCK") {
      const out = status === "OUT_OF_STOCK", when = at(0.3 + rand() * 3);
      for (const key of ["admin", "manager", staff[0]] as const) notice(key, m(out ? "{item} is out of stock" : "{item} is running low", { item: name }), out ? "None left. Request a restock." : m("{a} left, minimum is {n}.", { a: { q: quantity, u: unit }, n: minStock }), `/inventory/${itemId}`, out ? "out" : "low", when);
    }

    for (const r of requests.filter((x) => x.sku === sku)) {
      const p = who(r.by), manager = who("manager"), departmentId = p.departmentId!;
      const steps = REACHED[r.status];
      const spacing = { PENDING: 0, APPROVED: 0.08, REJECTED: 0.08, SENDING: 1, RECEIVED: 2.04, STOCKED: 2.06 };
      const about = { a: { q: r.asked, u: unit }, item: name }, dept = { t: deptName(departmentId) }, code = r.code;
      const logText = { PENDING: "{code}: requested {a} of {item}", APPROVED: "{code}: approved", REJECTED: "{code}: rejected. {reason}", SENDING: "{code}: marked as sending", RECEIVED: "{code}: received {n} of {total} requested", STOCKED: "{code}: stocked {a} of {item}" };
      const title = { APPROVED: "{code} is approved", REJECTED: "{code} is rejected", SENDING: "{code} is sending", RECEIVED: "{code} is received", STOCKED: "{code} is stocked", PENDING: "New request {code}" }[r.status];
      const history = steps.map((s) => {
        const own = s === "PENDING" || s === "RECEIVED" || s === "STOCKED";
        const a = own ? p : manager;
        const when = at(Math.max(r.daysAgo - spacing[s], 0.02));
        log(own ? r.by : "manager", s === "PENDING" ? "request.submitted" : `request.${s.toLowerCase()}`, r.id, m(logText[s], { code, ...about, ...(s === "STOCKED" ? { a: { q: r.received, u: unit } } : {}), reason: r.note, n: r.received, total: r.asked }), when);
        return { status: s, userId: a.id, userName: a.name, role: a.role, at: when, note: s === "PENDING" ? r.reason : s === "REJECTED" ? r.note : "" };
      });
      const latest = history.at(-1)!, first = history[0].at, link = `/requests/${r.id}`;
      const open = r.status !== "STOCKED" && r.status !== "REJECTED", got = r.received > 0;
      const receivedAt = history.find((h) => h.status === "RECEIVED")?.at;
      add(col.requests().doc(r.id), {
        code: r.code, itemId, itemName: name, itemSku: sku, itemPhotoId: photoId, unit, departmentId, departmentName: deptName(departmentId),
        stockAtRequest: stockAt.filter(([d]) => d <= r.daysAgo).at(-1)![1], minStock, quantityRequested: r.asked, reason: r.reason, photos: [],
        requestedBy: p.id, requestedByName: p.name, status: r.status, open, openDepartment: open ? departmentId : null,
        internalNotes: r.note && r.status !== "REJECTED" ? [{ userId: manager.id, userName: manager.name, at: history[1].at, note: r.note }] : [],
        rejectionReason: r.status === "REJECTED" ? r.note : "", history,
        ...(got ? { quantityReceived: r.received, discrepancy: r.received - r.asked, receivingNotes: r.received < r.asked ? say("Two bottles missing from the delivery") : "", receivedOn: iso(receivedAt).slice(0, 10), receivedPhotos: [] } : {}),
        createdAt: first, updatedAt: latest.at, sortKey: `${iso(first)}_${r.id}`, departmentKey: `${departmentId}_${iso(first)}_${r.id}`,
      });
      if (r.status === "PENDING") for (const key of ["admin", "manager"] as const) notice(key, m(title, { code }), m("{dept} needs {a} of {item}.", { dept, ...about }), link, "request", first);
      else if (r.status !== "RECEIVED" && r.status !== "STOCKED") notice(r.by, m(title, { code }), m(r.status === "REJECTED" ? "{a} of {item}. Reason: {reason}" : r.status === "SENDING" ? "{a} of {item} is on the way." : "{a} of {item} will be prepared.", { ...about, reason: r.note }), link, r.status.toLowerCase(), latest.at);
      else for (const key of ["admin", "manager"] as const) notice(key, m(title, { code }), m("{dept} received {a} of {item}.", { dept, ...about, a: { q: r.received, u: unit } }), link, r.status.toLowerCase(), latest.at);
    }
  });
  await inBatches(writes, (b, [ref, data]) => b.set(ref, data));
  await col.system().doc("request_counter").set({ value: counter + requests.length });
  return { password, users: Object.values(PEOPLE).map(({ name, email, role }) => ({ name, email, role })), items: ITEMS.length, photos: photoIds.filter(Boolean).length };
}

/** Removes the demo records, plus anything done to demo items since. Real items, people and history stay. */
async function clear() {
  const tagged = async (c: CollectionReference) => (await c.where("demo", "==", true).get()).docs;
  const [items, requests, users, photos, categories, departments] = await Promise.all([col.items(), col.requests(), col.users(), col.photos(), col.categories(), col.departments()].map(tagged));
  const refs = new Map<string, DocumentReference>();
  const take = (docs: { ref: DocumentReference }[]) => docs.forEach((d) => refs.set(d.ref.path, d.ref));
  const matching = async (c: CollectionReference, field: string, values: string[]) => {
    for (let i = 0; i < values.length; i += 30) take((await c.where(field, "in", values.slice(i, i + 30)).get()).docs);
  };
  take([...items, ...requests, ...users]);
  for (const c of [col.movements(), col.logs(), col.notifications()]) take(await tagged(c));
  const itemIds = items.map((d) => d.id);
  await matching(col.requests(), "itemId", itemIds);
  const requestIds = [...refs.values()].filter((r) => r.parent.id === "restock_requests").map((r) => r.id);
  await matching(col.movements(), "itemId", itemIds);
  await matching(col.logs(), "targetId", [...itemIds, ...requestIds]);
  await matching(col.notifications(), "link", [...itemIds.flatMap((i) => [`/inventory/${i}`, `/requests/new?item=${i}`]), ...requestIds.map((i) => `/requests/${i}`)]);
  await matching(col.notifications(), "userId", users.map((u) => u.id));
  await matching(col.push(), "userId", users.map((u) => u.id));
  const photoIds = new Set(photos.map((p) => p.id));
  for (const d of [...items]) if (d.get("photoId")) photoIds.add(d.get("photoId"));
  for (const id of requestIds) { const r = await col.requests().doc(id).get(); for (const p of [...(r.get("photos") ?? []), ...(r.get("receivedPhotos") ?? [])]) photoIds.add(p.id); }

  await inBatches([...refs.values()], (b, ref) => b.delete(ref));
  await Promise.all([...photoIds].map((id) => deletePhoto(id).catch(console.error)));
  for (const u of users) await auth().deleteUser(u.id).catch((e) => { if (e.code !== "auth/user-not-found") throw e; });
  // Categories and departments the demo had to create go too, unless something real uses them now.
  for (const d of categories) if ((await col.items().where("categoryId", "==", d.id).limit(1).get()).empty) await d.ref.delete();
  for (const d of departments) if ((await col.items().where("departmentIds", "array-contains", d.id).limit(1).get()).empty && (await col.users().where("departmentId", "==", d.id).limit(1).get()).empty) await d.ref.delete();
  for (const [id, demo] of Object.entries(DEPARTMENTS)) {
    const ref = col.departments().doc(id), now = (await ref.get()).data();
    if (now) await ref.update(Object.fromEntries(["head", "phone", "location"].filter((k) => now[k] === demo[k] || now[k] === INDONESIAN[demo[k]]).map((k) => [k, ""])));
  }
  await col.system().doc("demo").delete();
}
export async function removeDemo() {
  if (!(await demoLoaded())) throw new AppError(409, "There is no demo data to remove.");
  await clear();
}
