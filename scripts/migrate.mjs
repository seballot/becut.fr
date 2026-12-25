/**
 * One-time / repeatable migration: download assets from becut.fr and write act YAML.
 * Usage: node scripts/migrate.mjs
 */
import fs from "node:fs/promises";
import path from "node:path";
import { fileURLToPath } from "node:url";
import { dump as yamlDump } from "js-yaml";
import sharp from "sharp";

const __dirname = path.dirname(fileURLToPath(import.meta.url));
const ROOT = path.join(__dirname, "..");
const PUBLIC = path.join(ROOT, "public");
const ACTS_DIR = path.join(ROOT, "src", "content", "acts");

const BASE = "https://becut.fr";

async function fetchBuf(url) {
  const res = await fetch(url);
  if (!res.ok) throw new Error(`${res.status} ${url}`);
  return Buffer.from(await res.arrayBuffer());
}

async function downloadTo(url, dest) {
  await fs.mkdir(path.dirname(dest), { recursive: true });
  const buf = await fetchBuf(url);
  if (!isImageBuffer(buf) && !url.endsWith(".woff2")) {
    throw new Error(`not an image: ${url}`);
  }
  await fs.writeFile(dest, buf);
  return dest;
}

async function optimizeActImages(srcPath, id, year) {
  const outDir = path.join(PUBLIC, "images", "bal-imprononcable", String(year), "acts");
  await fs.mkdir(outDir, { recursive: true });
  const cardPath = path.join(outDir, `${slugify(id)}-card.webp`);
  const fullPath = path.join(outDir, `${slugify(id)}.webp`);
  await sharp(srcPath)
    .resize(600, 600, { fit: "cover" })
    .webp({ quality: 82 })
    .toFile(cardPath);
  await sharp(srcPath)
    .resize(1200, 1200, { fit: "inside", withoutEnlargement: true })
    .webp({ quality: 85 })
    .toFile(fullPath);
  return {
    imageCard: `/images/bal-imprononcable/${year}/acts/${slugify(id)}-card.webp`,
    imageFull: `/images/bal-imprononcable/${year}/acts/${slugify(id)}.webp`,
  };
}

function slugify(id) {
  return id.replace(/[^a-zA-Z0-9_-]/g, "_").toLowerCase();
}

function isImageBuffer(buf) {
  if (buf.length < 4) return false;
  if (buf[0] === 0xff && buf[1] === 0xd8) return true;
  if (buf[0] === 0x89 && buf[1] === 0x50) return true;
  if (buf.slice(0, 4).toString() === "RIFF") return true;
  if (buf.slice(0, 2).toString() === "<!") return false;
  return false;
}

async function resolveActImageUrl(id, imagebf_image) {
  if (imagebf_image?.startsWith("http")) return imagebf_image;
  const html = await fetch(`${BASE}/?${encodeURIComponent(id)}`).then((r) => r.text());
  const re = /src="https:\/\/becut\.fr\/cache\/([^"]+\.(?:jpg|jpeg|png|webp|JPG))"/gi;
  let best = null;
  let m;
  while ((m = re.exec(html)) !== null) {
    const name = m[1];
    if (name.includes("PageTitre_Logo")) continue;
    if (name.startsWith(id) || name.toLowerCase().includes(id.toLowerCase())) {
      if (name.includes("cropped_1200")) return `${BASE}/cache/${name}`;
      if (name.includes("vignette_800")) best = `${BASE}/cache/${name}`;
      else if (!best) best = `${BASE}/cache/${name}`;
    }
  }
  if (best) return best;
  if (imagebf_image) return `${BASE}/cache/${imagebf_image}`;
  return null;
}

async function resolveRdvImageUrl(n) {
  const slug = `RdvBécut${n}`;
  const html = await fetch(`${BASE}/?${encodeURIComponent(slug)}`).then((r) => r.text());
  const re = new RegExp(
    `src="(https://becut.fr/files/RdvB[^"]+_RDV[^"]+|https://becut.fr/files/Rdv[^"]+Affiche[^"]+)"`,
    "i",
  );
  const m = html.match(re);
  return m ? m[1] : null;
}

function decodeHtml(s) {
  return s
    .replace(/&amp;/g, "&")
    .replace(/&lt;/g, "<")
    .replace(/&gt;/g, ">")
    .replace(/&quot;/g, '"');
}

const ACT_IDS = [
  "AtelierDExpressionCorporelle",
  "StageExpressCongoRondDeLaPetiteLande",
  "AurelienClaranbaux",
  "BplP",
  "CamAmpLeo",
  "CauBell",
  "ClosC",
  "CoquelicotDeFogo",
  "GrandJeuComposeTonCongo",
  "LAirInconnu",
  "LeMangeBal",
  "MatagoT",
  "MbraiA",
  "NoraKyma",
  "PlumE",
  "PoolidoR",
  "SongE",
  "StageCongoDeLuxey",
  "TerresBrunes",
  "ThouxazuN",
  "TrencadiT",
  "ZimboumbaL",
];

