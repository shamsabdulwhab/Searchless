import { mkdir, readFile, writeFile } from "node:fs/promises";
import path from "node:path";
import { fileURLToPath } from "node:url";
import themeBooks from "../src/collection/kb-theme-books.json" with { type: "json" };
import { planting } from "../src/collection/planting.ts";
import { bookImageFor } from "../src/collection/bookImages.ts";
import { buildThemeClusters } from "../src/scrolling/themeContent.ts";

const root = path.resolve(path.dirname(fileURLToPath(import.meta.url)), "..");
const imageDir = path.join(root, "public/images/illustrations");
const registryPath = path.join(root, "src/collection/bookImages.json");
const userAgent = "SearchlessLibrary/0.1 (illustrative images for a library prototype; contact local)";

const FALLBACK = {
  nederland: "dutch canal gable",
  letteren: "literature reading",
  algemeen: "archive parchment document",
  programmeren: "computer programming code",
  informatica: "computer science classroom",
  moestuinen: "vegetable garden",
  stadstuinen: "urban balcony garden",
  onderhoud: "garden flowers pruning",
  traditions: "folk tradition festival",
  society: "crowd festival gathering",
  heritage: "museum cultural heritage",
  visual: "painting in an art studio",
  graphic: "typography poster",
  architecture: "architecture building facade",
  instruments: "musical instruments",
  history: "classical music concert",
  theory: "sheet music notation",
  fiction: "person reading a novel",
  poetry: "handwritten poetry",
  world: "world literature novels",
  physics: "physics experiment apparatus",
  astronomy: "night sky telescope",
  languages: "language classroom books",
};

const HINTS = [
  [/olifant/i, "african elephant"],
  [/aap\b/i, "proboscis monkey"],
  [/roodborst/i, "european robin"],
  [/bigget|varken/i, "piglets"],
  [/haan\b|kukeleku/i, "rooster"],
  [/\bmuis\b/i, "house mouse"],
  [/tweeling|prentenboek/i, "children storybook"],
  [/jaren zestig|generatieconflict/i, "1960s protest"],
  [/mijnstreek|steenkool|mijnbouw/i, "coal mine"],
  [/van het huis/i, "house interior"],
  [/amsterdam/i, "amsterdam canal"],
  [/moestuin|groente/i, "vegetable garden harvest"],
  [/balkon|dakterras|stadstuin/i, "balcony plants"],
  [/tuin/i, "flower garden", ["planting"]],
  [/pascal|raspberry|algorit/i, "computer programming code"],
  [/woordenboek|dictionary/i, "open dictionary"],
  [/grammatica/i, "grammar textbook"],
  [/gedicht|poëzie|poezie/i, "poetry manuscript", ["literature"]],
  [/roman\b|novelle/i, "reading a novel", ["literature"]],
  [/wereldliteratuur/i, "world literature"],
  [/sterrenkunde|astronomie/i, "astronomy telescope"],
  [/natuurkunde|fysica/i, "physics experiment"],
  [/wiskunde/i, "mathematics blackboard"],
  [/folklore|volksverhaal|volksgebruik/i, "folk costume festival"],
];

const ALTERNATES = {
  programmeren: ["programming source code", "vintage computer keyboard", "computer motherboard"],
  informatica: ["computer classroom", "programming source code", "vintage computer keyboard"],
  languages: ["dictionary pages", "grammar textbook", "language classroom"],
  grammatica: ["grammar lesson", "language textbook"],
  nederlands: ["dutch dictionary", "dictionary pages"],
  andere: ["bilingual dictionary", "dictionary pages"],
  world: ["classic novels", "literature bookshelf", "bookshop shelves"],
  fiction: ["reading a book", "open novel"],
  poetry: ["handwritten poem", "poetry book"],
  physics: ["laboratory experiment", "scientific apparatus"],
  astronomy: ["telescope night", "starry observatory"],
  graphic: ["letterpress type", "printed poster"],
  visual: ["oil painting", "artist studio"],
  architecture: ["building facade", "brick facade"],
  instruments: ["violin orchestra", "piano instrument"],
  theory: ["music notation", "piano keyboard"],
  traditions: ["folk dance", "traditional costume"],
  society: ["street festival", "city crowd"],
  heritage: ["museum exhibition", "heritage building"],
  nederland: ["amsterdam canal", "dutch windmill"],
  letteren: ["literature books", "reading room"],
  algemeen: ["historic document", "history museum"],
  moestuinen: ["vegetable patch", "garden vegetables"],
  stadstuinen: ["potted plants", "urban garden"],
  onderhoud: ["pruning flowers", "rose garden"],
};

function fromCluster(name) {
  return Object.entries(themeBooks.books[name] || {}).map(([id, book]) => ({
    id,
    title: book.title,
    catalogue: book.catalogue,
    contentType: "book",
  }));
}

