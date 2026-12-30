/**
 * A small in-memory stand-in for Cloud Firestore and Cloud Storage, for tests only.
 * It speaks the same gRPC / HTTP protocols, so the app runs with the real Firebase
 * Admin SDK and no code changes. Transactions are optimistic: if anything a
 * transaction read has changed by commit time, it is aborted and the SDK retries.
 * It also refuses any query that would need a composite index in production.
 *
 * The official emulators work too:  firebase emulators:start --only auth,firestore,storage
 */
import http from "node:http";
import { createRequire } from "node:module";
import path from "node:path";
import grpc from "@grpc/grpc-js";
import loader from "@grpc/proto-loader";

const FIRESTORE_PORT = Number(process.env.FIRESTORE_PORT ?? 8080);
const STORAGE_PORT = Number(process.env.STORAGE_PORT ?? 9199);
const require = createRequire(import.meta.url);
const sdk = path.dirname(require.resolve("@google-cloud/firestore/package.json"));
const protos = path.join(sdk, "build/protos");
const pkg = grpc.loadPackageDefinition(
  loader.loadSync(path.join(protos, "google/firestore/v1/firestore.proto"), {
    includeDirs: [protos], keepCase: false, longs: String, enums: String, oneofs: true, defaults: false,
  }),
);

/** name -> { fields, version, createTime } ; deleted docs keep a version so reads of "missing" conflict too */
const docs = new Map();
const versions = new Map();
const transactions = new Map();
let clock = 0;
let txId = 0;

const stamp = () => ({ seconds: String(Math.floor(Date.now() / 1000)), nanos: (Date.now() % 1000) * 1e6 });
const fail = (code, message) => Object.assign(new Error(message), { code });

const RANK = ["nullValue", "booleanValue", "number", "timestampValue", "stringValue", "bytesValue", "referenceValue", "geoPointValue", "arrayValue", "mapValue"];
const kind = (v) => {
  const k = v.valueType ?? RANK.concat("integerValue", "doubleValue").find((x) => x in v);
  return k === "integerValue" || k === "doubleValue" ? "number" : k;
};
const num = (v) => Number(v.integerValue ?? v.doubleValue);
function compare(a, b) {
  const ka = kind(a), kb = kind(b);
  if (ka !== kb) return RANK.indexOf(ka) - RANK.indexOf(kb);
  const by = (x, y) => (x < y ? -1 : x > y ? 1 : 0);
  if (ka === "number") return by(num(a), num(b));
  if (ka === "timestampValue") return by(Number(a.timestampValue.seconds), Number(b.timestampValue.seconds)) || by(a.timestampValue.nanos, b.timestampValue.nanos);
  if (ka === "nullValue") return 0;
  if (ka === "arrayValue" || ka === "mapValue") return by(JSON.stringify(a), JSON.stringify(b));
  return by(a[ka], b[ka]);
}
const get = (fields, p) => p.split(".").reduce((v, k, i) => (i === 0 ? v?.[k] : v?.mapValue?.fields?.[k]), fields);

function matches(name, fields, filter) {
  if (!filter) return true;
  if (filter.compositeFilter) return filter.compositeFilter.filters.every((f) => matches(name, fields, f));
  const { field, op, value } = filter.fieldFilter ?? {};
  if (!field) throw fail(grpc.status.UNIMPLEMENTED, "filter");
  const v = get(fields, field.fieldPath);
  if (v === undefined) return false;
  if (op === "ARRAY_CONTAINS") return Boolean(v.arrayValue?.values?.some((x) => compare(x, value) === 0));
  if (op === "IN") return value.arrayValue.values.some((x) => compare(x, v) === 0);
  if (kind(v) !== kind(value)) return false;
  const c = compare(v, value);
  return { EQUAL: c === 0, LESS_THAN: c < 0, LESS_THAN_OR_EQUAL: c <= 0, GREATER_THAN: c > 0, GREATER_THAN_OR_EQUAL: c >= 0 }[op]
    ?? (() => { throw fail(grpc.status.UNIMPLEMENTED, op); })();
}
const flat = (f) => (!f ? [] : f.compositeFilter ? f.compositeFilter.filters.flatMap(flat) : [f.fieldFilter]);

