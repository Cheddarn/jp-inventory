import assert from "node:assert/strict";
import { createECDH, randomBytes, randomUUID } from "node:crypto";
import { readFileSync } from "node:fs";
import { createServer } from "node:http";
import { createRequire } from "node:module";
import { before, test } from "node:test";
import sharp from "sharp";
import { daysLeft, targetStock, toBuy } from "../src/lib/procurement.ts";
import { collectKeys } from "./support/i18n-keys.mjs";

const APP = "http://localhost:3100";
const AUTH = "http://127.0.0.1:9099/identitytoolkit.googleapis.com/v1/accounts:signInWithPassword?key=test-key";
const TODAY = new Date().toISOString().slice(0, 10);

/** A signed-in person using the app. */
class Client {
  cookie = "";
  lang = "en";
  async call(method, path, body, headers = {}) {
    const form = body instanceof FormData;
    const res = await fetch(APP + path, {
      method, body: body === undefined ? undefined : form ? body : JSON.stringify(body),
      headers: { origin: APP, cookie: `lang=${this.lang}; ${this.cookie}`, ...(form ? {} : { "content-type": "application/json" }), ...headers },
    });
    const set = res.headers.getSetCookie().find((c) => c.startsWith("session="));
    if (set) this.cookie = set.split(";")[0];
    const type = res.headers.get("content-type") ?? "";
    return { status: res.status, data: type.includes("json") ? await res.json() : Buffer.from(await res.arrayBuffer()) };
  }
  async ok(...a) { const r = await this.call(...a); assert.equal(r.status, 200, `${a[0]} ${a[1]}: ${JSON.stringify(r.data)}`); return r.data; }
  async denied(status, ...a) { const r = await this.call(...a); assert.equal(r.status, status, `${a[0]} ${a[1]}: ${JSON.stringify(r.data)}`); return r.data; }
}
async function signIn(email, password) {
  const r = await (await fetch(AUTH, { method: "POST", body: JSON.stringify({ email, password, returnSecureToken: true }), headers: { "content-type": "application/json" } })).json();
  const c = new Client();
  c.session = await c.call("POST", "/api/session", { idToken: r.idToken ?? "none" });
  return c;
}
const quantity = async (c, id) => (await c.ok("GET", `/api/items/${id}`)).item.quantity;
const notices = async (c) => (await c.ok("GET", "/api/notifications")).rows;

const P = "Clinic-pass-1";
const anon = new Client();
let admin, manager, physio, physio2, cleaner, meta, gel, soap, towels;
const users = {};

const makeItem = async (over) => (await admin.ok("POST", "/api/items", {
  opId: randomUUID(), name: "Item", sku: randomUUID().slice(0, 8), categoryId: meta.categories[0].id, description: "", quantity: 10,
  minStock: 5, unit: "Bottles", departmentIds: ["physiotherapy"], location: "Cabinet A", photoId: null, ...over,
})).id;
const request = (c, itemId, n = 10, over = {}) =>
  c.ok("POST", "/api/requests", { opId: randomUUID(), itemId, quantityRequested: n, reason: "Running low", photos: [], ...over });
const act = (action, extra = {}) => ({ action, note: "", ...(["approve", "reject", "send"].includes(action) ? { internalNote: "" } : {}), ...extra });
const use = (itemId, n, opId = randomUUID()) => ({ type: "STOCK_OUT", opId, itemId, quantity: n, notes: "Used" });
async function photo(c, kind, bytes, status = 200) {
  const f = new FormData();
  f.set("kind", kind);
  f.set("file", new File([bytes ?? await sharp({ create: { width: 900, height: 600, channels: 3, background: "#4a7" } }).jpeg().toBuffer()], "p.jpg", { type: "image/jpeg" }));
  return c.denied(status, "POST", "/api/photos", f);
}

before(async () => {
  const register = (email, displayName) => fetch(AUTH.replace("signInWithPassword", "signUp"), {
    method: "POST", body: JSON.stringify({ email, password: P, displayName }), headers: { "content-type": "application/json" },
  });
  await register("early@test.dev");
  assert.equal((await signIn("early@test.dev", P)).session.status, 403, "being first is not enough to become Admin");
  await fetch("http://127.0.0.1:9099/identitytoolkit.googleapis.com/v1/projects/demo-clinic/accounts", {
    method: "POST", headers: { "content-type": "application/json", authorization: "Bearer owner" },
    body: JSON.stringify({ localId: "test-admin-uid", email: "admin@test.dev", password: P, displayName: "Ada Admin" }),
  });
  admin = await signIn("admin@test.dev", P);
  assert.equal(admin.session.status, 200);
  meta = await admin.ok("GET", "/api/meta");
  assert.equal(meta.settings.clinicName, "Jade Physio");
  assert.deepEqual([meta.me.role, meta.me.name], ["admin", "Ada Admin"]);
  assert.deepEqual(meta.departments.map((d) => d.name), ["Cleaning Service", "Physiotherapy"]);
  for (const [key, name, role, departmentId] of [
    ["manager", "Maya Manager", "manager", null], ["physio", "Pia Physio", "physiotherapist", "physiotherapy"],
    ["physio2", "Paul Physio", "physiotherapist", "physiotherapy"], ["cleaner", "Carl Cleaner", "cleaning", "cleaning"],
  ]) users[key] = (await admin.ok("POST", "/api/users", { name, email: `${key}@test.dev`, password: P, role, departmentId })).id;
  [manager, physio, physio2, cleaner] = await Promise.all(["manager", "physio", "physio2", "cleaner"].map((k) => signIn(`${k}@test.dev`, P)));
  gel = await makeItem({ name: "Ultrasound gel", sku: "PT-GEL", quantity: 12 });
  soap = await makeItem({ name: "Hand soap", sku: "CL-SOAP", departmentIds: ["cleaning"], quantity: 20 });
  towels = await makeItem({ name: "Disposable towels", sku: "SH-TOWEL", departmentIds: ["physiotherapy", "cleaning"], unit: "Packs", quantity: 30 });
});