async function migrateGroups() {
  const groups = [];
  for (const id of ACT_IDS) {
    const res = await fetch(`${BASE}/?${id}/raw`);
    if (!res.ok) throw new Error(`fetch ${id}`);
    const text = await res.text();
    if (!text.startsWith("{")) {
      console.warn("not json", id);
      continue;
    }
    groups.push({ ...JSON.parse(text), id_fiche: id });
  }

  for (const g of groups) {
    const year = Number(String(g.date).slice(0, 4));
    if (![2026, 2027].includes(year)) continue;
    const id = g.id_fiche;
    const imgUrl = await resolveActImageUrl(id, g.imagebf_image);
    if (!imgUrl) {
      console.warn("skip no image", id);
      continue;
    }
    const tmp = path.join(ROOT, "scripts", "sources", "acts", `${id}${path.extname(new URL(imgUrl).pathname) || ".jpg"}`);
    try {
      await downloadTo(imgUrl, tmp);
    } catch (e) {
      const alt = `${BASE}/files/${g.imagebf_image}`;
      await downloadTo(alt, tmp);
    }
    const images = await optimizeActImages(tmp, id, year);
    const act = {
      year,
      id,
      title: decodeHtml(g.bf_titre),
      date: g.date,
      time: g.heure,
      ...images,
      description: (g.description || "").trim(),
      website: g.website && g.website !== "null" ? g.website : undefined,
      youtube: g.video_youtube || undefined,
    };
    const outFile = path.join(ACTS_DIR, `${year}-${id}.yaml`);
    await fs.mkdir(ACTS_DIR, { recursive: true });
    await fs.writeFile(outFile, yamlDump(act, { lineWidth: 120 }));
    console.log("act", outFile);
  }
}

const STATIC_ASSETS = [
  {
    url: `${BASE}/cache/PageTitre_Logo_2_vignette_140_97_20250623113049_20250623113105.png`,
    dest: "images/logo.png",
  },
  {
    url: `${BASE}/files/Accueil_IMG_7992_20251027123253_20251027123429.jpg`,
    dest: "images/home/hero.jpg",
  },
  {
    url: `${BASE}/cache/Asso_quipe_bcut_rencentr_vignette_400_400_20250712151518_20250712152042.jpg`,
    dest: "images/asso/equipe.jpg",
  },
  {
    url: `${BASE}/cache/Asso_Logo_vignette_300_300_20250713101043_20250713101147.png`,
    dest: "images/asso/logo-association.png",
  },
  {
    url: `${BASE}/cache/BalImprononcable_Affiche_numrique_1_vignette_780_544_20260506101912_20260506102529.jpg`,
    dest: "images/bal-imprononcable/2026/poster.jpg",
  },
  {
    url: `${BASE}/files/bal-imprononcable-2027_Affiche_numrique_20261217152428_20261217154143.jpg`,
    dest: "images/bal-imprononcable/2027/poster.jpg",
  },
  {
    url: `${BASE}/files/bal-imprononcable-2027_Cornes_web_20261217160433_20261217160721.webp`,
    dest: "images/bal-imprononcable/2027/horns.webp",
  },
  {
    url: `${BASE}/files/bal-imprononcable-2027_screenshot20261217_161617bravebrowser_20261217161455_20261217161643.png`,
    dest: "images/bal-imprononcable/2027/partners.png",
  },
  {
    url: `${BASE}/cache/BalImprononcable_Capture_dcran_du_20260506_103349_vignette_780_544_20260506103103_20260506103415.png`,
    dest: "images/bal-imprononcable/2026/partners.png",
  },
  {
    url: "https://testsebastian.gogocarto.fr/uploads/testsebastian/files/lumios-marker.woff2",
    dest: "fonts/lumios-marker.woff2",
  },
];

const RDV = [
  [1, "Affiche_RDV_Bcut_1.jpg"],
  [2, "Affiche_RDV_Bcut_2.jpg"],
  [3, "Affiche_RDV_Bcut_3.jpg"],
  [4, "Affiche_RDV_4.jpg"],
  [5, "Affiche_RDV_Bcut_5.jpg"],
  [6, "Affiche_RDV_Bcut_6.jpg"],
  [7, "Affiche_RDV_Bcut_7.jpg"],
  [8, "RDV_Bcut_8.jpg"],
];

async function migrateStatic() {
  for (const { url, dest } of STATIC_ASSETS) {
    const full = path.join(PUBLIC, dest);
    try {
      await downloadTo(url, full);
      console.log("static", dest);
    } catch (e) {
      console.warn("failed", url, e.message);
    }
  }

  for (const [n] of RDV) {
    const src = path.join(PUBLIC, "images", "rdv-becut", `${n}-source.jpg`);
    const out = path.join(PUBLIC, "images", "rdv-becut", `${n}.webp`);
    try {
      const rdvUrl = await resolveRdvImageUrl(n);
      if (!rdvUrl) throw new Error("no url");
      await downloadTo(rdvUrl, src);
      await sharp(src).resize(1600, 2400, { fit: "inside", withoutEnlargement: true }).webp({ quality: 85 }).toFile(out);
      console.log("rdv", n);
    } catch (e) {
      console.warn("rdv fail", n, e.message);
    }
  }

  const heroWebp = path.join(PUBLIC, "images/home/hero.webp");
  const heroJpg = path.join(PUBLIC, "images/home/hero.jpg");
  try {
    await sharp(heroJpg).resize({ width: 2000, withoutEnlargement: true }).webp({ quality: 82 }).toFile(heroWebp);
  } catch {
    /* optional */
  }
}

async function main() {
  await migrateStatic();
  await migrateGroups();
}

main().catch((e) => {
  console.error(e);
  process.exit(1);
});