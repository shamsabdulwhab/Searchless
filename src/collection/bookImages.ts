import images from "./bookImages.json" with { type: "json" };
import { chooseBookImage } from "./coverSources.ts";
import type { BookImage, LibraryPicture } from "../types.ts";

const byId = new Map<string, NonNullable<ReturnType<typeof chooseBookImage>>>();
for (const records of Object.values(images)) {
  if (!records || typeof records !== "object") continue;
  for (const [id, record] of Object.entries(records)) {
    const bookImage = chooseBookImage(record?.src ? [record] : []);
    if (bookImage) byId.set(id, bookImage);
  }
}

export function bookImageFor(id: string) {
  return byId.get(id) || null;
}

function readBookImage(stored: object): BookImage | null {
  if (!("src" in stored) || typeof stored.src !== "string" || !stored.src) return null;
  const image: BookImage = { src: stored.src };
  if ("type" in stored && typeof stored.type === "string") image.type = stored.type;
  if ("hash" in stored && typeof stored.hash === "string") image.hash = stored.hash;
  if ("source" in stored && stored.source && typeof stored.source === "object") {
    const source = stored.source;
    const provider = "provider" in source && typeof source.provider === "string" ? source.provider : "";
    const label = "label" in source && typeof source.label === "string" ? source.label : "";
    image.source = { provider, label };
    if ("url" in source && typeof source.url === "string") image.source.url = source.url;
    if ("license" in source && typeof source.license === "string") image.source.license = source.license;
    if ("attribution" in source && typeof source.attribution === "string") image.source.attribution = source.attribution;
    if ("file" in source && typeof source.file === "string") image.source.file = source.file;
    if ("isbn" in source && typeof source.isbn === "string") image.source.isbn = source.isbn;
    if ("query" in source && typeof source.query === "string") image.source.query = source.query;
  }
  return chooseBookImage([image]);
}

export function applyBookImages(items: LibraryPicture[], cluster: string) {
  const chosen = new Map<string, BookImage>();
  for (const [name, table] of Object.entries(images)) {
    if (name !== cluster || !table || typeof table !== "object") continue;
    for (const [id, stored] of Object.entries(table)) {
      if (!stored || typeof stored !== "object") continue;
      const bookImage = readBookImage(stored);
      if (bookImage) chosen.set(id, bookImage);
    }
  }
  return items.map((item) => {
    const bookImage = chosen.get(item.id);
    if (!bookImage) return item;
    return { ...item, bookImage };
  });
}