test("signed-out visitors get nothing", async () => {
  for (const p of ["/api/items", "/api/requests", "/api/movements", "/api/users", "/api/meta", "/api/activity", "/api/dashboard", "/api/notifications", "/api/reports"]) await anon.denied(401, "GET", p);
  await anon.denied(401, "POST", "/api/movements", use(gel, 1));
  assert.equal((await signIn("admin@test.dev", "wrong")).session.status, 401);
});

test("an account that exists only in Firebase Auth cannot get in", async () => {
  await fetch(AUTH.replace("signInWithPassword", "signUp"), { method: "POST", body: JSON.stringify({ email: "stranger@test.dev", password: P }), headers: { "content-type": "application/json" } });
  assert.equal((await signIn("stranger@test.dev", P)).session.status, 403);
});

test("writes from another website are refused", async () => {
  await admin.denied(403, "POST", "/api/categories", { name: "Evil" }, { origin: "https://evil.example" });
});

test("staff see only their own department, plus shared items", async () => {
  const names = async (c) => (await c.ok("GET", "/api/items")).map((i) => i.name);
  assert.deepEqual(await names(physio), ["Disposable towels", "Ultrasound gel"]);
  assert.deepEqual(await names(cleaner), ["Disposable towels", "Hand soap"]);
  assert.equal((await names(manager)).length, 3);
  await physio.denied(403, "GET", `/api/items/${soap}`);
  await cleaner.denied(403, "GET", `/api/items/${gel}`);
  await cleaner.denied(403, "GET", `/api/movements?item=${gel}`);
  await physio.denied(403, "POST", "/api/movements", use(soap, 1));
  await physio.denied(403, "POST", "/api/requests", { opId: randomUUID(), itemId: soap, quantityRequested: 5, reason: "x", photos: [] });
  const leaked = (await physio.ok("GET", "/api/movements?department=cleaning")).rows;
  assert.ok(leaked.every((m) => m.departmentId === "physiotherapy"), "department filter must not widen access");
});

test("only Admin can change master records, users and settings", async () => {
  const item = { name: "X", sku: "X", categoryId: meta.categories[0].id, description: "", minStock: 1, unit: "Boxes", departmentIds: ["physiotherapy"], location: "", photoId: null };
  for (const c of [manager, physio, cleaner]) {
    await c.denied(403, "POST", "/api/items", { ...item, quantity: 1, opId: randomUUID() });
    await c.denied(403, "PUT", `/api/items/${gel}`, item);
    await c.denied(403, "DELETE", `/api/items/${gel}`);
    await c.denied(403, "GET", "/api/users");
    await c.denied(403, "PUT", `/api/users/${users.physio}`, { name: "Me", role: "admin", departmentId: null, active: true });
    await c.denied(403, "GET", "/api/activity");
    await c.denied(403, "PUT", "/api/settings", { clinicName: "x", timezone: "UTC" });
    await c.denied(403, "POST", "/api/departments", { name: "x", code: "XX", head: "", phone: "", location: "", staffRole: "cleaning", description: "" });
    await c.denied(403, "POST", "/api/movements", { type: "ADJUSTMENT", opId: randomUUID(), itemId: gel, newQuantity: 99, notes: "x" });
    await c.denied(403, "POST", "/api/movements", { type: "STOCK_IN", opId: randomUUID(), itemId: gel, quantity: 5, transactionDate: TODAY, notes: "" });
  }
  await manager.denied(403, "POST", "/api/movements", use(gel, 1));
  await physio.denied(403, "GET", `/api/reports?type=inventory&from=${TODAY}&to=${TODAY}`);
  await manager.denied(403, "GET", `/api/reports?type=activity&from=${TODAY}&to=${TODAY}`);
});

test("a cleaner can't be placed in Physiotherapy", async () => {
  await admin.denied(422, "PUT", `/api/users/${users.cleaner}`, { name: "Carl Cleaner", role: "cleaning", departmentId: "physiotherapy", active: true });
  await admin.denied(409, "PUT", `/api/users/${(await admin.ok("GET", "/api/meta")).me.id}`, { name: "Ada", role: "manager", departmentId: null, active: true });
});