/** Firestore serves equality-only queries, or range + order on a single field, without composite indexes. */
function assertNoCompositeIndex(q) {
  const filters = flat(q.where);
  const equality = new Set(filters.filter((f) => f.op === "EQUAL" || f.op === "ARRAY_CONTAINS" || f.op === "IN").map((f) => f.field.fieldPath));
  const ordered = new Set(filters.filter((f) => !["EQUAL", "ARRAY_CONTAINS", "IN"].includes(f.op)).map((f) => f.field.fieldPath));
  for (const o of q.orderBy ?? []) if (o.field.fieldPath !== "__name__") ordered.add(o.field.fieldPath);
  if (ordered.size > 1 || (ordered.size === 1 && equality.size > 0)) {
    throw fail(grpc.status.FAILED_PRECONDITION, `The query requires an index: ${[...equality, ...ordered].join(", ")}`);
  }
}

function runQuery(parent, q) {
  assertNoCompositeIndex(q);
  const prefix = `${parent}/${q.from[0].collectionId}/`;
  let rows = [...docs].filter(([n]) => n.startsWith(prefix) && !n.slice(prefix.length).includes("/"))
    .filter(([n, d]) => matches(n, d.fields, q.where));
  const order = (q.orderBy ?? []).filter((o) => o.field.fieldPath !== "__name__");
  rows = rows.filter(([, d]) => order.every((o) => get(d.fields, o.field.fieldPath) !== undefined));
  rows.sort((a, b) => {
    for (const o of order) {
      const c = compare(get(a[1].fields, o.field.fieldPath), get(b[1].fields, o.field.fieldPath));
      if (c) return o.direction === "DESCENDING" ? -c : c;
    }
    return a[0] < b[0] ? -1 : 1;
  });
  if (q.startAt) {
    rows = rows.filter(([, d]) => {
      const o = order[0];
      const c = compare(get(d.fields, o.field.fieldPath), q.startAt.values[0]) * (o.direction === "DESCENDING" ? -1 : 1);
      return q.startAt.before ? c >= 0 : c > 0;
    });
  }
  const limit = q.limit?.value ?? q.limit;
  return limit ? rows.slice(0, Number(limit)) : rows;
}
const signature = (rows) => rows.map(([n, d]) => `${n}@${d.version}`).join("|");
const toDoc = (name, d) => ({ name, fields: d.fields, createTime: d.createTime, updateTime: d.updateTime });

function begin() {
  const id = Buffer.from(String(++txId));
  transactions.set(id.toString(), { reads: new Map(), queries: [] });
  return id;
}
const txOf = (req) => {
  if (req.newTransaction) { const id = begin(); return { id, tx: transactions.get(id.toString()) }; }
  if (req.transaction?.length) {
    const tx = transactions.get(req.transaction.toString());
    if (!tx) throw fail(grpc.status.INVALID_ARGUMENT, "unknown transaction");
    return { tx };
  }
  return {};
};