function plain(value) {
  return String(value || "").replace(/<[^>]+>/g, " ").replace(/&amp;/g, "&").replace(/&quot;/g, "\"").replace(/\s+/g, " ").trim();
}

function licenseOk(name) {
  const text = plain(name).toLowerCase();
  if (!text || /non-?commercial|\bnc\b|no derivatives|\bnd\b|fair use|all rights reserved|copyrighted/.test(text)) return false;
  return /public domain|\bcc0\b|\bcc by\b|\bcc-by\b/.test(text);
}

function queryFor(item) {
  const text = `${item.title} ${(item.catalogue?.subjects || []).join(" ")}`;
  const hint = HINTS.find(([pattern, , clusters]) => (!clusters || clusters.includes(item.cluster)) && pattern.test(text));
  if (hint) return hint[1];
  if (item.cluster === "science" && item.groupId === "history") return "scientific instrument";
  if (item.cluster === "music" && item.groupId === "history") return "classical concert orchestra";
  return FALLBACK[item.groupId] || FALLBACK[item.cluster] || "library reading room";
}

function queriesFor(item) {
  const primary = queryFor(item);
  const extra = item.cluster === "science" && item.groupId === "history"
    ? ["historic telescope", "scientific apparatus"]
    : item.cluster === "music" && item.groupId === "history"
      ? ["orchestra concert", "concert musicians"]
      : ALTERNATES[item.groupId] || ALTERNATES[item.cluster] || [];
  return [...new Set([primary, ...extra])];
}

const { clusters } = buildThemeClusters({
  historyItems: fromCluster("history"),
  technologyItems: fromCluster("technology"),
  plantingItems: planting.filter((item) => item.catalogue),
});

const targets = [];
for (const cluster of clusters) {
  for (const group of cluster.groups) {
    for (const item of group.items) {
      if (!item.catalogue || item.catalogueUnavailable) continue;
      if (bookImageFor(item.id)?.type === "cover" || bookImageFor(item.id)?.type === "title-page") continue;
      if (bookImageFor(item.id)?.type === "illustration") continue;
      targets.push({ id: item.id, title: item.title, catalogue: item.catalogue, cluster: cluster.id, groupId: group.id });
    }
  }
}
for (const item of fromCluster("languages")) {
  if (bookImageFor(item.id)?.type === "cover" || bookImageFor(item.id)?.type === "title-page" || bookImageFor(item.id)?.type === "illustration") continue;
  const groupId = /grammatica/i.test(`${item.title} ${(item.catalogue?.subjects || []).join(" ")}`)
    ? "grammatica"
    : /duits|engels|frans/i.test(item.title)
      ? "andere"
      : "nederlands";
  targets.push({ ...item, cluster: "languages", groupId });
}

const registry = JSON.parse(await readFile(registryPath, "utf8"));
const usedFiles = new Set();
for (const records of Object.values(registry)) {
  if (!records || typeof records !== "object") continue;
  for (const record of Object.values(records)) {
    if (record?.source?.file) usedFiles.add(record.source.file);
  }
}

async function commonsSearch(query, offset) {
  const url = new URL("https://commons.wikimedia.org/w/api.php");
  url.searchParams.set("action", "query");
  url.searchParams.set("format", "json");
  url.searchParams.set("generator", "search");
  url.searchParams.set("gsrsearch", `${query} filetype:bitmap`);
  url.searchParams.set("gsrnamespace", "6");
  url.searchParams.set("gsrlimit", "20");
  url.searchParams.set("gsroffset", String(offset));
  url.searchParams.set("prop", "imageinfo");
  url.searchParams.set("iiprop", "url|size|mime|extmetadata");
  url.searchParams.set("iiurlwidth", "640");
  const response = await fetch(url, { headers: { "User-Agent": userAgent }, signal: AbortSignal.timeout(20000) });
  if (!response.ok) return [];
  const data = await response.json();
  return Object.values(data.query?.pages || {}).map((page) => {
    const info = page.imageinfo?.[0] || {};
    const meta = info.extmetadata || {};
    return {
      file: page.title,
      mime: info.mime || "",
      width: info.thumbwidth || info.width || 0,
      height: info.thumbheight || info.height || 0,
      thumb: info.thumburl || "",
      page: info.descriptionurl || "",
      license: plain(meta.LicenseShortName?.value),
      attribution: plain(meta.Artist?.value) || plain(meta.Credit?.value) || "Wikimedia Commons",
    };
  });
}

const GENERIC = new Set(["historic", "historical", "history", "books", "book", "library", "street", "city", "public", "photo", "photograph", "image", "page", "file", "manuscript", "illustrated", "illustration", "century", "collection", "from", "with", "view", "looking", "people", "citizens", "design", "print", "classic", "type"]);
const REJECT_FILE = /hearing aid|enemy activities|disloyalty|guru granth|dasam granth|cropped|coat of arms|qr.?code|logo\b|icon\b|flag of|screenshot|placeholder|diagram|map of|seal of|zwam|fungus|mushroom|headshot|portrait of|photograph of|director of|back side of|front side of|press communications|lego house|walther|yacht|autobahn|roadster|pistol|headquarters|modeling lesson|grammar school|historic document center/i;