test("full restock workflow, every step by the right role only", async () => {
  const start = await quantity(admin, gel);
  const pic = await photo(physio, "empty");
  await physio2.denied(422, "POST", "/api/requests", { opId: randomUUID(), itemId: gel, quantityRequested: 10, reason: "x", photos: [pic] });
  const { id, code } = await request(physio, gel, 10, { photos: [pic] });
  assert.match(code, /^RR-\d{5}$/);
  const url = `/api/requests/${id}`;
  const go = (c, action, extra) => c.ok("POST", url, act(action, extra));
  const no = (c, status, action, extra) => c.denied(status, "POST", url, act(action, extra));
  const receive = { quantityReceived: 7, receivedOn: TODAY, photos: [], note: "One box short" };

  let r = (await manager.ok("GET", url)).request;
  assert.equal(r.status, "PENDING");
  assert.deepEqual([r.stockAtRequest, r.minStock, r.quantityRequested], [12, 5, 10]);
  assert.ok((await notices(manager)).some((n) => n.title.includes(code)));
  await cleaner.denied(403, "GET", url);
  await manager.ok("GET", `/api/photos/${pic.id}`);
  await physio2.ok("GET", `/api/photos/${pic.id}`);
  await cleaner.denied(403, "GET", `/api/photos/${pic.id}`);
  await anon.denied(401, "GET", `/api/photos/${pic.id}`);

  for (const a of ["approve", "send"]) await no(physio, 403, a);
  await no(physio, 403, "reject", { note: "no" });
  await no(manager, 409, "send");
  await no(physio, 409, "receive", receive);
  await no(physio, 409, "stock");
  await go(manager, "approve", { internalNote: "Order from supplier B" });
  assert.ok((await notices(physio2)).some((n) => n.title === `${code} is approved`));
  assert.equal(await quantity(admin, gel), start, "approving must not add stock");
  assert.equal((await manager.ok("GET", url)).request.internalNotes.length, 1);
  assert.equal((await physio.ok("GET", url)).request.internalNotes, undefined, "internal notes stay with management");

  await no(cleaner, 403, "send");
  await go(manager, "send");
  assert.equal(await quantity(admin, gel), start, "sending must not add stock");
  for (const c of [manager, admin, cleaner]) await no(c, 403, "receive", receive);
  await no(physio, 409, "stock");
  await go(physio, "receive", receive);
  assert.equal(await quantity(admin, gel), start, "receiving must not add stock");
  for (const c of [manager, admin, cleaner]) await no(c, 403, "stock");

  const results = await Promise.all(Array.from({ length: 6 }, (_, i) => (i % 2 ? physio : physio2).call("POST", url, act("stock"))));
  assert.equal(results.filter((x) => x.status === 200).length, 1, "exactly one of six simultaneous taps may stock");
  assert.equal(await quantity(admin, gel), start + 7, "only what arrived is added, once");
  await no(physio, 409, "stock");

  r = (await physio.ok("GET", url)).request;
  assert.equal(r.discrepancy, -3);
  assert.deepEqual(r.history.map((h) => [h.status, h.userName]), [
    ["PENDING", "Pia Physio"], ["APPROVED", "Maya Manager"], ["SENDING", "Maya Manager"], ["RECEIVED", "Pia Physio"], ["STOCKED", r.history[4].userName],
  ]);
  assert.ok(r.history.every((h) => h.at && h.userId));
  const titles = (await notices(manager)).map((n) => n.title);
  assert.ok(titles.includes(`${code} is received`) && titles.includes(`${code} is stocked`));
  const logs = (await admin.ok("GET", "/api/activity")).rows.filter((l) => l.targetId === id).map((l) => l.action);
  assert.deepEqual(logs.reverse(), ["request.submitted", "request.approved", "request.sending", "request.received", "request.stocked"]);
});

test("rejecting needs a reason and ends the request", async () => {
  const { id, code } = await request(cleaner, soap);
  await manager.denied(422, "POST", `/api/requests/${id}`, act("reject"));
  await manager.ok("POST", `/api/requests/${id}`, act("reject", { note: "Enough until March" }));
  await manager.denied(409, "POST", `/api/requests/${id}`, act("approve"));
  assert.ok((await notices(cleaner)).some((n) => n.title === `${code} is rejected` && n.body.includes("Enough until March")));
  assert.equal((await cleaner.ok("GET", "/api/requests?open=1")).length, 0);
});

test("a restock request doesn't need a reason", async () => {
  const send = (extra) => physio.ok("POST", "/api/requests", { opId: randomUUID(), itemId: gel, quantityRequested: 1, photos: [], ...extra });
  for (const extra of [{}, { reason: "" }]) {
    const { id } = await send(extra);
    assert.equal((await manager.ok("GET", `/api/requests/${id}`)).request.reason, "");
    await manager.ok("POST", `/api/requests/${id}`, act("reject", { note: "Test" }));
  }
});

test("managers can't submit requests", () =>
  manager.denied(403, "POST", "/api/requests", { opId: randomUUID(), itemId: gel, quantityRequested: 1, reason: "x", photos: [] }));

