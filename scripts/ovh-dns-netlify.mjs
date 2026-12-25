/**
 * Point becut.fr zone at Netlify (external DNS). Reads ../.env
 * Usage: node scripts/ovh-dns-netlify.mjs
 */
import fs from "node:fs";
import path from "node:path";
import { fileURLToPath } from "node:url";
import ovh from "@ovhcloud/node-ovh";

const __dirname = path.dirname(fileURLToPath(import.meta.url));
const ROOT = path.join(__dirname, "..");

const NETLIFY_APEX_IP = "75.2.60.5";
/** OVH appends the zone name unless the target is FQDN with trailing dot */
const NETLIFY_WWW = "becut.netlify.app.";
const NETLIFY_WWW_BARE = "becut.netlify.app";

function loadEnv() {
  const envPath = path.join(ROOT, ".env");
  const text = fs.readFileSync(envPath, "utf8");
  /** @type {Record<string, string>} */
  const env = {};
  for (const line of text.split("\n")) {
    const t = line.trim();
    if (!t || t.startsWith("#")) continue;
    const i = t.indexOf("=");
    if (i === -1) continue;
    env[t.slice(0, i).trim()] = t.slice(i + 1).trim();
  }
  return env;
}

function clientFromEnv(env) {
  const appKey = env.OVH_APP_KEY;
  const appSecret = env.OVH_APP_SECRET;
  const consumerKey = env.OVH_CONSUMER_KEY;
  const endpoint = env.OVH_ENDPOINT || "ovh-eu";
  const zone = env.OVH_ZONE || "becut.fr";
  for (const [name, val] of [
    ["OVH_APP_KEY", appKey],
    ["OVH_APP_SECRET", appSecret],
    ["OVH_CONSUMER_KEY", consumerKey],
  ]) {
    if (!val) throw new Error(`Missing ${name} in .env`);
  }
  return {
    zone,
    ovh: ovh({ appKey, appSecret, consumerKey, endpoint }),
  };
}

/** @param {import('@ovhcloud/node-ovh')} api */
async function listRecords(api, zone) {
  const ids = await api.requestPromised("GET", `/domain/zone/${zone}/record`);
  const records = await Promise.all(
    ids.map((id) =>
      api.requestPromised("GET", `/domain/zone/${zone}/record/${id}`),
    ),
  );
  return records;
}

/** @param {import('@ovhcloud/node-ovh')} api */
async function deleteRecord(api, zone, id) {
  await api.requestPromised("DELETE", `/domain/zone/${zone}/record/${id}`);
}

/** @param {import('@ovhcloud/node-ovh')} api */
async function createRecord(api, zone, body) {
  await api.requestPromised("POST", `/domain/zone/${zone}/record`, body);
}

/** @param {import('@ovhcloud/node-ovh')} api */
async function refreshZone(api, zone) {
  await api.requestPromised("POST", `/domain/zone/${zone}/refresh`);
}

function normSub(sub) {
  return (sub ?? "").replace(/\.$/, "");
}

function normTarget(t) {
  return (t ?? "").replace(/\.$/, "").toLowerCase();
}

function isApexRecord(rec) {
  const sub = normSub(rec.subDomain);
  return sub === "" || sub === "@";
}

function isWwwRecord(rec) {
  return normSub(rec.subDomain) === "www";
}

const env = loadEnv();
const { zone, ovh: api } = clientFromEnv(env);

const records = await listRecords(api, zone);
console.log(`Zone ${zone}: ${records.length} records before`);

const toDelete = records.filter((rec) => {
  const type = rec.fieldType;
  if (!["A", "AAAA", "CNAME"].includes(type)) return false;
  if (isApexRecord(rec) && (type === "A" || type === "AAAA")) {
    if (type === "A" && normTarget(rec.target) === NETLIFY_APEX_IP) return false;
    return true;
  }
  // CNAME cannot coexist with any other record on www (incl. OVH TXT redirects)
  if (isWwwRecord(rec)) {
    if (type === "CNAME" && normTarget(rec.target) === NETLIFY_WWW_BARE) return false;
    return true;
  }
  return false;
});

for (const rec of toDelete) {
  const label = isApexRecord(rec) ? "@" : rec.subDomain;
  console.log(`DELETE ${rec.fieldType} ${label} → ${rec.target} (id ${rec.id})`);
  await deleteRecord(api, zone, rec.id);
}

const afterDelete = await listRecords(api, zone);
const hasApexA = afterDelete.some(
  (r) => r.fieldType === "A" && isApexRecord(r) && normTarget(r.target) === NETLIFY_APEX_IP,
);
const hasWwwCname = afterDelete.some(
  (r) =>
    r.fieldType === "CNAME" &&
    isWwwRecord(r) &&
    normTarget(r.target) === NETLIFY_WWW_BARE,
);

if (!hasApexA) {
  console.log(`CREATE A @ → ${NETLIFY_APEX_IP}`);
  await createRecord(api, zone, {
    fieldType: "A",
    subDomain: "",
    target: NETLIFY_APEX_IP,
    ttl: 3600,
  });
}

if (!hasWwwCname) {
  console.log(`CREATE CNAME www → ${NETLIFY_WWW}`);
  await createRecord(api, zone, {
    fieldType: "CNAME",
    subDomain: "www",
    target: NETLIFY_WWW,
    ttl: 3600,
  });
}

await refreshZone(api, zone);
console.log("Zone refreshed. TTL propagation may take a few minutes.");

const final = await listRecords(api, zone);
const relevant = final.filter(
  (r) =>
    ["A", "AAAA", "CNAME"].includes(r.fieldType) &&
    (isApexRecord(r) || isWwwRecord(r)),
);
console.log("Apex / www records now:");
for (const r of relevant) {
  const label = isApexRecord(r) ? "@" : r.subDomain;
  console.log(`  ${r.fieldType} ${label} → ${r.target}`);
}