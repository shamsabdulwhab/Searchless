export const BOOK_IMAGE_LABEL = {
  cover: "Cover",
  "title-page": "Title page",
  illustration: "Illustration",
};

export const REJECTED_IMAGE_HASHES = new Set([
  "e3f8c414b288cbdf4e6d1e00eb6d3826157d10a5b5628b9318f726ea490eca12",
  "a9af512c1e52ed9cafd06b8f212bf13940976703ee3a38573df558e28ce31a21",
]);

export function isbn13(isbn: string | number | undefined) {
  const raw = String(isbn || "").replace(/-/g, "").toUpperCase();
  if (raw.length === 13) return raw;
  if (raw.length !== 10) return raw;
  const core = `978${raw.slice(0, 9)}`;
  let sum = 0;
  for (let index = 0; index < 12; index += 1) sum += (index % 2 === 0 ? 1 : 3) * Number(core[index]);
  return `${core}${(10 - (sum % 10)) % 10}`;
}

export const COVER_SOURCES = {
  "open-library": {
    id: "open-library",
    label: "Open Library",
    requiresKey: false,
    url({ isbn }: { isbn: string }) {
      return `https://covers.openlibrary.org/b/isbn/${isbn}-L.jpg?default=false`;
    },
  },
  "google-books": {
    id: "google-books",
    label: "Google Books",
    requiresKey: false,
    url({ isbn, isbn13 }: { isbn?: string; isbn13?: string }) {
      return `https://books.google.com/books/content?vid=ISBN${isbn13 || isbn}&printsec=frontcover&img=1&zoom=1`;
    },
  },
  nbc: {
    id: "nbc",
    label: "NBC+",
    requiresKey: true,
    keyEnv: ["NBC_AID", "NBC_API_KEY"],
    authorizeUrl: "https://azb.zbkb.nl/authorize",
    urlsUrl: "https://leibniz.zbkb.nl/assets/urls",
    tokenUrl: "https://v112.nbc.bibliotheek.nl/token",
    url() {
      return "";
    },
  },
};

export function imageRank(type: string | undefined) {
  if (type === "cover") return 2;
  if (type === "title-page") return 1;
  return 0;
}

export function chooseBookImage<T extends { src?: string; type?: string; hash?: string }>(candidates: Array<T | null | undefined>) {
  return [...candidates]
    .filter((candidate): candidate is T & { src: string } => Boolean(candidate?.src && !(typeof candidate.hash === "string" && REJECTED_IMAGE_HASHES.has(candidate.hash))))
    .sort((a, b) => imageRank(b.type) - imageRank(a.type))[0] || null;
}
