import { createHash } from "node:crypto";
import { mkdir, readFile, writeFile } from "node:fs/promises";
import path from "node:path";
import { fileURLToPath } from "node:url";
import requests from "../src/collection/bookImageRequests.json" with { type: "json" };
import { COVER_SOURCES, REJECTED_IMAGE_HASHES } from "../src/collection/coverSources.js";

const root = path.resolve(path.dirname(fileURLToPath(import.meta.url)), "..");
const imageDir = path.join(root, "public", "images", "languages", "books");
const registryPath = path.join(root, "src", "collection", "bookImages.json");

function hashOf(buffer) {
  return createHash("sha256").update(buffer).digest("hex");
}

async function readExisting(filePath) {
  try {
    return await readFile(filePath);
  } catch {
    return null;
  }
}

async function fetchCandidate(request) {
  const source = COVER_SOURCES[request.provider];
  if (!source) throw new Error(`Unknown image source: ${request.provider}`);
  if (source.requiresKey && source.keyEnv.some((name) => !process.env[name])) {
    return { skipped: `NBC+ needs ${source.keyEnv.join(" and ")}. The licensed photograph stays in place.` };
  }
  const url = request.url || source.url(request);
  const response = await fetch(url, {
    headers: { "User-Agent": "SearchlessLibrary book image check", Accept: "image/*" },
    redirect: "follow",
    signal: AbortSignal.timeout(20000),
  });
  const buffer = Buffer.from(await response.arrayBuffer());
  const hash = hashOf(buffer);
  const type = response.headers.get("content-type") || "";
  if (response.status !== 200 || !type.startsWith("image/") || REJECTED_IMAGE_HASHES.has(hash)) {
    return { rejected: true, status: response.status, hash, url };
  }
  if (request.acceptedHash && hash !== request.acceptedHash) {
    return { rejected: true, status: response.status, hash, url };
  }
  return { buffer, hash, url };
}

const registry = {};
await mkdir(imageDir, { recursive: true });

for (const [cluster, items] of Object.entries(requests)) {
  registry[cluster] = {};
  for (const request of items) {
    const filePath = path.join(imageDir, request.file);
    const source = COVER_SOURCES[request.provider];
    let saved = await readExisting(filePath);
    let kept = saved && hashOf(saved) === request.acceptedHash;
    try {
      const candidate = await fetchCandidate(request);
      if (candidate.skipped) {
        console.log(`${request.id}: ${candidate.skipped}`);
      } else if (candidate.rejected) {
        console.log(`${request.id}: rejected ${candidate.hash.slice(0, 12)} from ${request.provider}`);
      } else if (candidate.buffer) {
        await writeFile(filePath, candidate.buffer);
        saved = candidate.buffer;
        kept = true;
        console.log(`${request.id}: saved ${request.file}`);
      }
    } catch (error) {
      console.log(`${request.id}: ${error.cause?.code || error.message}`);
    }
    if (!kept) {
      console.log(`${request.id}: kept the licensed photograph`);
      continue;
    }
    registry[cluster][request.id] = {
      type: request.type,
      src: `/images/languages/books/${request.file}`,
      source: {
        provider: source.id,
        label: source.label,
        isbn: request.isbn,
        url: request.url || source.url(request),
      },
    };
    await new Promise((resolve) => setTimeout(resolve, 300));
  }
}

await writeFile(registryPath, `${JSON.stringify(registry, null, 2)}\n`);
console.log(`wrote ${registryPath}`);
