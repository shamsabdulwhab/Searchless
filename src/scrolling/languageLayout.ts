import type { LibraryPicture, PlacedPicture } from "../types.ts";

type LanguageGroupId = "grammatica" | "nederlands" | "andere" | "pictures";

const CARD = { w: 158, h: 116 };
const GAP = 24;
const LABEL_H = 28;
const LABEL_GAP = 18;
const ARC_GAP = 56;
const RADII = [
  "22px 48px 18px 40px",
  "46px 16px 38px 14px",
  "18px 36px 28px 14px",
  "40px 18px 46px 16px",
  "14px 40px 16px 28px",
  "28px 14px 32px 12px",
  "36px 12px 24px 18px",
];
const TILTS = ["-1.4deg", "1.2deg", "-0.8deg", "1.5deg", "-1.1deg", "0.6deg", "1.3deg", "-0.5deg"];

const GRAMMAR = /grammatica/i;
const OTHER_LANGUAGE = /duits|engels|frans/i;
const DUTCH = /nederland|neerlandistiek/i;

function groupOf(item: LibraryPicture): { id: LanguageGroupId; label: string } {
  if (!item.catalogue) return { id: "pictures", label: "" };
  const title = item.catalogue.title || "";
  const subjects = (item.catalogue.subjects || []).join("\n");
  const text = `${title}\n${subjects}`;
  if (GRAMMAR.test(subjects) || GRAMMAR.test(title)) return { id: "grammatica", label: "Grammatica" };
  if (OTHER_LANGUAGE.test(text)) return { id: "andere", label: "Andere woordenboeken" };
  if (DUTCH.test(text)) return { id: "nederlands", label: "Nederlandse woordenboeken" };
  return { id: "andere", label: "Andere woordenboeken" };
}

function byTitle(a: LibraryPicture, b: LibraryPicture) {
  return String(a.title).localeCompare(String(b.title), "nl");
}

function blockWidth(columns: number) {
  return columns * CARD.w + (columns - 1) * GAP;
}

function placeRow(items: LibraryPicture[], x: number, y: number, tiltStart: number): PlacedPicture[] {
  return items.map((item, index) => {
    const n = tiltStart + index;
    return {
      ...item,
      x: x + index * (CARD.w + GAP),
      y,
      w: CARD.w,
      h: CARD.h,
      role: item.contentType === "event" ? "poster" : "cover",
      theme: "languages",
      tilt: TILTS[n % TILTS.length],
      radius: RADII[n % RADII.length],
    };
  });
}

function placeBlock(items: LibraryPicture[], x: number, y: number, columns: number) {
  const width = blockWidth(columns);
  const placed: PlacedPicture[] = [];
  const rowCount = Math.ceil(items.length / columns) || 0;
  for (let row = 0; row < rowCount; row += 1) {
    const rowItems = items.slice(row * columns, row * columns + columns);
    const rowX = x + Math.round((width - blockWidth(rowItems.length)) / 2);
    const rowY = y + LABEL_H + LABEL_GAP + row * (CARD.h + GAP);
    placed.push(...placeRow(rowItems, rowX, rowY, row * columns));
  }
  const height = rowCount ? LABEL_H + LABEL_GAP + rowCount * (CARD.h + GAP) - GAP : 0;
  return { placed, width, height };
}

export function layoutLanguageConstellation(items: LibraryPicture[], theme: { id: string; name: string; description: string }) {
  const buckets: Record<LanguageGroupId, LibraryPicture[]> = { grammatica: [], nederlands: [], andere: [], pictures: [] };
  items.forEach((item) => {
    buckets[groupOf(item).id].push(item);
  });
  Object.values(buckets).forEach((list) => list.sort(byTitle));

  const grammar = placeBlock(buckets.grammatica, 0, 0, 4);
  const otherX = grammar.width + ARC_GAP;
  const other = placeBlock(buckets.andere, otherX, 0, 4);
  const width = Math.max(otherX + other.width, blockWidth(3), 460);
  const upperHeight = Math.max(grammar.height, other.height);

  const caption = {
    x: Math.round((width - 460) / 2),
    y: upperHeight + 40,
    w: 460,
    h: 150,
  };

  const dutchWidth = blockWidth(3);
  const dutchX = Math.round((width - dutchWidth) / 2);
  const dutchY = caption.y + caption.h + 40;
  const dutch = placeBlock(buckets.nederlands, dutchX, dutchY, 3);

  const placed = [...grammar.placed, ...other.placed, ...dutch.placed];
  if (buckets.pictures.length) {
    const pictureWidth = blockWidth(buckets.pictures.length);
    const pictureX = Math.round((width - pictureWidth) / 2);
    const pictureY = dutchY + dutch.height + 48;
    placed.push(...placeRow(buckets.pictures, pictureX, pictureY, 0));
  }

  const subcaptions = [
    buckets.grammatica.length ? { id: "grammatica", label: "Grammatica", x: 0, y: 0, w: grammar.width, h: LABEL_H } : null,
    buckets.andere.length ? { id: "andere", label: "Andere woordenboeken", x: otherX, y: 0, w: other.width, h: LABEL_H } : null,
    buckets.nederlands.length ? { id: "nederlands", label: "Nederlandse woordenboeken", x: dutchX, y: dutchY, w: dutch.width, h: LABEL_H } : null,
  ].filter((caption): caption is { id: string; label: string; x: number; y: number; w: number; h: number } => caption != null);

  return { items: placed, caption, subcaptions, theme };
}