function tokens(value) {
  return String(value || "").toLowerCase().split(/[^a-z]+/).filter((word) => word.length > 3);
}

function keywordHits(file, query) {
  const name = tokens(file);
  const words = tokens(query).filter((word) => !GENERIC.has(word));
  return words.filter((word) => name.some((token) => token === word || token === `${word}s` || token === `${word}es`)).length;
}

function fileStem(file) {
  return tokens(file).slice(0, 4).join(" ");
}

function usable(image, query) {
  if (!image.thumb || !image.page) return false;
  if (!/^image\/(jpeg|png|webp)$/.test(image.mime) && !/\.(jpe?g|png|webp)$/i.test(image.thumb)) return false;
  if (/\.tif($|\?)/i.test(image.thumb)) return false;
  if (image.width < 320 || image.height < 200) return false;
  if (REJECT_FILE.test(image.file)) return false;
  if (!keywordHits(image.file, query)) return false;
  return licenseOk(image.license);
}

const pools = new Map();
const usedStems = new Set();
for (const records of Object.values(registry)) {
  if (!records || typeof records !== "object") continue;
  for (const record of Object.values(records)) {
    if (record?.source?.file) usedStems.add(fileStem(record.source.file));
  }
}
async function takeImage(query) {
  if (!pools.has(query)) pools.set(query, { offset: 0, items: [], cursor: 0, done: false });
  const pool = pools.get(query);
  while (pool.cursor >= pool.items.length && !pool.done && pool.offset < 80) {
    const batch = await commonsSearch(query, pool.offset);
    pool.offset += 20;
    if (!batch.length) pool.done = true;
    batch.sort((a, b) => keywordHits(b.file, query) - keywordHits(a.file, query));
    pool.items.push(...batch);
    await new Promise((resolve) => setTimeout(resolve, 400));
  }
  while (pool.cursor < pool.items.length) {
    const image = pool.items[pool.cursor];
    pool.cursor += 1;
    const stem = fileStem(image.file);
    if (usedFiles.has(image.file) || usedStems.has(stem) || !usable(image, query)) continue;
    usedFiles.add(image.file);
    usedStems.add(stem);
    return image;
  }
  return null;
}

await mkdir(imageDir, { recursive: true });
let saved = 0;
for (const item of targets) {
  const queries = queriesFor(item);
  let stored = false;
  for (let attempt = 0; attempt < 8 && !stored; attempt += 1) {
    const chosen = queries[Math.min(attempt, queries.length - 1)];
    let image = null;
    try {
      image = await takeImage(chosen);
    } catch (error) {
      console.log(`${item.id}: search failed ${error.message}`);
      continue;
    }
    if (!image) continue;
    try {
      let response = null;
      for (let retry = 0; retry < 4; retry += 1) {
        response = await fetch(image.thumb, { headers: { "User-Agent": userAgent }, signal: AbortSignal.timeout(20000) });
        if (response.status !== 429) break;
        await new Promise((resolve) => setTimeout(resolve, 4000 * (retry + 1)));
      }
      if (!response.ok) throw new Error(String(response.status));
      const bytes = Buffer.from(await response.arrayBuffer());
      if (bytes.length < 4000 || bytes.length > 700000) throw new Error(`size ${bytes.length}`);
      const extension = /png/i.test(response.headers.get("content-type") || image.mime) ? "png" : "jpg";
      const file = `${item.id}.${extension}`;
      await writeFile(path.join(imageDir, file), bytes);
      if (!registry[item.cluster]) registry[item.cluster] = {};
      registry[item.cluster][item.id] = {
        type: "illustration",
        src: `/images/illustrations/${file}`,
        source: {
          provider: "wikimedia-commons",
          label: "Wikimedia Commons",
          url: image.page,
          license: image.license,
          attribution: image.attribution,
          file: image.file,
          query: chosen,
        },
      };
      saved += 1;
      stored = true;
      if (saved % 8 === 0) await writeFile(registryPath, `${JSON.stringify(registry, null, 2)}\n`);
      console.log(`${item.id}: ${image.file}`);
      await new Promise((resolve) => setTimeout(resolve, 350));
    } catch (error) {
      console.log(`${item.id}: skip ${image.file} (${error.message})`);
    }
  }
  if (!stored) console.log(`${item.id}: no illustration`);
}
await writeFile(registryPath, `${JSON.stringify(registry, null, 2)}\n`);
console.log(`Saved ${saved} illustrations for ${targets.length} books without a cover or title page.`);