test("simultaneous usage is exact and never goes below zero", async () => {
  const id = await makeItem({ name: "Tape", quantity: 10, minStock: 2, unit: "Rolls" });
  const r = await Promise.all(Array.from({ length: 16 }, (_, i) => (i % 2 ? physio : physio2).call("POST", "/api/movements", use(id, 1))));
  const okCount = r.filter((x) => x.status === 200).length;
  const left = await quantity(admin, id);
  assert.equal(left, 10 - okCount);
  assert.ok(left >= 0);
  assert.ok(r.every((x) => [200, 422, 503].includes(x.status)), JSON.stringify(r.map((x) => x.status)));
  await physio.denied(422, "POST", "/api/movements", use(id, left + 1));
  const rows = (await admin.ok("GET", `/api/movements?item=${id}`)).rows;
  assert.equal(rows.length, okCount + 1);
  for (const m of rows) assert.equal(m.previousQuantity + m.change, m.newQuantity);
});

test("a repeated tap is counted once", async () => {
  const before = await quantity(admin, towels);
  const tap = use(towels, 2);
  await Promise.all([physio.ok("POST", "/api/movements", tap), physio.ok("POST", "/api/movements", tap)]);
  await physio.ok("POST", "/api/movements", tap);
  assert.equal(await quantity(admin, towels), before - 2);
});

test("low and out of stock alerts are sent once per change", async () => {
  const id = await makeItem({ name: "Garbage bags", departmentIds: ["cleaning"], quantity: 8, minStock: 5, unit: "Packs" });
  const alerts = async () => (await notices(manager)).filter((n) => n.link === `/inventory/${id}`).length;
  await cleaner.ok("POST", "/api/movements", use(id, 2)); assert.equal(await alerts(), 0);
  await cleaner.ok("POST", "/api/movements", use(id, 1)); assert.equal(await alerts(), 1);
  assert.equal((await admin.ok("GET", `/api/items/${id}`)).item.status, "LOW_STOCK");
  await cleaner.ok("POST", "/api/movements", use(id, 1)); assert.equal(await alerts(), 1, "still low: stay quiet");
  await cleaner.ok("POST", "/api/movements", use(id, 4)); assert.equal(await alerts(), 2);
  assert.equal((await admin.ok("GET", `/api/items/${id}`)).item.status, "OUT_OF_STOCK");
  assert.ok(!(await notices(physio)).some((n) => n.link === `/inventory/${id}`));
  await manager.ok("POST", `/api/items/${id}/remind`);
  assert.ok((await notices(cleaner)).some((n) => n.link === `/requests/new?item=${id}`));
});

test("stock in, adjustment and unit rules", async () => {
  const id = await makeItem({ name: "Floor cleaner", departmentIds: ["cleaning"], unit: "Liters", quantity: 4.5 });
  await cleaner.ok("POST", "/api/movements", use(id, 0.35));
  assert.equal(await quantity(admin, id), 4.15);
  await admin.ok("POST", "/api/movements", { type: "STOCK_IN", opId: randomUUID(), itemId: id, quantity: 5, transactionDate: TODAY, notes: "Delivery" });
  const adjust = { type: "ADJUSTMENT", opId: randomUUID(), itemId: id, newQuantity: 8, notes: "" };
  await admin.denied(422, "POST", "/api/movements", adjust);
  await admin.ok("POST", "/api/movements", { ...adjust, notes: "Shelf count" });
  const [m] = (await admin.ok("GET", `/api/movements?item=${id}`)).rows;
  assert.deepEqual([m.type, m.previousQuantity, m.newQuantity, m.notes], ["ADJUSTMENT", 9.15, 8, "Shelf count"]);
  await physio.denied(422, "POST", "/api/movements", use(gel, 1.5));
  await physio.denied(422, "POST", "/api/movements", use(gel, -3));
  await admin.denied(422, "POST", "/api/movements", { type: "STOCK_OUT", opId: randomUUID(), itemId: towels, quantity: 1, notes: "" });
});

test("items: unique SKU, minimum level alert, and safe delete", async () => {
  const id = await makeItem({ name: "Mop", sku: "CL-MOP", departmentIds: ["cleaning"], unit: "Pieces" });
  const edit = { name: "Mop", sku: "cl-soap", categoryId: meta.categories[0].id, description: "", minStock: 12, unit: "Pieces", departmentIds: ["cleaning"], location: "", photoId: null };
  await admin.denied(422, "PUT", `/api/items/${id}`, edit);
  await admin.ok("PUT", `/api/items/${id}`, { ...edit, sku: "CL-MOP" });
  assert.ok((await notices(admin)).some((n) => n.title === "Mop is running low"));
  const { id: rid } = await request(cleaner, id);
  await admin.denied(409, "DELETE", `/api/items/${id}`);
  await admin.ok("POST", `/api/requests/${rid}`, act("reject", { note: "Discontinued" }));
  await admin.ok("DELETE", `/api/items/${id}`);
  await admin.denied(404, "GET", `/api/items/${id}`);
  await admin.denied(409, "DELETE", "/api/departments/cleaning");
  await admin.denied(409, "DELETE", `/api/categories/${meta.categories[0].id}`);
});