function applyWrite(w) {
  const name = w.delete ?? w.update.name;
  const current = docs.get(name);
  const pre = w.currentDocument;
  if (pre?.exists === false && current) throw fail(grpc.status.ALREADY_EXISTS, `Document already exists: ${name}`);
  if (pre?.exists === true && !current) throw fail(grpc.status.NOT_FOUND, `No document to update: ${name}`);
  const version = ++clock;
  if (w.delete) { docs.delete(name); versions.set(name, version); return; }
  let fields = w.update.fields ?? {};
  if (w.updateMask) {
    const merged = structuredClone(current?.fields ?? {});
    for (const p of w.updateMask.fieldPaths ?? []) {
      if (p.includes(".")) throw fail(grpc.status.UNIMPLEMENTED, "nested update");
      if (fields[p] === undefined) delete merged[p]; else merged[p] = fields[p];
    }
    fields = merged;
  }
  for (const { fieldPath, increment } of w.updateTransforms ?? []) {
    if (!increment) throw fail(grpc.status.UNIMPLEMENTED, "transform");
    fields = { ...fields, [fieldPath]: { integerValue: String((fields[fieldPath] ? num(fields[fieldPath]) : 0) + num(increment)) } };
  }
  const t = stamp();
  setImmediate(() => listeners.forEach((l) => l(name)));
  docs.set(name, { fields, version, createTime: current?.createTime ?? t, updateTime: t });
  versions.set(name, version);
}

const unary = (fn) => async (call, cb) => {
  await delay();
  try { cb(null, fn(call.request)); } catch (e) { cb(e.code ? e : fail(grpc.status.INTERNAL, e.stack)); }
};
const stream = (fn) => async (call) => {
  await delay();
  try { for (const r of fn(call.request)) call.write(r); call.end(); } catch (e) { call.emit("error", e.code ? e : fail(grpc.status.INTERNAL, e.stack)); }
};
// A little network time, so simultaneous requests really do overlap.
const delay = () => new Promise((r) => setTimeout(r, 1 + Math.random() * 6));

const server = new grpc.Server({ "grpc.max_receive_message_length": 32 * 1024 * 1024 });
server.addService(pkg.google.firestore.v1.Firestore.service, {
  batchGetDocuments: stream(function* (req) {
    const { id, tx } = txOf(req);
    if (id) yield { transaction: id };
    for (const name of req.documents) {
      tx?.reads.set(name, versions.get(name) ?? 0);
      const d = docs.get(name);
      yield d ? { found: toDoc(name, d), readTime: stamp() } : { missing: name, readTime: stamp() };
    }
  }),
  runQuery: stream(function* (req) {
    const { id, tx } = txOf(req);
    if (id) yield { transaction: id };
    const rows = runQuery(req.parent, req.structuredQuery);
    tx?.queries.push({ parent: req.parent, q: req.structuredQuery, signature: signature(rows) });
    for (const [n, d] of rows) yield { document: toDoc(n, d), readTime: stamp() };
    if (!rows.length) yield { readTime: stamp() };
  }),
  runAggregationQuery: stream(function* (req) {
    const { structuredQuery, aggregations } = req.structuredAggregationQuery;
    const n = runQuery(req.parent, structuredQuery).length;
    yield { result: { aggregateFields: Object.fromEntries(aggregations.map((a) => [a.alias, { integerValue: String(n) }])) }, readTime: stamp() };
  }),
  beginTransaction: unary(() => ({ transaction: begin() })),
  rollback: unary((req) => { transactions.delete(req.transaction.toString()); return {}; }),
  commit: unary((req) => {
    if (req.transaction?.length) {
      const key = req.transaction.toString();
      const tx = transactions.get(key);
      transactions.delete(key);
      const stale = !tx || [...tx.reads].some(([n, v]) => (versions.get(n) ?? 0) !== v)
        || tx.queries.some((x) => signature(runQuery(x.parent, x.q)) !== x.signature);
      if (stale) throw fail(grpc.status.ABORTED, "Too much contention on these documents. Please try again.");
    }
    const undo = [new Map(docs), new Map(versions)];
    try { for (const w of req.writes ?? []) applyWrite(w); } catch (e) {
      docs.clear(); undo[0].forEach((v, k) => docs.set(k, v));
      versions.clear(); undo[1].forEach((v, k) => versions.set(k, v));
      throw e;
    }
    return { writeResults: (req.writes ?? []).map(() => ({ updateTime: stamp() })), commitTime: stamp() };
  }),
});

/**
 * Live listening for browsers, over the same WebChannel protocol the Firebase web SDK uses.
 * Only what the app needs: one document per target, allowed by the rule in firestore.rules.
 */
