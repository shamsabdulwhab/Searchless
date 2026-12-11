import { createHash } from "node:crypto";
import { mkdir, readFile, writeFile } from "node:fs/promises";
import path from "node:path";
import { fileURLToPath } from "node:url";
import { REJECTED_IMAGE_HASHES, isbn13 } from "../src/collection/coverSources.ts";
import { buildThemeClusters } from "../src/scrolling/themeContent.ts";
import { planting } from "../src/collection/planting.ts";
import themeBooks from "../src/collection/kb-theme-books.json" with { type: "json" };

const root = path.resolve(path.dirname(fileURLToPath(import.meta.url)), "..");
const imageDir = path.join(root, "public/images/constellation");
const registryPath = path.join(root, "src/collection/bookImages.json");
const pauseMs = 2000;

function fromCluster(name) {
  return Object.entries(themeBooks.books[name] || {}).map(([id, book]) => ({
    id,
    title: book.title,
    isbn: book.isbn,
    catalogue: book.catalogue,
    contentType: "book",
  }));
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
      const isbn = item.isbn || item.catalogue?.isbn;
      if (!isbn || item.catalogueUnavailable) continue;
      targets.push({ id: item.id, isbn, title: item.title, cluster: cluster.id });
    }
  }
}
for (const item of fromCluster("languages")) {
  const isbn = item.isbn || item.catalogue?.isbn;
  if (isbn) targets.push({ id: item.id, isbn, title: item.title, cluster: "languages" });
}

const registry = JSON.parse(await readFile(registryPath, "utf8"));
const seenIds = new Set();
for (const records of Object.values(registry)) {
  if (records && typeof records === "object") Object.keys(records).forEach((id) => seenIds.add(id));
}
const pending = targets.filter((item) => !seenIds.has(item.id));
const unique = [];
const queued = new Set();
for (const item of pending) {
  if (queued.has(item.id)) continue;
  queued.add(item.id);
  unique.push(item);
}

async function fetchImage(url) {
  const response = await fetch(url, {
    headers: { "User-Agent": "SearchlessLibrary/0.1 (book image check)" },
    signal: AbortSignal.timeout(20000),
  });
  if (!response.ok) return null;
  const type = response.headers.get("content-type") || "";
  if (!type.includes("image")) return null;
  const bytes = Buffer.from(await response.arrayBuffer());
  if (bytes.length < 1500) return null;
  const hash = createHash("sha256").update(bytes).digest("hex");
  if (REJECTED_IMAGE_HASHES.has(hash)) return null;
  return { bytes, hash, type };
}

function classify(hit) {
  if (hit.provider === "open-library" && hit.bytes.length >= 8000) return "cover";
  if (hit.provider === "open-library" && hit.bytes.length >= 1500) return "title-page";
  if (hit.provider === "google-books" && hit.bytes.length >= 8000) return "cover";
  if (hit.provider === "google-books" && hit.bytes.length >= 1800 && hit.bytes.length <= 7000) return "title-page";
  return "";
}

const downloaded = [];
for (const item of unique) {
  const normalized = isbn13(item.isbn);
  const attempts = [
    { provider: "open-library", label: "Open Library", isbn: item.isbn, url: `https://covers.openlibrary.org/b/isbn/${encodeURIComponent(item.isbn)}-L.jpg?default=false` },
  ];
  if (normalized && normalized !== item.isbn) {
    attempts.push({ provider: "open-library", label: "Open Library", isbn: normalized, url: `https://covers.openlibrary.org/b/isbn/${normalized}-L.jpg?default=false` });
  }
  attempts.push({ provider: "google-books", label: "Google Books", isbn: normalized || item.isbn, url: `https://books.google.com/books/content?vid=ISBN${normalized || item.isbn}&printsec=frontcover&img=1&zoom=1` });
  let kept = null;
  for (const attempt of attempts) {
    await new Promise((resolve) => setTimeout(resolve, pauseMs));
    try {
      const hit = await fetchImage(attempt.url);
      if (!hit) continue;
      const imageType = classify({ ...hit, provider: attempt.provider });
      if (!imageType) continue;
      kept = { ...item, ...attempt, ...hit, imageType };
      break;
    } catch {
      kept = null;
    }
    await new Promise((resolve) => setTimeout(resolve, pauseMs));
  }
  if (kept) downloaded.push(kept);
  console.log(`${item.id}: ${kept ? kept.imageType : "no image"}`);
  await new Promise((resolve) => setTimeout(resolve, pauseMs));
}

const hashCount = new Map();
for (const hit of downloaded) hashCount.set(hit.hash, (hashCount.get(hit.hash) || 0) + 1);
await mkdir(imageDir, { recursive: true });
let saved = 0;
for (const hit of downloaded) {
  if (hashCount.get(hit.hash) > 1) {
    console.log(`${hit.id}: rejected repeated image`);
    continue;
  }
  const file = `${hit.id}-${hit.imageType === "cover" ? "cover" : "title"}.jpg`;
  await writeFile(path.join(imageDir, file), hit.bytes);
  if (!registry[hit.cluster]) registry[hit.cluster] = {};
  registry[hit.cluster][hit.id] = {
    type: hit.imageType,
    src: `/images/constellation/${file}`,
    hash: hit.hash,
    source: { provider: hit.provider, label: hit.label, isbn: hit.isbn, url: hit.url },
  };
  saved += 1;
  if (saved % 8 === 0) await writeFile(registryPath, `${JSON.stringify(registry, null, 2)}\n`);
}
await writeFile(registryPath, `${JSON.stringify(registry, null, 2)}\n`);
console.log(`Saved ${saved} of ${unique.length} books without a stored image.`);