test("photos: only real images, right roles, replaced files are removed", async () => {
  await photo(physio, "request", Buffer.from("<script>alert(1)</script>"), 415);
  await photo(physio, "product", undefined, 403);
  await photo(manager, "request", undefined, 403);
  const [a, b] = [await photo(admin, "product"), await photo(admin, "product")];
  const id = await makeItem({ name: "Exercise mat", photoId: a.id, unit: "Pieces" });
  const { item } = await physio.ok("GET", `/api/items/${id}`);
  assert.equal((await sharp(await physio.ok("GET", `/api/photos/${a.id}`)).metadata()).format, "webp");
  await cleaner.denied(403, "GET", `/api/photos/${a.id}`);
  const { name, sku, categoryId, description, minStock, unit, departmentIds, location } = item;
  await admin.ok("PUT", `/api/items/${id}`, { name, sku, categoryId, description, minStock, unit, departmentIds, location, photoId: b.id });
  await admin.denied(404, "GET", `/api/photos/${a.id}`);
  const files = await (await fetch("http://127.0.0.1:9199/__files")).json();
  assert.ok(!files.some((f) => f.includes(a.id)) && files.some((f) => f.includes(b.id)));
});

test("notifications belong to one person", async () => {
  const [n] = await notices(manager);
  await physio.ok("POST", "/api/notifications", { id: n.id });
  assert.equal((await notices(manager))[0].read, false);
  await manager.ok("POST", "/api/notifications", { id: null });
  assert.equal((await manager.ok("GET", "/api/notifications?count=1")).unread, 0);
});

test("dashboards and all reports load for the right roles", async () => {
  for (const c of [admin, manager, physio, cleaner]) await c.ok("GET", "/api/dashboard");
  const d = await cleaner.ok("GET", "/api/dashboard");
  await makeItem({ name: "Gloves", quantity: 2, minStock: 5, unit: "Boxes" });
  await makeItem({ name: "Empty", quantity: 0, unit: "Boxes" });
  assert.ok(d.recentMovements.every((m) => m.departmentId === "cleaning") && d.openRequests.every((r) => r.departmentId === "cleaning"));
  for (const type of ["inventory", "department", "low-stock", "out-of-stock", "movements", "usage", "requests", "activity"]) {
    const day = new Intl.DateTimeFormat("en-CA", { timeZone: "Asia/Jakarta" }).format(new Date());
    const r = await admin.ok("GET", `/api/reports?type=${type}&from=${day}&to=${day}`);
    assert.ok(r.columns.length && r.rows.length, `${type} report is empty`);
    await admin.ok("GET", `/api/reports?type=${type}&from=${day}&to=${day}&department=cleaning&category=${meta.categories[0].id}`);
  }
});

test("paging walks the whole history without gaps", async () => {
  const seen = new Set();
  let cursor = null;
  do {
    const p = await admin.ok("GET", `/api/activity${cursor ? `?cursor=${encodeURIComponent(cursor)}` : ""}`);
    for (const r of p.rows) { assert.ok(!seen.has(r.id)); seen.add(r.id); }
    cursor = p.nextCursor;
  } while (cursor);
  assert.ok(seen.size > 40);
});

test("push notifications reach the right phones, encrypted, and dead phones are forgotten", async () => {
  const ece = createRequire(import.meta.url)("http_ece");
  const received = [];
  const service = createServer((req, res) => {
    const parts = [];
    req.on("data", (c) => parts.push(c)).on("end", () => { received.push({ url: req.url, headers: req.headers, body: Buffer.concat(parts) }); res.writeHead(req.url === "/gone" ? 410 : 201).end(); });
  });
  await new Promise((r) => service.listen(9210, "127.0.0.1", r));
  try {
    const phone = (path) => {
      const key = createECDH("prime256v1"); key.generateKeys(); const auth = randomBytes(16);
      return { key, auth, sub: { endpoint: `http://127.0.0.1:9210${path}`, keys: { p256dh: key.getPublicKey("base64url"), auth: auth.toString("base64url") } } };
    };
    const read = (p, m) => JSON.parse(ece.decrypt(m.body, { version: "aes128gcm", privateKey: p.key, authSecret: p.auth }).toString());
    const waitFor = async (n) => { for (let i = 0; i < 60 && received.length < n; i++) await new Promise((r) => setTimeout(r, 50)); assert.equal(received.length, n); };
    const [mia, pia, gone] = [phone("/manager"), phone("/physio"), phone("/gone")];
    await anon.denied(401, "POST", "/api/push", mia.sub);
    await manager.denied(422, "POST", "/api/push", { ...mia.sub, endpoint: "https://internal.example/steal" });
    await manager.ok("POST", "/api/push", mia.sub);
    await manager.ok("POST", "/api/push", gone.sub);
    await physio.ok("POST", "/api/push", pia.sub);
    const { id, code } = await request(physio, gel, 3);
    await waitFor(2);
    const got = received.find((m) => m.url === "/manager");
    assert.deepEqual(read(mia, got), { title: `New request ${code}`, body: "Physiotherapy needs 3 bottles of Ultrasound gel.", link: `/requests/${id}`, tag: `/requests/${id}` });
    assert.match(got.headers.authorization, /^vapid t=.+, k=.+/);
    received.length = 0;
    await manager.ok("POST", `/api/requests/${id}`, act("approve"));
    await waitFor(1);
    assert.equal(read(pia, received[0]).title, `${code} is approved`);
    received.length = 0;
    assert.equal((await manager.ok("POST", "/api/push/test")).delivered, 1, "the 410 phone was removed");
    await manager.ok("DELETE", "/api/push", { endpoint: mia.sub.endpoint });
    assert.equal((await manager.ok("POST", "/api/push/test")).delivered, 0);
    await manager.ok("POST", `/api/requests/${id}`, act("send"));
  } finally { service.close(); }
});