const listeners = new Set();
const channels = new Map();
const isoStamp = (x) => new Date(Number(x.seconds) * 1000 + x.nanos / 1e6).toISOString();
const token = Buffer.from("resume").toString("base64");
function openChannel(headers) {
  const sid = `s${channels.size + 1}`;
  const jwt = /Authorization:\s*Bearer ([^\r\n]+)/i.exec(headers)?.[1];
  let claims = {};
  try { claims = JSON.parse(Buffer.from(jwt.split(".")[1], "base64url")); } catch { /* not signed in */ }
  const ch = { sid, id: 0, queue: [], out: null, targets: new Map(), claims };
  ch.send = (...messages) => { for (const x of messages) ch.queue.push([++ch.id, [x]]); ch.flush(); };
  ch.flush = () => {
    if (!ch.out || !ch.queue.length) return;
    const text = JSON.stringify(ch.queue.splice(0));
    ch.out.write(`${text.length}\n${text}`);
    if (ch.once) { ch.out.end(); ch.out = null; }
  };
  const settled = () => ({ targetChange: { targetChangeType: "NO_CHANGE", targetIds: [], resumeToken: token, readTime: new Date().toISOString() } });
  const state = (name, targetId) => {
    const d = docs.get(name);
    return d
      ? { documentChange: { document: { name, fields: d.fields, createTime: isoStamp(d.createTime), updateTime: isoStamp(d.updateTime) }, targetIds: [targetId] } }
      : { documentDelete: { document: name, readTime: new Date().toISOString(), removedTargetIds: [targetId] } };
  };
  ch.receive = (x) => {
    if (x.removeTarget) return ch.targets.delete(x.removeTarget);
    const { targetId, documents } = x.addTarget ?? {};
    if (!targetId) return;
    const name = documents?.documents?.[0] ?? "";
    const scope = /\/signals\/([^/]+)$/.exec(name)?.[1];
    if (!scope || ch.claims.scope !== scope) return ch.send({ targetChange: { targetChangeType: "REMOVE", targetIds: [targetId], cause: { code: 7, message: "Missing or insufficient permissions." } } });
    ch.targets.set(targetId, name);
    ch.send({ targetChange: { targetChangeType: "ADD", targetIds: [targetId] } }, state(name, targetId),
      { targetChange: { targetChangeType: "CURRENT", targetIds: [targetId], resumeToken: token, readTime: new Date().toISOString() } }, settled());
  };
  listeners.add((name) => { for (const [id, n] of ch.targets) if (n === name) ch.send(state(name, id), settled()); });
  channels.set(sid, ch);
  return ch;
}
http.createServer((req, res) => {
  const url = new URL(req.url, "http://x"), q = url.searchParams;
  const cors = { "access-control-allow-origin": req.headers.origin ?? "*", "access-control-allow-credentials": "true", "access-control-allow-headers": req.headers["access-control-request-headers"] ?? "*", "access-control-expose-headers": "X-HTTP-Session-Id", "cache-control": "no-cache" };
  if (req.method === "OPTIONS") { res.writeHead(200, cors); return res.end(); }
  if (!url.pathname.endsWith("/Listen/channel")) { res.writeHead(404, cors); return res.end(); }
  let body = "";
  req.on("data", (c) => { body += c; }).on("end", () => {
    const form = new URLSearchParams(body);
    const messages = Array.from({ length: Number(form.get("count") ?? 0) }, (_, i) => JSON.parse(form.get(`req${i}___data__`) ?? "{}"));
    let ch = channels.get(q.get("SID"));
    if (req.method === "POST" && !ch) {
      ch = openChannel(form.get("headers") ?? q.get("$httpHeaders") ?? "");
      const hello = JSON.stringify([[0, ["c", ch.sid, "", 8, 14, 30000]]]);
      res.writeHead(200, { ...cors, "content-type": "text/plain", "x-http-session-id": `g${ch.sid}` });
      res.end(`${hello.length}\n${hello}`);
      return messages.forEach(ch.receive);
    }
    if (!ch) { res.writeHead(400, cors); return res.end("Unknown SID"); }
    if (q.get("TYPE") === "terminate") { ch.targets.clear(); res.writeHead(200, cors); return res.end(); }
    if (req.method === "POST") {
      const ack = JSON.stringify([ch.out ? 1 : 0, ch.id, 0]);
      res.writeHead(200, { ...cors, "content-type": "text/plain" });
      res.end(`${ack.length}\n${ack}`);
      return messages.forEach(ch.receive);
    }
    res.writeHead(200, { ...cors, "content-type": "text/plain" });
    res.flushHeaders();
    ch.once = q.get("CI") === "1";
    ch.out = res;
    res.on("close", () => { if (ch.out === res) ch.out = null; });
    ch.flush();
  });
}).listen(Number(process.env.LISTEN_PORT ?? 8081), "127.0.0.1");