test("each item has its own minimum, which only Admin can set", async () => {
  const id = await makeItem({ name: "Foam roller", quantity: 6, minStock: 2, unit: "Pieces" });
  for (const c of [manager, physio]) await c.denied(403, "PUT", `/api/items/${id}/minimum`, { minStock: 1 });
  await admin.denied(422, "PUT", `/api/items/${id}/minimum`, { minStock: -1 });
  await admin.denied(422, "PUT", `/api/items/${id}/minimum`, { minStock: 1.5 });
  await admin.ok("PUT", `/api/items/${id}/minimum`, { minStock: 6 });
  assert.equal((await admin.ok("GET", `/api/items/${id}`)).item.status, "LOW_STOCK");
  assert.ok((await notices(manager)).some((n) => n.title === "Foam roller is running low"));
});

test("department master data is saved and codes are unique", async () => {
  const data = { name: "Hydrotherapy", code: "hyd", staffRole: "physiotherapist", head: "Dr. Sari", phone: "+62 61 555 0100", location: "Floor 2", description: "" };
  const { id } = await admin.ok("POST", "/api/departments", data);
  const saved = (await admin.ok("GET", "/api/meta")).departments.find((d) => d.id === id);
  assert.deepEqual([saved.code, saved.head, saved.phone, saved.location], ["HYD", "Dr. Sari", "+62 61 555 0100", "Floor 2"]);
  await admin.denied(422, "POST", "/api/departments", { ...data, name: "Other" });
  await admin.ok("DELETE", `/api/departments/${id}`);
});

test("sign-in lasts a year, can't be forged, and ends when the password changes", async () => {
  const c = await signIn("manager@test.dev", P);
  const r = await fetch(`${APP}/api/session`, { method: "DELETE", headers: { origin: APP } });
  assert.match(r.headers.get("set-cookie"), /session=;/);
  const [payload, mac] = c.cookie.slice(8).split(".");
  const [uid, at, renewed] = JSON.parse(Buffer.from(payload, "base64url"));
  assert.ok(Date.now() - at < 60_000 && renewed === at && uid === users.manager);
  const forged = new Client();
  forged.cookie = `session=${Buffer.from(JSON.stringify([(await admin.ok("GET", "/api/meta")).me.id, at, renewed])).toString("base64url")}.${mac}`;
  await forged.denied(401, "GET", "/api/users");
  await admin.ok("PUT", `/api/users/${users.manager}`, { name: "Maya Manager", role: "manager", departmentId: null, active: true, password: "New-clinic-pass-2" });
  await c.denied(401, "GET", "/api/items");
  assert.equal((await signIn("manager@test.dev", "New-clinic-pass-2")).session.status, 200);
});

test("demo data loads consistently and comes out without touching real records", async () => {
  const everything = async () => ({ items: (await admin.ok("GET", "/api/items")).map((i) => i.id).sort(), users: (await admin.ok("GET", "/api/users")).map((u) => u.id).sort() });
  const before = await everything();
  await physio.denied(403, "POST", "/api/demo");
  const demo = await admin.ok("POST", "/api/demo");
  await admin.denied(409, "POST", "/api/demo");
  assert.equal(demo.users.length, 5);
  assert.equal(demo.photos, 16);
  const items = (await admin.ok("GET", "/api/items")).filter((i) => !before.items.includes(i.id));
  assert.equal(items.length, 16);
  for (const i of items) {
    const rows = (await admin.ok("GET", `/api/movements?item=${i.id}`)).rows;
    assert.equal(rows[0].newQuantity, i.quantity, i.name);
    rows.forEach((m, n) => {
      assert.ok(m.previousQuantity >= 0 && Math.abs(m.previousQuantity + m.change - m.newQuantity) < 0.001, i.name);
      if (rows[n + 1]) assert.equal(rows[n + 1].newQuantity, m.previousQuantity, `${i.name} history has a gap`);
    });
  }
  const staff = await signIn("physio@jadephysio.example", demo.password);
  assert.equal(staff.session.status, 200);
  const tape = items.find((i) => i.sku === "PT-GEL-250");
  await staff.ok("POST", "/api/movements", use(tape.id, 1)); // real use of a demo item is cleaned up too
  assert.ok((await staff.ok("GET", "/api/requests?open=1")).length >= 4);
  await admin.ok("DELETE", "/api/demo");
  assert.deepEqual(await everything(), before);
  assert.equal((await staff.call("GET", "/api/items")).status, 401);
  assert.ok(!(await admin.ok("GET", "/api/movements")).rows.some((m) => items.some((i) => i.id === m.itemId)));
  assert.ok(!(await admin.ok("GET", "/api/requests")).rows.some((r) => items.some((i) => i.id === r.itemId)));
});