const files = new Map();
const CRC = Array.from({ length: 256 }, (_, n) => { for (let k = 0; k < 8; k++) n = n & 1 ? (n >>> 1) ^ 0x82f63b78 : n >>> 1; return n >>> 0; });
function crc32c(data) {
  let c = 0xffffffff;
  for (const b of data) c = CRC[(c ^ b) & 255] ^ (c >>> 8);
  const out = Buffer.alloc(4);
  out.writeUInt32BE((c ^ 0xffffffff) >>> 0);
  return out.toString("base64");
}
const storage = http.createServer((req, res) => {
  const chunks = [];
  req.on("data", (c) => chunks.push(c));
  req.on("end", () => {
    const url = new URL(req.url, "http://x");
    const json = (code, body) => { res.writeHead(code, { "content-type": "application/json" }); res.end(JSON.stringify(body)); };
    const body = Buffer.concat(chunks);
    if (url.pathname === "/__files") return json(200, [...files.keys()]);
    if (url.pathname === "/__signals") return json(200, Object.fromEntries([...docs].filter(([n]) => n.includes("/signals/")).map(([n, d]) => [n.split("/").at(-1), num(d.fields.count)])));
    if (req.method === "POST" && url.pathname.includes("/o")) {
      const boundary = /boundary=(?:"([^"]+)"|([^;]+))/.exec(req.headers["content-type"] ?? "");
      const mark = Buffer.from(`--${boundary[1] ?? boundary[2]}`);
      const second = body.indexOf(mark, mark.length);
      const start = body.indexOf("\r\n\r\n", second) + 4;
      const name = url.searchParams.get("name") ?? JSON.parse(body.subarray(body.indexOf("\r\n\r\n") + 4, second).toString()).name;
      files.set(name, body.subarray(start, body.lastIndexOf(mark) - 2));
      return json(200, { name, bucket: "test", size: String(files.get(name).length), crc32c: crc32c(files.get(name)) });
    }
    const name = decodeURIComponent(url.pathname.split("/o/")[1] ?? "");
    if (!files.has(name)) return json(404, { error: { code: 404, message: "Not found" } });
    if (req.method === "DELETE") { files.delete(name); res.writeHead(204); return res.end(); }
    if (url.searchParams.get("alt") === "media") { res.writeHead(200, { "content-type": "image/webp", "x-goog-hash": `crc32c=${crc32c(files.get(name))}` }); return res.end(files.get(name)); }
    json(200, { name, bucket: "test", size: String(files.get(name).length), crc32c: crc32c(files.get(name)) });
  });
});

server.bindAsync(`127.0.0.1:${FIRESTORE_PORT}`, grpc.ServerCredentials.createInsecure(), (e) => {
  if (e) throw e;
  storage.listen(STORAGE_PORT, "127.0.0.1", () => console.log(`Local backend ready: firestore ${FIRESTORE_PORT}, storage ${STORAGE_PORT}`));
});