test("every text has an Indonesian version with the same placeholders", async () => {
  const source = readFileSync("src/lib/i18n-id.ts", "utf8");
  const ID = Object.fromEntries([...source.matchAll(/^ {2}("(?:[^"\\]|\\.)*"): ("(?:[^"\\]|\\.)*"),$/gm)].map((x) => [JSON.parse(x[1]), JSON.parse(x[2])]));
  assert.ok(Object.keys(ID).length > 500);
  assert.deepEqual(collectKeys().filter((k) => !(k in ID)), []);
  const slots = (s) => (s.match(/\{\w+\}/g) ?? []).sort().join();
  for (const [en, id] of Object.entries(ID)) assert.equal(slots(id), slots(en), en);
});

test("each person reads messages in their own language, Indonesian by default", async () => {
  const id = await makeItem({ name: "Perban", quantity: 7, minStock: 6, unit: "Boxes" });
  await physio.ok("POST", "/api/movements", use(id, 2));
  const as = async (c, lang, path) => { const x = new Client(); x.cookie = c.cookie; x.lang = lang; return x.call("GET", path); };
  const title = async (l) => (await as(admin, l, "/api/notifications")).data.rows.find((n) => n.link === `/inventory/${id}`);
  assert.deepEqual([(await title("id")).title, (await title("id")).body], ["Perban menipis", "Sisa 5 kotak, minimumnya 6."]);
  assert.deepEqual([(await title("en")).title, (await title("en")).body], ["Perban is running low", "5 boxes left, minimum is 6."]);
  assert.equal((await as(admin, "xx", "/api/notifications")).data.rows.find((n) => n.link === `/inventory/${id}`).title, "Perban menipis", "anything unknown means Indonesian");
  assert.equal((await as(anon, "id", "/api/items")).data.error, "Sesi Anda berakhir. Silakan masuk lagi.");
  const page = async (cookie) => (await fetch(`${APP}/login`, { headers: { cookie } })).text();
  assert.match(await page(""), /<html lang="id"[\s\S]*Kata sandi/);
  assert.match(await page("lang=en"), /<html lang="en"[\s\S]*Password/);
  const day = new Intl.DateTimeFormat("en-CA", { timeZone: "Asia/Jakarta" }).format(new Date());
  const report = (await as(admin, "id", `/api/reports?type=inventory&from=${day}&to=${day}`)).data;
  assert.equal(report.columns[0].label, "Produk");
  assert.ok(report.rows.some((x) => x.status === "Menipis" && x.unit === "Kotak"));
});

test("the purchase plan counts usage, requests and deliveries, and prices stay with management", async () => {
  const id = await makeItem({ name: "Kinesio strips", quantity: 40, minStock: 10, unit: "Packs", price: 25000, supplier: "Medis" });
  const line = async () => (await admin.ok("GET", "/api/procurement")).items.find((i) => i.id === id);
  await physio.ok("POST", "/api/movements", use(id, 21));
  await physio.ok("POST", "/api/movements", use(id, 7));
  let i = await line();
  assert.deepEqual([i.quantity, i.used, i.perDay, i.price, i.supplier, i.requested, i.incoming], [12, 28, 4, 25000, "Medis", 0, 0], "a new item is averaged over a week, not a day");
  assert.equal(targetStock(i, 28), 10 + 4 * 28);
  assert.equal(toBuy(i, 28), 110);
  assert.equal(daysLeft(i), 3);
  const { id: rid } = await request(physio, id, 200);
  i = await line();
  assert.deepEqual([i.requested, toBuy(i, 28)], [200, 200], "never less than departments asked for");
  await admin.ok("POST", `/api/requests/${rid}`, act("approve"));
  await admin.ok("POST", `/api/requests/${rid}`, act("send"));
  i = await line();
  assert.deepEqual([i.requested, i.incoming, toBuy(i, 28)], [0, 200, 0], "goods on the way are not bought twice");
  assert.equal(toBuy({ ...i, incoming: 0, quantity: 30, used: 0, perDay: 0 }, 28), 0, "unused and not low: don't buy");
  assert.equal(toBuy({ ...i, incoming: 0, quantity: 4, used: 0, perDay: 0 }, 28), 16, "unused but low: back to twice the minimum");
  await physio.denied(403, "GET", "/api/procurement");
  const seen = (await physio.ok("GET", `/api/items/${id}`)).item;
  assert.ok(!("price" in seen) && !("supplier" in seen));
  assert.ok((await physio.ok("GET", "/api/items")).every((x) => !("price" in x)));
  assert.equal((await admin.ok("GET", `/api/items/${id}`)).item.price, 25000);
});

test("SKUs are generated per department, skip codes in use, and never repeat", async () => {
  const make = async (over) => (await admin.ok("GET", `/api/items/${await makeItem({ name: "Auto", sku: "", ...over })}`)).item.sku;
  assert.equal(await make({}), "PHY-0001");
  await makeItem({ name: "By hand", sku: "phy-0002" });
  assert.equal(await make({}), "PHY-0003");
  assert.equal(await make({ departmentIds: ["cleaning"] }), "CLN-0001");
  assert.equal(await make({ departmentIds: ["physiotherapy", "cleaning"] }), "SHR-0001");
  const together = await Promise.all(Array.from({ length: 4 }, () => make({ departmentIds: ["cleaning"] })));
  assert.deepEqual(together.sort(), ["CLN-0002", "CLN-0003", "CLN-0004", "CLN-0005"]);
});

test("a change signals the affected department and management, and nobody else", async () => {
  assert.equal(readFileSync("firestore.rules", "utf8"), readFileSync("src/server/rules.ts", "utf8").match(/FIRESTORE_RULES = `([\s\S]*)`;/)[1].replaceAll("\\`", "`").replaceAll("\\${", "${"), "src/server/rules.ts must match firestore.rules");
  await anon.denied(401, "GET", "/api/realtime");
  const scope = async (c) => (await c.ok("GET", "/api/realtime")).scope;
  assert.deepEqual([await scope(admin), await scope(physio), await scope(cleaner)], ["management", "physiotherapy", "cleaning"]);
  await physio.denied(403, "POST", "/api/realtime/rules");
  await new Promise((r) => setTimeout(r, 400));
  const counts = async () => (await fetch("http://127.0.0.1:9199/__signals")).json();
  const delta = async (work) => {
    const before = await counts();
    await work();
    await new Promise((r) => setTimeout(r, 400));
    const after = await counts();
    return Object.fromEntries(["management", "physiotherapy", "cleaning"].map((k) => [k, (after[k] ?? 0) - (before[k] ?? 0)]));
  };
  let id;
  assert.deepEqual(await delta(async () => { ({ id } = await request(physio, gel, 2)); }), { management: 1, physiotherapy: 1, cleaning: 0 });
  assert.deepEqual(await delta(() => admin.ok("POST", `/api/requests/${id}`, act("approve"))), { management: 1, physiotherapy: 1, cleaning: 0 });
  assert.deepEqual(await delta(() => physio.denied(403, "POST", `/api/requests/${id}`, act("send"))), { management: 0, physiotherapy: 0, cleaning: 0 }, "a refused action changes nothing");
  assert.deepEqual(await delta(() => physio.ok("POST", "/api/movements", use(towels, 1))), { management: 1, physiotherapy: 1, cleaning: 1 }, "shared items reach both");
  assert.deepEqual(await delta(() => admin.ok("POST", "/api/categories", { name: "Signal test" })), { management: 1, physiotherapy: 1, cleaning: 1 });
});

test("everyone in a department shares its stock and can confirm each other's deliveries", async () => {
  await admin.ok("POST", "/api/users", { name: "Cici Cleaner", email: "cleaner2@test.dev", password: P, role: "cleaning", departmentId: "cleaning" });
  const colleague = await signIn("cleaner2@test.dev", P);
  const names = async (c) => (await c.ok("GET", "/api/items")).map((i) => i.id);
  assert.deepEqual(await names(colleague), await names(cleaner));
  const before = await quantity(cleaner, soap);
  const { id, code } = await request(cleaner, soap, 4);
  const url = `/api/requests/${id}`;
  assert.ok((await colleague.ok("GET", "/api/requests?open=1")).some((r) => r.id === id), "a colleague sees the request");
  const boss = await signIn("admin@test.dev", P);
  await boss.ok("POST", url, act("approve"));
  await boss.ok("POST", url, act("send"));
  for (const c of [cleaner, colleague]) assert.ok((await notices(c)).some((n) => n.title === `${code} is sending`), "both are told");
  await physio.denied(403, "POST", url, act("receive", { quantityReceived: 4, receivedOn: TODAY, photos: [] }));
  await colleague.ok("POST", url, act("receive", { quantityReceived: 4, receivedOn: TODAY, photos: [] }));
  await cleaner.ok("POST", url, act("stock"));
  assert.equal(await quantity(colleague, soap), before + 4);
  assert.deepEqual((await cleaner.ok("GET", url)).request.history.slice(-2).map((h) => h.userName), ["Cici Cleaner", "Carl Cleaner"]);
});

test("role changes and deactivation apply immediately", async () => {
  await admin.ok("PUT", `/api/users/${users.physio2}`, { name: "Paul Physio", role: "cleaning", departmentId: "cleaning", active: true });
  await physio2.denied(403, "GET", `/api/items/${gel}`);
  await admin.ok("PUT", `/api/users/${users.physio2}`, { name: "Paul Physio", role: "cleaning", departmentId: "cleaning", active: false });
  await physio2.denied(401, "GET", "/api/items");
  assert.notEqual((await signIn("physio2@test.dev", P)).session.status, 200);
  await cleaner.ok("DELETE", "/api/session");
  assert.equal((await cleaner.call("GET", "/api/items")).status, 401);
});

