import { useEffect, useLayoutEffect, useMemo, useRef, useState, type KeyboardEvent as ReactKeyboardEvent, type PointerEvent as ReactPointerEvent, type ReactNode } from "react";
import type { BookImage, Bounds, CatalogueRecord, LibraryPicture, Rect } from "../types";
import { CanvasZoomControls, useCanvasZoom } from "../scrolling/canvasZoom";
import { community } from "../collection/community";
import { gap } from "../collection/gap";
import { languages } from "../collection/languages";
import { pictures } from "../collection/pictures";
import { planting } from "../collection/planting";
import { applyBookImages, bookImageFor } from "../collection/bookImages";
import { BOOK_IMAGE_LABEL } from "../collection/coverSources";
import { applyThemeBooks } from "../collection/themeBooks";
import { fillVerticalGaps, offerings, openingFocus, place } from "../scrolling/offerings";
import { THEMES, layoutThemeCollage } from "../scrolling/themeCollage";
import { layoutLanguageConstellation } from "../scrolling/languageLayout";
import { arrangeThemeMap } from "../scrolling/themeMap";
import { buildThemeClusters } from "../scrolling/themeContent";
import { InfiniteCanvasPOC } from "../proof/InfiniteCanvasPOC";
import type { MediaItem } from "../proof/infinite-canvas/types";
import "./FreeScrolling.css";

const PICTURE_SIZE = { w: 300, h: 220 };
const KIND_LABEL = { book: "Book", workshop: "Workshop", event: "Event", exhibition: "Exhibition" };
const EDITION_NOTE = /transcriptie en\/of scans|^1e (uitg|dr)/i;
const CONTENT_KIND_LIST = ["book", "workshop", "event", "exhibition"] as const;

type SheetPicture = Partial<LibraryPicture> & { image?: string; type?: string; sample?: boolean };
type Placed = LibraryPicture & Rect;
type PeriodTile = { picture: LibraryPicture; w: number; h: number };
type PeriodSpot = { picture: LibraryPicture; x: number; bottom: number; w: number; h: number };
type FlightBox = { x: number; y: number; w: number; h: number; hidden?: boolean };
type FlightItem = { id: string; src?: string; delay: number; to: FlightBox; from: FlightBox };
type FlightLabel = { id: string; text: string; end: boolean; x: number; y: number; w: number; delay: number };
type Origin = { x: number; y: number; w: number; h: number; hidden: boolean };

function labelFor(kind: string | undefined) {
  if (kind === "book" || kind === "workshop" || kind === "event" || kind === "exhibition") return KIND_LABEL[kind];
  return undefined;
}

function imageMark(type: string | undefined) {
  if (type === "cover" || type === "title-page" || type === "illustration") return BOOK_IMAGE_LABEL[type];
  return undefined;
}

function httpUrl(value: unknown) {
  const text = String(value || "").trim();
  return /^https?:\/\//i.test(text) ? text : "";
}

function bookCreator(catalogue: CatalogueRecord) {
  const authors = (catalogue.authors || []).map((name: string) => String(name).trim()).filter(Boolean);
  if (authors.length) return authors.join(", ");
  const statement = String(catalogue.responsibility || "").trim();
  const split = statement.lastIndexOf(" / ");
  return split === -1 ? "" : statement.slice(split + 3).replace(/\s+/g, " ").trim();
}

function bookSubjects(catalogue: CatalogueRecord) {
  const seen = new Set<string>();
  const subjects: string[] = [];
  for (const subject of catalogue.subjects || []) {
    const text = String(subject).trim();
    const key = text.toLocaleLowerCase();
    if (!text || seen.has(key)) continue;
    seen.add(key);
    subjects.push(text);
  }
  return subjects;
}

function imageSourceText(bookImage: BookImage | null | undefined) {
  const source = bookImage?.source;
  if (!source) return "";
  const name = source.provider === "open-library" || source.label === "Open Library"
    ? "Open Library"
    : source.provider === "google-books" || source.label === "Google Books"
      ? "Google Books"
      : source.provider === "wikimedia-commons" || source.label === "Wikimedia Commons"
        ? "Wikimedia Commons"
        : source.label || "";
  if (!name) return "";
  if (bookImage.type === "illustration") return `${name} — Image source`;
  if (bookImage.type === "title-page") return `${name} — Title page source`;
  return name === "Open Library" ? "Open Library — Cover source" : `${name} — Cover source`;
}

function ExternalIcon() {
  return (
    <svg viewBox="0 0 16 16" aria-hidden="true" focusable="false">
      <path fill="currentColor" d="M3.2 4.2h4.1v1.2H4.4v6.2h6.2V8.7h1.2v3.9a.8.8 0 0 1-.8.8H3.2a.8.8 0 0 1-.8-.8V5a.8.8 0 0 1 .8-.8zm6.1 0h3.5v3.5h-1.2V6.1L7.4 10.3 6.5 9.4l4.2-4.2h-1.4V4.2z" />
    </svg>
  );
}

function SourceLink({ href, children }: { href: unknown; children: ReactNode }) {
  const url = httpUrl(href);
  if (!url || !children) return null;
  return (
    <a className="scroll-source-link" href={url} target="_blank" rel="noopener noreferrer">
      {children}
      <ExternalIcon />
    </a>
  );
}

function BookFacts({ picture }: { picture: SheetPicture }) {
  const catalogue = picture.catalogue;
  if (!catalogue) return null;
  const creator = bookCreator(catalogue);
  const publisher = String(catalogue.publisher || "").trim();
  const year = catalogue.year ? String(catalogue.year) : "";
  const byline = [creator, publisher, year].filter(Boolean).join(" · ");
  const isbn = String(catalogue.isbn || "").trim();
  const subjects = bookSubjects(catalogue);
  const description = catalogue.description && !EDITION_NOTE.test(catalogue.description) ? catalogue.description : "";
  const bookImage = picture.displayBookImage ? picture.bookImage : null;
  const imageLabel = imageSourceText(bookImage);
  const imageCredit = [bookImage?.source?.attribution, bookImage?.source?.license].filter(Boolean).join(". ");
  const showMetadata = Boolean(httpUrl(catalogue.id));
  const showImage = Boolean(httpUrl(bookImage?.source?.url) && imageLabel);
  const showSources = showMetadata || showImage || bookImage?.type === "illustration" || (!bookImage && (picture.coverUnavailable || picture.artist));

  return (
    <>
      {byline ? <p className="scroll-byline">{byline}</p> : null}
      {isbn ? <p className="scroll-isbn">ISBN {isbn}</p> : null}
      {subjects.length ? (
        <ul className="scroll-tags" aria-label="Subjects">
          {subjects.map((subject) => <li key={subject}>{subject}</li>)}
        </ul>
      ) : null}
      {description ? <p className="scroll-description">{description}</p> : null}
      {showSources ? (
        <div className="scroll-sources">
          {showMetadata ? <SourceLink href={catalogue.id}>Royal Library (KB) — View source</SourceLink> : null}
          {bookImage?.type === "illustration" ? <p>Illustrative image — original book cover unavailable.</p> : null}
          {bookImage?.type === "illustration" && imageCredit ? <p>{imageCredit}</p> : null}
          {showImage ? <SourceLink href={bookImage?.source?.url}>{imageLabel}</SourceLink> : null}
          {!bookImage && picture.coverUnavailable ? <p>Book cover unavailable.</p> : null}
          {!bookImage && picture.artist ? (
            <p>
              Photograph: {picture.imageTitle ? `${picture.imageTitle}. ` : ""}
              {picture.artist}. {picture.license}.
            </p>
          ) : null}
        </div>
      ) : null}
    </>
  );
}

function hashString(value: string) {
  let hash = 2166136261;
  const text = String(value);
  for (let index = 0; index < text.length; index += 1) {
    hash ^= text.charCodeAt(index);
    hash = Math.imul(hash, 16777619);
  }
  return hash >>> 0;
}

const CONTENT_KINDS = new Set<string>(["book", "workshop", "event", "exhibition"]);

function assignContentTypes<T extends LibraryPicture>(items: T[], cluster: string) {
  const open: number[] = [];
  items.forEach((item, index) => {
    if (!item.contentType || !CONTENT_KINDS.has(item.contentType)) open.push(index);
  });
  const assigned = items.map((item) => ({ ...item }));
  const count = open.length;
  if (!count) return assigned;
  let books = Math.round(count * 0.75);
  let workshops = Math.round(count * 0.1);
  let events = Math.round(count * 0.1);
  let exhibitions = count - books - workshops - events;
  if (exhibitions < 0) {
    books += exhibitions;
    exhibitions = 0;
  }
  if (count >= 8 && workshops < 1) {
    workshops = 1;
    books -= 1;
  }
  if (count >= 8 && events < 1) {
    events = 1;
    books -= 1;
  }
  if (count >= 8 && exhibitions < 1) {
    exhibitions = 1;
    books -= 1;
  }
  const seed = hashString(cluster);
  const order = [...open];
  order.sort((a, b) => (hashString(items[a].id) ^ seed) - (hashString(items[b].id) ^ seed));
  const types = [
    ...Array(books).fill("book"),
    ...Array(workshops).fill("workshop"),
    ...Array(events).fill("event"),
    ...Array(exhibitions).fill("exhibition"),
  ];
  order.forEach((index, rank) => {
    assigned[index].contentType = types[rank];
  });
  return assigned;
}

function contentEdge(items: Array<{ x: number; y: number; w?: number; h?: number }>, left: number, right: number, edge: "top" | "bottom") {
  const span = items.filter((card) => card.x + (card.w || 0) > left && card.x < right);
  const box = groupBounds(span.length ? span : items);
  return edge === "top" ? box.top : box.bottom;
}

function groupBounds(items: Array<{ x?: number; y?: number; w?: number; h?: number }>): Bounds {
  return items.reduce(
    (box, item) => ({
      left: Math.min(box.left, item.x ?? 0),
      top: Math.min(box.top, item.y ?? 0),
      right: Math.max(box.right, (item.x ?? 0) + (item.w || 0)),
      bottom: Math.max(box.bottom, (item.y ?? 0) + (item.h || 0)),
    }),
    { left: Infinity, top: Infinity, right: -Infinity, bottom: -Infinity }
  );
}

const historyHole = { x: -230, y: -110, w: 460, h: 220 };
const languagesHole = { x: -210, y: -80, w: 420, h: 160 };
const offerBounds = groupBounds(offerings);
const offerCenterY = (offerBounds.top + offerBounds.bottom) / 2;

const placedLanguages = place(
  languages
    .filter((item) => item.id !== "lang-10" && item.id !== "lang-13")
    .map((item) => ({ ...item, ...PICTURE_SIZE })),
  languagesHole
);
const languageBounds = groupBounds(placedLanguages);
const languageShift = {
  x: offerBounds.right + 420 - languageBounds.left,
  y: offerCenterY - (languageBounds.top + languageBounds.bottom) / 2,
};
const clusteredLanguages = placedLanguages.map((item) => ({
  ...item,
  x: item.x + languageShift.x,
  y: item.y + languageShift.y,
}));
const languagesText = {
  x: languagesHole.x + languageShift.x,
  y: languagesHole.y + languageShift.y,
  w: languagesHole.w,
  h: languagesHole.h,
};

const placedPictures = place(
  pictures.map((picture) => ({ ...picture, ...PICTURE_SIZE })),
  historyHole
);
const pictureBounds = groupBounds(placedPictures);
const clusterShift = {
  x: languageBounds.right + languageShift.x + 420 - pictureBounds.left,
  y: offerCenterY - (pictureBounds.top + pictureBounds.bottom) / 2,
};
const clusteredPictures = placedPictures.map((picture) => ({
  ...picture,
  x: picture.x + clusterShift.x,
  y: picture.y + clusterShift.y,
}));
const historyText = {
  x: historyHole.x + clusterShift.x,
  y: historyHole.y + clusterShift.y,
  w: historyHole.w,
  h: historyHole.h,
};
function pairInGap(items: Array<LibraryPicture | undefined>, left: number, right: number) {
  const w = PICTURE_SIZE.w;
  const h = PICTURE_SIZE.h;
  return items.flatMap((source, index) => {
    if (!source) return [];
    return [{
      ...source,
      w,
      h,
      x: (left + right) / 2 - w / 2,
      y: offerCenterY - h - 18 + index * (h + 36),
    }];
  });
}

const betweenImages = [
  ...pairInGap(
    [
      {
        id: "bridge-tech-1",
        src: "/images/collection/c002.jpg",
        title: "A drawing after Van Gogh",
        artist: "Willem van de Poll",
        license: "CC0",
      },
      {
        id: "bridge-tech-2",
        src: "/images/collection/c003.jpg",
        title: "Reproductions of Van Gogh drawings",
        artist: "Willem van de Poll",
        license: "CC0",
      },
    ],
    offerBounds.right,
    languageBounds.left + languageShift.x
  ),
  ...pairInGap(
    ["lang-10", "lang-13"].map((id) => languages.find((item) => item.id === id)),
    languageBounds.right + languageShift.x,
    pictureBounds.left + clusterShift.x
  ),
];

const plantingHole = { x: -210, y: -80, w: 420, h: 160 };
const placedPlanting = place(
  planting.filter((item) => item.id !== "plant-07").map((item) => ({ ...item, ...PICTURE_SIZE })),
  plantingHole
);
const plantingBounds = groupBounds(placedPlanting);
const rowCards = [...offerings, ...clusteredLanguages, ...clusteredPictures];
const rowCenterX = (offerBounds.left + pictureBounds.right + clusterShift.x) / 2;
const plantingShiftX = rowCenterX - (plantingBounds.left + plantingBounds.right) / 2;
const plantingShift = {
  x: plantingShiftX,
  y: contentEdge(rowCards, plantingBounds.left + plantingShiftX, plantingBounds.right + plantingShiftX, "top") + 120 - plantingBounds.bottom,
};
const clusteredPlanting = placedPlanting.map((item) => ({
  ...item,
  x: item.x + plantingShift.x,
  y: item.y + plantingShift.y,
}));
const plantingText = {
  x: plantingHole.x + plantingShift.x,
  y: plantingHole.y + plantingShift.y,
  w: plantingHole.w,
  h: plantingHole.h,
};

const communityHole = { x: -210, y: -80, w: 420, h: 160 };
const placedCommunity = place(
  community
    .filter((item) => !/uscis|funeral|army|navy|nsa |soldier|rifle|weapon|police|garrison|military/i.test(item.title))
    .map((item) => ({ ...item, ...PICTURE_SIZE })),
  communityHole
);
const communityBounds = groupBounds(placedCommunity);
const paperCard = offerings.find((card) => card.id === "exhibition");
if (!paperCard) throw new Error("Missing exhibition card");
const communityShiftX = paperCard.x + paperCard.w / 2 - (communityBounds.left + communityBounds.right) / 2;
const communityUnderCard = placedCommunity.filter(
  (item) => item.x + communityShiftX < paperCard.x + paperCard.w && item.x + communityShiftX + item.w > paperCard.x
);
const communityTop = Math.min(...communityUnderCard.map((item) => item.y));
const communityShift = {
  x: communityShiftX,
  y: paperCard.y + paperCard.h + 24 - communityTop,
};
const clusteredCommunity = placedCommunity.map((item) => ({
  ...item,
  x: item.x + communityShift.x,
  y: item.y + communityShift.y,
}));
const brushCard = clusteredLanguages.find((item) => item.id === "lang-38");
if (!brushCard) throw new Error("Missing language card lang-38");
const emptySpot = {
  id: "spot-1",
  src: "/images/collection/c020.jpg",
  title: "Christian Tetzen-Lund with three paintings",
  artist: "Unknown",
  license: "Public domain",
  ...PICTURE_SIZE,
  x: Math.round(brushCard.x - 80),
  y: Math.round(brushCard.y + brushCard.h + 20),
};
const emptySpot2 = {
  id: "spot-2",
  src: "/images/collection/c019.jpg",
  title: "Cézanne und Hodler",
  artist: "Fritz Burger",
  license: "Public domain",
  ...PICTURE_SIZE,
  x: Math.round(paperCard.x + paperCard.w + 80),
  y: Math.round(brushCard.y),
};
const gapPictures = fillVerticalGaps(
  clusteredPlanting,
  rowCards,
  [...clusteredPlanting, ...rowCards, ...betweenImages, plantingText, languagesText, historyText],
  gap
);
const PLANTING_SPOTS = [
  { id: "plant-01", role: "hero", x: 860, y: 20, w: 580, h: 560, tilt: "-1deg", radius: "34px 88px 42px 72px" },
  { id: "plant-02", role: "cover", x: 28, y: 28, w: 280, h: 200, tilt: "1.2deg", radius: "28px 14px 32px 12px" },
  { id: "plant-03", role: "cover", x: 348, y: 36, w: 470, h: 236, tilt: "-1.5deg", radius: "14px 40px 16px 28px" },
  { id: "plant-04", role: "cover", x: 32, y: 268, w: 280, h: 190, tilt: "1deg", radius: "36px 12px 24px 18px" },
  { id: "plant-16", role: "cover", x: 416, y: 312, w: 400, h: 280, tilt: "1.6deg", radius: "42px 16px 30px 14px" },
  { id: "plant-09", role: "cover", x: 1488, y: 24, w: 370, h: 260, tilt: "1.4deg", radius: "22px 48px 18px 40px" },
  { id: "plant-10", role: "cover", x: 1904, y: 40, w: 352, h: 216, tilt: "-1.6deg", radius: "46px 16px 38px 14px" },
  { id: "plant-12", role: "cover", x: 1488, y: 328, w: 352, h: 236, tilt: "0.8deg", radius: "18px 36px 28px 14px" },
  { id: "plant-18", role: "cover", x: 1888, y: 300, w: 368, h: 268, tilt: "-0.6deg", radius: "40px 18px 46px 16px" },
  { id: "plant-05", role: "cover", x: 348, y: 632, w: 412, h: 240, tilt: "-1deg", radius: "18px 44px 20px 36px" },
  { id: "plant-06", role: "cover", x: 28, y: 792, w: 270, h: 268, tilt: "-0.8deg", radius: "16px 28px 40px 12px" },
  { id: "plant-08", role: "cover", x: 1548, y: 604, w: 330, h: 236, tilt: "0.5deg", radius: "20px 46px 24px 38px" },
  { id: "plant-11", role: "cover", x: 1936, y: 612, w: 320, h: 300, tilt: "0.7deg", radius: "24px 52px 18px 44px" },
  { id: "plant-13", role: "cover", x: 1556, y: 892, w: 340, h: 248, tilt: "-1.3deg", radius: "48px 14px 36px 16px" },
  { id: "plant-14", role: "poster", x: 750, y: 1012, w: 246, h: 320, tilt: "-1.1deg", radius: "12px 12px 36px 36px" },
  { id: "plant-17", role: "poster", x: 1036, y: 1048, w: 228, h: 284, tilt: "1.3deg", radius: "14px 14px 32px 32px" },
  { id: "plant-15", role: "poster", x: 1304, y: 1008, w: 210, h: 336, tilt: "-0.7deg", radius: "10px 10px 28px 28px" },
];

function clusterObstacle(items: Array<{ x?: number; y?: number; w?: number; h?: number }>, pad = 56) {
  const box = groupBounds(items);
  return {
    x: box.left - pad,
    y: box.top - pad,
    w: box.right - box.left + pad * 2,
    h: box.bottom - box.top + pad * 2,
  };
}

const plantingCollage = layoutPlantingCollage(assignContentTypes(clusteredPlanting, "planting"));
const typedPlanting = plantingCollage.items;
const technologyCollage = layoutThemeCollage(
  assignContentTypes(
    applyThemeBooks(offerings, "technology").map((card) => ({ ...card, src: card.image })),
    "technology"
  ),
  THEMES.technology,
  [clusterObstacle(clusteredCommunity), clusterObstacle(clusteredPlanting)]
);
const languageCollageOriginal = layoutThemeCollage(applyBookImages(assignContentTypes(applyThemeBooks(clusteredLanguages, "languages"), "languages"), "languages"), THEMES.languages, [
  clusterObstacle(clusteredPlanting),
  clusterObstacle(offerings),
  clusterObstacle(clusteredPictures),
]);
const historyCollage = layoutThemeCollage(assignContentTypes(applyThemeBooks(clusteredPictures, "history"), "history"), THEMES.history, [
  clusterObstacle(clusteredPlanting),
  clusterObstacle(clusteredLanguages),
]);
const communityCollage = layoutThemeCollage(assignContentTypes(applyThemeBooks(clusteredCommunity, "community"), "community"), THEMES.community, [
  clusterObstacle(offerings),
  clusterObstacle(clusteredPlanting),
]);
const languageBuilt = layoutLanguageConstellation(languageCollageOriginal.items, THEMES.languages);
const languageBuiltBox = groupBounds(languageBuilt.items);
const languageAnchor = groupBounds(languageCollageOriginal.items);
const languageDx = (languageAnchor.left + languageAnchor.right) / 2 - (languageBuiltBox.left + languageBuiltBox.right) / 2;
const languageDy = (languageAnchor.top + languageAnchor.bottom) / 2 - (languageBuiltBox.top + languageBuiltBox.bottom) / 2;
const shiftBy = <T extends { x: number; y: number }>(piece: T, dx: number, dy = 0) => ({ ...piece, x: piece.x + dx, y: piece.y + dy });
const languageCollage = {
  items: languageBuilt.items.map((item) => shiftBy(item, languageDx, languageDy)),
  caption: shiftBy(languageBuilt.caption, languageDx, languageDy),
  subcaptions: languageBuilt.subcaptions.map((caption) => shiftBy(caption, languageDx, languageDy)),
  theme: THEMES.languages,
};
const languageBox = groupBounds(languageCollage.items);
const historyBox = groupBounds(historyCollage.items);
const plantingBox = groupBounds(plantingCollage.items);
const historyClearOfPlanting = plantingBox.right + 120 - historyBox.left;
const historyDx = Math.min(0, Math.max(historyClearOfPlanting, 340 - (historyBox.left - languageBox.right)));
const historyTheme = {
  items: historyCollage.items.map((item) => shiftBy(item, historyDx)),
  caption: shiftBy(historyCollage.caption, historyDx),
  theme: historyCollage.theme,
};
const themeMap = arrangeThemeMap({
  languages: {
    items: languageCollage.items,
    caption: languageCollage.caption,
    subcaptions: languageCollage.subcaptions,
    theme: THEMES.languages,
  },
  clusters: buildThemeClusters({
    historyItems: historyCollage.items,
    technologyItems: technologyCollage.items,
    plantingItems: typedPlanting,
  }).clusters,
});
const themeVisible = new Set(themeMap.items.map((item) => item.id));
const themeOnly = themeMap.items.filter((item) => item.id.startsWith("kb-"));
const typedGaps = assignContentTypes(gapPictures, "nature");
const typedBridges = assignContentTypes([...betweenImages, emptySpot, emptySpot2], "bridges");

const TYPE_LABELS = {
  book: "Books",
  workshop: "Workshops",
  event: "Events & Activities",
  exhibition: "Exhibitions",
};

function layoutByType(items: LibraryPicture[]) {
  const groups = CONTENT_KIND_LIST.flatMap((key) => {
    const members = items.filter((item) => (item.contentType || "book") === key);
    if (!members.length) return [];
    const hole = { x: -240, y: -70, w: 480, h: 160 };
    const placed = place(members.flatMap((item) => (item.w == null || item.h == null ? [] : [{ ...item, w: item.w, h: item.h }])), hole);
    return [{ key, hole, placed, bounds: groupBounds(placed) }];
  });
  let cursor = 0;
  const positions = new Map<string, { x: number; y: number }>();
  const captions: Array<{ id: string; label: string; x: number; y: number; w: number; h: number }> = [];
  groups.forEach((group) => {
    const shiftX = cursor - group.bounds.left;
    const shiftY = -((group.bounds.top + group.bounds.bottom) / 2);
    group.placed.forEach((item) => {
      positions.set(item.id, { x: item.x + shiftX, y: item.y + shiftY });
    });
    captions.push({
      id: group.key,
      label: TYPE_LABELS[group.key],
      x: group.hole.x + shiftX,
      y: group.hole.y + shiftY,
      w: group.hole.w,
      h: group.hole.h,
    });
    cursor += group.bounds.right - group.bounds.left + 720;
  });
  const themeBox = groupBounds(items);
  const typeBox = groupBounds(
    items.map((item) => {
      const spot = positions.get(item.id);
      if (!spot) throw new Error(`Missing type position for ${item.id}`);
      return { x: spot.x, y: spot.y, w: item.w ?? 0, h: item.h ?? 0 };
    })
  );
  const dx = (themeBox.left + themeBox.right) / 2 - (typeBox.left + typeBox.right) / 2;
  const dy = (themeBox.top + themeBox.bottom) / 2 - (typeBox.top + typeBox.bottom) / 2;
  positions.forEach((spot) => {
    spot.x += dx;
    spot.y += dy;
  });
  captions.forEach((caption) => {
    caption.x += dx;
    caption.y += dy;
  });
  return { positions, captions };
}

const typeLayout = layoutByType([
  ...communityCollage.items,
  ...typedPlanting,
  ...typedGaps,
  ...typedBridges,
  ...languageCollageOriginal.items,
  ...historyCollage.items,
  ...technologyCollage.items,
]);

function yearFromTitle(title: string | undefined) {
  const text = String(title || "");
  const stamp = text.match(/(?:^|[^\d])(1[5-9]\d{2}|20[0-2]\d)(0[1-9]|1[0-2])([0-3]\d)(?!\d)/);
  if (stamp) return Number(stamp[1]);
  const paren = text.match(/\((1[5-9]\d{2}|20[0-2]\d)(?:\s*[-–]\s*\d{2,4})?\)/);
  if (paren) return Number(paren[1]);
  const circa = text.match(/\b(?:circa|c\.)\s*(1[5-9]\d{2}|20[0-2]\d)/i);
  if (circa) return Number(circa[1]);
  const range = text.match(/\b(1[5-9]\d{2}|20[0-2]\d)\s*[-–]\s*\d{2,4}\b/);
  if (range) return Number(range[1]);
  const years = [...text.matchAll(/(?:^|[^\d])(1[5-9]\d{2}|20[0-2]\d)(?!\d)/g)].map((match) => Number(match[1]));
  return years.length ? years[years.length - 1] : null;
}

function publicationYear(picture: { year?: number; catalogue?: { year?: number } }) {
  const value = Number(picture.year ?? picture.catalogue?.year);
  if (Number.isFinite(value) && value >= 1500 && value <= 2026) return value;
  return null;
}

function displayedOnTheme<T extends LibraryPicture>(picture: T): T {
  const found = picture.bookImage?.src ? picture.bookImage : bookImageFor(picture.id);
  if (!found?.src) return { ...picture, image: picture.image || picture.src };
  return {
    ...picture,
    bookImage: found,
    src: found.src,
    image: found.src,
    displayBookImage: true,
    coverUnavailable: false,
  };
}

function timelineGroups(items: LibraryPicture[], note: string) {
  const dated: Array<LibraryPicture & { year: number; typeNote: string }> = [];
  const undated: Array<LibraryPicture & { typeNote: string }> = [];
  for (const picture of items) {
    const stored = publicationYear(picture);
    const year = stored ?? (picture.catalogue ? null : yearFromTitle(picture.title));
    const typeNote = picture.teaser || note;
    if (year) dated.push({ ...picture, year, typeNote });
    else undated.push({ ...picture, typeNote });
  }
  return { dated, undated };
}

const seenThemeIds = new Set<string>();
const themeCollection: LibraryPicture[] = [];
for (const picture of themeMap.items) {
  if (seenThemeIds.has(picture.id)) continue;
  seenThemeIds.add(picture.id);
  themeCollection.push(displayedOnTheme(picture));
}
const timePictures = timelineGroups(themeCollection, "").dated;
const galleryMedia: MediaItem[] = themeCollection.flatMap((picture) => {
  const url = picture.image || picture.src;
  if (!url) return [];
  return [{
    url,
    id: picture.id,
    width: picture.w && picture.w > 0 ? picture.w : 158,
    height: picture.h && picture.h > 0 ? picture.h : 116,
    title: picture.title,
    artist: picture.catalogue?.authors?.filter(Boolean).join(", ") || picture.artist || "",
    ...(picture.year != null ? { year: String(picture.year) } : {}),
  }];
});

const timeStart = timePictures.length ? Math.min(...timePictures.map((picture) => picture.year)) : 0;
const timeEnd = timePictures.length ? Math.max(...timePictures.map((picture) => picture.year)) : 0;
const PERIOD_GAP = 8;

function periodTile(id: string) {
  let hash = 0;
  const text = String(id);
  for (let index = 0; index < text.length; index += 1) hash = (hash * 33 + text.charCodeAt(index)) >>> 0;
  const widths = [74, 92, 108, 128, 152];
  const aspects = [0.68, 0.84, 1, 1.16, 1.38, 0.76];
  const w = widths[hash % widths.length];
  const h = Math.round(w * aspects[(hash >>> 4) % aspects.length]);
  return { w, h };
}

function periodSpotsOverlap(a: { x: number; bottom: number; w: number; h: number }, b: { x: number; bottom: number; w: number; h: number }, gap: number) {
  return !(a.x + a.w + gap <= b.x || b.x + b.w + gap <= a.x || a.bottom + a.h + gap <= b.bottom || b.bottom + b.h + gap <= a.bottom);
}

function packPeriodTiles(tiles: PeriodTile[], widthBudget: number) {
  const placed: PeriodSpot[] = [];
  tiles.forEach((tile) => {
    let best: { x: number; bottom: number; score: number } | null = null;
    const limit = Math.max(widthBudget, tile.w);
    for (let x = 0; x <= limit - tile.w; x += 14) {
      let bottom = 0;
      for (let guard = 0; guard < 28; guard += 1) {
        const blocker = placed.find((other) => periodSpotsOverlap({ x, bottom, w: tile.w, h: tile.h }, other, PERIOD_GAP));
        if (!blocker) break;
        bottom = blocker.bottom + blocker.h + PERIOD_GAP;
      }
      const score = bottom * 12 + x * 0.15;
      if (!best || score < best.score) best = { x, bottom, score };
    }
    if (!best) throw new Error("Period tile could not be placed");
    placed.push({ picture: tile.picture, x: best.x, bottom: best.bottom, w: tile.w, h: tile.h });
  });
  return placed;
}

function periodBounds(placed: PeriodSpot[]) {
  let width = 0;
  let height = 0;
  placed.forEach((spot) => {
    width = Math.max(width, spot.x + spot.w);
    height = Math.max(height, spot.bottom + spot.h);
  });
  return { width, height };
}

function stackWidth(count: number) {
  if (count <= 5) return 168;
  if (count <= 10) return 200;
  if (count <= 16) return 240;
  return 280;
}

function layoutDecade(items: LibraryPicture[], maxHeight: number) {
  const width = stackWidth(items.length);
  let tiles = items.map((picture) => ({ picture, ...periodTile(picture.id) }));
  let placed = packPeriodTiles(tiles, width);
  let bounds = periodBounds(placed);
  for (let pass = 0; pass < 3; pass += 1) {
    if (bounds.height <= 0) break;
    const factor = (maxHeight * 0.92) / bounds.height;
    if (factor > 0.94 && factor < 1.06) break;
    tiles = tiles.map((tile) => ({
      picture: tile.picture,
      w: Math.max(14, Math.round(tile.w * factor)),
      h: Math.max(14, Math.round(tile.h * factor)),
    }));
    placed = packPeriodTiles(tiles, Math.max(64, Math.round(bounds.width * factor)));
    bounds = periodBounds(placed);
  }
  return { placed, width: bounds.width, height: bounds.height };
}

function layoutPeriodBands(pictures: Array<LibraryPicture & { year: number }>, maxHeight: number) {
  const byDecade = new Map<number, Array<LibraryPicture & { year: number }>>();
  pictures.forEach((picture) => {
    const decade = Math.floor(picture.year / 10) * 10;
    const bucket = byDecade.get(decade);
    if (bucket) bucket.push(picture);
    else byDecade.set(decade, [picture]);
  });
  return [...byDecade.keys()].sort((a, b) => a - b).map((decade) => {
    const items = (byDecade.get(decade) ?? []).slice().sort((a, b) => a.year - b.year || String(a.id).localeCompare(String(b.id)));
    return { year: decade, ...layoutDecade(items, maxHeight) };
  });
}

const themeClusters = [
  technologyCollage,
  { items: typedPlanting, caption: plantingCollage.caption },
  languageCollage,
  historyTheme,
];

function rectsOverlap(a: Rect, b: Rect, gap: number) {
  return !(a.x + a.w + gap <= b.x || b.x + b.w + gap <= a.x || a.y + a.h + gap <= b.y || b.y + b.h + gap <= a.y);
}

function packCluster(items: LibraryPicture[], box: Bounds, holes: Rect[]) {
  const gap = 12;
  const cx = (box.left + box.right) / 2;
  const cy = (box.top + box.bottom) / 2;
  const placed = items.flatMap((item) => (
    item.x == null || item.y == null || item.w == null || item.h == null ? [] : [{ id: item.id, x: item.x, y: item.y, w: item.w, h: item.h }]
  ));
  const blockedByHole = (rect: Rect) => holes.some((hole) => rectsOverlap(hole, rect, gap));
  for (let pass = 0; pass < 28; pass += 1) {
    const order = [...placed].sort((a, b) => {
      const da = (a.x + a.w / 2 - cx) ** 2 + (a.y + a.h / 2 - cy) ** 2;
      const db = (b.x + b.w / 2 - cx) ** 2 + (b.y + b.h / 2 - cy) ** 2;
      return da - db;
    });
    order.forEach((item) => {
      const dx = cx - (item.x + item.w / 2);
      const dy = cy - (item.y + item.h / 2);
      const distance = Math.hypot(dx, dy);
      if (distance < 8) return;
      const step = Math.min(42, distance);
      const rect = {
        x: Math.round(item.x + (dx / distance) * step),
        y: Math.round(item.y + (dy / distance) * step),
        w: item.w,
        h: item.h,
      };
      if (rect.x < box.left || rect.y < box.top || rect.x + rect.w > box.right || rect.y + rect.h > box.bottom) return;
      if (blockedByHole(rect)) return;
      if (placed.some((other) => other !== item && rectsOverlap(other, rect, gap))) return;
      item.x = rect.x;
      item.y = rect.y;
    });
  }
  const spots = new Map<string, { x: number; y: number }>();
  placed.forEach((item) => spots.set(item.id, { x: item.x, y: item.y }));
  return spots;
}

function buildKindLayouts() {
  const floaters = [...typedGaps, ...typedBridges];
  const layouts: Record<(typeof CONTENT_KIND_LIST)[number], Map<string, { x: number; y: number }>> = {
    book: new Map(),
    workshop: new Map(),
    event: new Map(),
    exhibition: new Map(),
  };
  CONTENT_KIND_LIST.forEach((kind) => {
    themeClusters.forEach((cluster) => {
      const box = groupBounds(cluster.items);
      const members = cluster.items.filter((item) => (item.contentType || "book") === kind);
      if (!members.length) return;
      const clusterRect = { x: box.left, y: box.top, w: box.right - box.left, h: box.bottom - box.top };
      const holes = [
        {
          x: cluster.caption.x - 36,
          y: cluster.caption.y - 24,
          w: cluster.caption.w + 72,
          h: cluster.caption.h + 48,
        },
      ];
      themeClusters.forEach((other) => {
        if (other === cluster) return;
        const bounds = groupBounds(other.items);
        holes.push({
          x: bounds.left,
          y: bounds.top,
          w: bounds.right - bounds.left,
          h: bounds.bottom - bounds.top,
        });
      });
      floaters.forEach((item) => {
        const contentType = "contentType" in item ? item.contentType : undefined;
        if ((contentType || "book") !== kind) return;
        if (item.x == null || item.y == null || item.w == null || item.h == null) return;
        const rect = { x: item.x, y: item.y, w: item.w, h: item.h };
        if (!rectsOverlap(rect, clusterRect, 0)) return;
        holes.push(rect);
      });
      packCluster(members, box, holes).forEach((spot, id) => layouts[kind].set(id, spot));
    });
  });
  return layouts;
}

const themeFilterLayouts = buildKindLayouts();
const LEGEND_FILTERS = [
  { kind: "book", label: "Books" },
  { kind: "workshop", label: "Workshops" },
  { kind: "event", label: "Events & Activities" },
  { kind: "exhibition", label: "Exhibitions" },
];
const THEME_ORDER = ["history", "culture", "languages", "art", "literature", "science", "music", "planting", "technology"];
const THEME_FILTERS = THEME_ORDER.flatMap((id) => {
  const caption = themeMap.captions.find((item) => item.id === id);
  if (!caption) return [];
  return [{ id, name: caption.name || id }];
});
const LANGUAGE_SUBTHEMES = new Set(["grammatica", "andere", "nederlands"]);

function subcaptionTheme(id: string) {
  if (LANGUAGE_SUBTHEMES.has(id)) return "languages";
  const split = id.lastIndexOf("-");
  return split > 0 ? id.slice(0, split) : id;
}

function matchesBrowseFilters(item: LibraryPicture, interests: string[], kindFilter: string | null) {
  if (interests.length && !interests.includes(item.theme || "")) return false;
  const kind = item.catalogueUnavailable ? "" : (item.contentType || "book");
  if (kindFilter && kind !== kindFilter) return false;
  return true;
}

function VizIcon({ name }: { name: "theme" | "gallery" | "period" }) {
  if (name === "gallery") {
    return (
      <svg viewBox="0 0 16 16" aria-hidden="true">
        <rect x="4" y="1.8" width="8" height="12.4" rx="1.4" fill="none" stroke="currentColor" strokeWidth="1.3" />
        <path d="M4 10.2 6.4 7.8l1.7 1.6 1.3-1.1L12 11.2" fill="none" stroke="currentColor" strokeWidth="1.2" strokeLinejoin="round" />
      </svg>
    );
  }
  if (name === "period") {
    return (
      <svg viewBox="0 0 16 16" aria-hidden="true">
        <path d="M2.2 8h11.6" fill="none" stroke="currentColor" strokeWidth="1.3" strokeLinecap="round" />
        <path d="M8 5.2v5.6" fill="none" stroke="currentColor" strokeWidth="1.3" strokeLinecap="round" />
      </svg>
    );
  }
  return (
    <svg viewBox="0 0 16 16" aria-hidden="true">
      <rect x="2" y="2" width="5" height="5" rx="1.2" fill="none" stroke="currentColor" strokeWidth="1.3" />
      <rect x="9" y="2" width="5" height="5" rx="1.2" fill="none" stroke="currentColor" strokeWidth="1.3" />
      <rect x="2" y="9" width="5" height="5" rx="1.2" fill="none" stroke="currentColor" strokeWidth="1.3" />
      <rect x="9" y="9" width="5" height="5" rx="1.2" fill="none" stroke="currentColor" strokeWidth="1.3" />
    </svg>
  );
}

function layoutPlantingCollage(items: Placed[]) {
  const box = groupBounds(items);
  const byId = new Map(items.map((item) => [item.id, item]));
  const placed = PLANTING_SPOTS.flatMap((spot) => {
    const source = byId.get(spot.id);
    if (!source) return [];
    return [{
    ...source,
    role: spot.role,
    tilt: spot.tilt,
    radius: spot.radius,
    x: box.left + spot.x,
    y: box.top + spot.y,
    w: spot.w,
    h: spot.h,
  }];
  });
  return {
    items: placed,
    caption: { x: box.left + 830, y: box.top + 685, w: 640, h: 240 },
  };
}

function openTimedPicture(picture: LibraryPicture & { typeNote?: string }, onSelect: (picture: SheetPicture) => void) {
  const label = labelFor(picture.contentType || "book");
  if (picture.catalogue) {
    onSelect({ ...picture, image: picture.image || picture.src, type: label, sample: false });
    return;
  }
  onSelect(
    picture.detail
      ? { ...picture, image: picture.image || picture.src, type: label }
      : {
          image: picture.image || picture.src,
          type: label,
          title: picture.title,
          detail: `${picture.artist}. ${picture.license}. ${picture.typeNote || ""}`,
          sample: true,
        }
  );
}

const FLIGHT_MS = 880;
const FLIGHT_EASE = "cubic-bezier(0.22, 1, 0.36, 1)";

function flightImageStyle(item: FlightItem, phase: string) {
  const atStart = phase !== "go";
  const scaleX = item.to.w ? item.from.w / item.to.w : 1;
  const scaleY = item.to.h ? item.from.h / item.to.h : 1;
  return {
    left: item.to.x,
    top: item.to.y,
    width: item.to.w,
    height: item.to.h,
    opacity: atStart && item.from.hidden ? 0 : 1,
    transformOrigin: "0 0",
    transform: atStart
      ? `translate(${item.from.x - item.to.x}px, ${item.from.y - item.to.y}px) scale(${scaleX}, ${scaleY})`
      : "translate(0px, 0px) scale(1, 1)",
    transition: atStart ? "none" : `transform ${FLIGHT_MS}ms ${FLIGHT_EASE} ${item.delay}ms, opacity ${FLIGHT_MS}ms ease ${item.delay}ms`,
  };
}

function TimeExplore({
  onSelect,
  origins,
  kindFilter,
  interests,
}: {
  onSelect: (picture: SheetPicture) => void;
  origins: Record<string, Origin> | null;
  kindFilter: string | null;
  interests: string[];
}) {
  const axisRef = useRef<HTMLDivElement>(null);
  const flightReady = useRef(false);
  const [band, setBand] = useState(0);
  const [hovered, setHovered] = useState<LibraryPicture | null>(null);
  const [settled, setSettled] = useState(false);
  const [motion, setMotion] = useState<{ phase: string; items: FlightItem[]; labels: FlightLabel[] }>({ phase: "from", items: [], labels: [] });
  const zoom = useCanvasZoom({ min: 0.5, max: 4, step: 0.012, buttonFactor: 1.65 });
  const pictures = useMemo(
    () => timePictures.filter((picture) => matchesBrowseFilters(picture, interests, kindFilter)),
    [kindFilter, interests]
  );
  const periodColumns = useMemo(() => (band ? layoutPeriodBands(pictures, band) : []), [band, pictures]);

  useLayoutEffect(() => {
    const viewport = zoom.viewportRef.current;
    if (!viewport) return undefined;
    const measure = () => {
      const room = Math.max(220, Math.round((viewport.clientHeight - 72) / 8) * 8);
      setBand((current) => (current === room ? current : room));
    };
    measure();
    const observer = new ResizeObserver(measure);
    observer.observe(viewport);
    return () => observer.disconnect();
  }, [zoom.viewportRef]);

  useLayoutEffect(() => {
    const axis = axisRef.current;
    if (!axis || flightReady.current || !band) return;
    flightReady.current = true;
    const reduce = window.matchMedia("(prefers-reduced-motion: reduce)").matches;
    if (!origins || reduce) {
      setSettled(true);
      return;
    }
    const span = Math.max(1, timeEnd - timeStart);
    const items: FlightItem[] = [];
    axis.querySelectorAll(".time-dot").forEach((node) => {
      if (!(node instanceof HTMLElement)) return;
      const picture = pictures.find((item) => item.id === node.dataset.id);
      const to = node.getBoundingClientRect();
      if (!picture || to.width < 1) return;
      const from = origins[picture.id];
      const year = Number(node.dataset.year);
      const stack = Number(node.dataset.stack || 0);
      const delay = ((year - timeStart) / span) * 380 + stack * 28;
      items.push({
        id: picture.id,
        src: picture.src || picture.image,
        delay,
        to: { x: to.left, y: to.top, w: to.width, h: to.height },
        from: from
          ? { x: from.x, y: from.y, w: from.w, h: from.h, hidden: from.hidden }
          : { x: to.left, y: to.top - 28, w: to.width, h: to.height, hidden: false },
      });
    });
    const labels: FlightLabel[] = [];
    axis.querySelectorAll(".time-year-label").forEach((node) => {
      if (!(node instanceof HTMLElement)) return;
      const text = (node.textContent || "").trim();
      if (!text) return;
      const rect = node.getBoundingClientRect();
      const year = Number(text);
      labels.push({
        id: text,
        text,
        end: node.classList.contains("is-end"),
        x: rect.left,
        y: rect.top,
        w: Math.max(rect.width, 36),
        delay: ((year - timeStart) / span) * 380 + 180,
      });
    });
    setMotion({ phase: "from", items, labels });
  }, [band, origins, pictures]);

  useLayoutEffect(() => {
    if (motion.phase !== "from" || motion.items.length === 0) return undefined;
    let second = 0;
    const first = requestAnimationFrame(() => {
      second = requestAnimationFrame(() => setMotion((current) => (current.phase === "from" ? { ...current, phase: "go" } : current)));
    });
    return () => {
      cancelAnimationFrame(first);
      cancelAnimationFrame(second);
    };
  }, [motion.phase, motion.items.length]);

  useEffect(() => {
    if (motion.phase !== "go") return undefined;
    const maxDelay = motion.items.reduce((max, item) => Math.max(max, item.delay), 0);
    const timer = window.setTimeout(() => setSettled(true), maxDelay + FLIGHT_MS + 40);
    return () => window.clearTimeout(timer);
  }, [motion.phase, motion.items]);

  useEffect(() => {
    const root = zoom.rootRef.current;
    if (!root || settled) return undefined;
    const block = (event: Event) => {
      event.preventDefault();
      event.stopPropagation();
    };
    root.addEventListener("wheel", block, { capture: true, passive: false });
    return () => root.removeEventListener("wheel", block, { capture: true });
  }, [settled, zoom.rootRef]);

  return (
    <div className={`time-explore${settled ? "" : " is-settling"}`} ref={zoom.rootRef}>
      {!settled && motion.items.length > 0 && (
        <div className="period-flight" aria-hidden="true">
          {motion.items.map((item) => (
            <img key={item.id} className="period-flight-image" src={item.src} alt="" draggable="false" style={flightImageStyle(item, motion.phase)} />
          ))}
          {motion.labels.map((label) => (
            <span
              key={label.id}
              className={`period-flight-title${label.end ? " is-end" : ""}`}
              style={{
                left: label.x,
                top: label.y,
                width: label.w,
                opacity: motion.phase === "go" ? 1 : 0,
                transform: motion.phase === "go" ? "translateY(0)" : "translateY(12px)",
                transition: motion.phase === "go" ? `opacity 560ms ease ${label.delay}ms, transform 560ms ${FLIGHT_EASE} ${label.delay}ms` : "none",
              }}
            >
              {label.text}
            </span>
          ))}
        </div>
      )}
      <CanvasZoomControls
        onZoomIn={zoom.zoomIn}
        onZoomOut={zoom.zoomOut}
        onReset={zoom.reset}
        atMin={zoom.atMin}
        atMax={zoom.atMax}
        atOverview={zoom.atOverview}
      />
      <div
        className={`time-viewport${zoom.view.scale === 1 ? "" : " is-draggable"}${zoom.dragging ? " is-dragging" : ""}`}
        ref={zoom.viewportRef}
        inert={settled ? undefined : true}
        {...zoom.viewportProps}
      >
        <div className={`time-canvas${zoom.smooth ? " is-smooth" : ""}`} ref={zoom.contentRef} style={zoom.contentStyle}>
          <div className="time-axis" ref={axisRef} role="list" aria-label="Period">
            {periodColumns.map((column) => (
              <div className="time-year" key={column.year} role="listitem" style={{ width: column.width }}>
                <div className="time-stack" style={{ width: column.width, height: column.height }}>
                  {column.placed.map((spot, index) => {
                    const kind = spot.picture.contentType || "book";
                    const hot = hovered?.id === spot.picture.id;
                    const roomAbove = column.height - (spot.bottom + spot.h);
                    return (
                      <button
                        key={spot.picture.id}
                        type="button"
                        className={`time-dot${hot ? " is-hot" : ""}`}
                        data-id={spot.picture.id}
                        data-year={spot.picture.year}
                        data-stack={index}
                        data-kind={kind}
                        style={{ left: spot.x, bottom: spot.bottom, width: spot.w, height: spot.h }}
                        aria-label={`${spot.picture.title}, ${spot.picture.year}`}
                        onMouseEnter={() => setHovered(spot.picture)}
                        onMouseLeave={() => setHovered((current) => (current?.id === spot.picture.id ? null : current))}
                        onFocus={() => setHovered(spot.picture)}
                        onBlur={() => setHovered((current) => (current?.id === spot.picture.id ? null : current))}
                        onClick={() => openTimedPicture(spot.picture, onSelect)}
                      >
                        <img src={spot.picture.src || spot.picture.image} alt="" draggable="false" />
                        {hot && (
                          <span className={`time-caption${roomAbove > 72 ? " is-above" : ""}`}>
                            <span>{labelFor(kind)}</span>
                            <strong>{spot.picture.title}</strong>
                            <em>{spot.picture.year}</em>
                          </span>
                        )}
                      </button>
                    );
                  })}
                </div>
                <span className="time-tick" aria-hidden="true" />
                <button
                  type="button"
                  className="time-year-label"
                  data-zoom-ignore
                  onClick={(event) => {
                    const parent = event.currentTarget.parentElement;
                    const canvasNode = zoom.contentRef.current;
                    if (!parent || !canvasNode) return;
                    const node = parent.getBoundingClientRect();
                    const canvas = canvasNode.getBoundingClientRect();
                    const scale = zoom.view.scale || 1;
                    zoom.focusContent((node.left - canvas.left) / scale, node.width / scale);
                  }}
                >
                  {column.year}
                </button>
              </div>
            ))}
          </div>
        </div>
      </div>
      <span className="time-3d" aria-hidden="true">3D</span>
    </div>
  );
}

function PictureCard({ picture, note, onSelect }: { picture: LibraryPicture; note: string; onSelect: (picture: SheetPicture) => void }) {
  const kind = picture.catalogueUnavailable ? "" : (picture.contentType || "book");
  const label = kind ? labelFor(kind) || "" : "";
  const role = picture.role ? (picture.theme ? ` collage-${picture.role}` : ` planting-${picture.role}`) : "";
  return (
    <article
      className={`scroll-picture${role}${picture.filteredOut ? " is-filtered-out" : ""}`}
      data-id={picture.id}
      data-kind={kind}
      aria-hidden={picture.filteredOut || undefined}
      style={{
        width: picture.w,
        height: picture.h,
        left: picture.x,
        top: picture.y,
        ...(picture.role ? { "--tilt": picture.tilt, "--radius": picture.radius } : null),
      }}
    >
      <button
        type="button"
        tabIndex={picture.filteredOut ? -1 : undefined}
        onClick={() =>
          onSelect(
            picture.catalogue
              ? { ...picture, image: picture.image || picture.src, type: label, sample: false }
              : picture.detail
                ? { ...picture, image: picture.image || picture.src, type: label }
                : {
                    image: picture.src,
                    type: label,
                    title: picture.title,
                    detail: `${picture.artist}. ${picture.license}. ${note}`,
                    sample: true,
                  }
          )
        }
        aria-label={label ? `${picture.title}, ${label}${picture.displayBookImage ? `, ${imageMark(picture.bookImage?.type) || ""}` : ""}${picture.coverUnavailable && !picture.displayBookImage ? ", Book cover unavailable." : ""}` : picture.title}
      >
        <img
          className={(picture.displayBookImage && picture.bookImage?.type !== "illustration") || picture.catalogueUnavailable ? "is-book-image" : undefined}
          src={picture.src}
          alt=""
          width={picture.w}
          height={picture.h}
          loading="lazy"
          decoding="async"
        />
        {picture.displayBookImage ? (
          <span className="book-image-mark">{imageMark(picture.bookImage?.type)}</span>
        ) : null}
        {picture.coverUnavailable && !picture.displayBookImage ? (
          <span className="book-image-mark">Book cover unavailable.</span>
        ) : null}
        <span className="scroll-caption">
          {label ? <span className="scroll-caption-kind">{label}</span> : null}
          {picture.title}
        </span>
      </button>
    </article>
  );
}

const MIN_SCALE = 0.04;
const MAX_SCALE = 6;
const WHEEL_ZOOM = 0.02;
const WHEEL_CAP = 1.65;
const focus = openingFocus(themeMap.captions.map((caption) => ({ ...caption, w: caption.w, h: caption.h })));

const VIEW_KEY = "searchless-scroll-view-themes";

function sheetFromLibraryPicture(picture: LibraryPicture): SheetPicture {
  const kind = picture.catalogueUnavailable ? "" : (picture.contentType || "book");
  const label = kind ? labelFor(kind) || "" : "";
  if (picture.catalogue) return { ...picture, image: picture.image || picture.src, type: label, sample: false };
  if (picture.detail) return { ...picture, image: picture.image || picture.src, type: label };
  return {
    image: picture.image || picture.src,
    type: label,
    title: picture.title,
    detail: [picture.artist, picture.license].filter(Boolean).join(". "),
    sample: true,
  };
}

function canvasPicture(url: string): LibraryPicture | undefined {
  return themeCollection.find((item) => item.image === url || item.src === url);
}

function clampScale(value: number) {
  return Math.min(MAX_SCALE, Math.max(MIN_SCALE, value));
}

function readSavedView() {
  try {
    const saved = JSON.parse(localStorage.getItem(VIEW_KEY) || "null");
    if (!saved || !Number.isFinite(saved.x) || !Number.isFinite(saved.y) || !Number.isFinite(saved.scale)) return null;
    return { x: saved.x, y: saved.y, scale: clampScale(saved.scale) };
  } catch {
    return null;
  }
}

export default function FreeScrolling() {
  const stageRef = useRef<HTMLDivElement>(null);
  const worldRef = useRef<HTMLDivElement>(null);
  const dragRef = useRef<{ id: number; x: number; y: number; vx: number; vy: number; panning?: boolean } | null>(null);
  const keptPlace = useRef(false);
  const paintFrame = useRef(0);
  const publishTimer = useRef(0);
  const [view, setView] = useState(() => {
    const saved = readSavedView();
    keptPlace.current = Boolean(saved);
    return saved || { x: 0, y: 0, scale: 0.9 };
  });
  const [dragging, setDragging] = useState(false);
  const [selected, setSelected] = useState<SheetPicture | null>(null);
  const [perspective, setPerspective] = useState<"theme" | "type" | "period">("theme");
  const [periodOrigins, setPeriodOrigins] = useState<Record<string, Origin> | null>(null);
  const [kindFilter, setKindFilter] = useState<string | null>(null);
  const [interests, setInterests] = useState<string[]>([]);
  const viewRef = useRef(view);

  const paintWorld = () => {
    const node = worldRef.current;
    if (!node) return;
    const next = viewRef.current;
    node.style.transform = `translate3d(${next.x}px, ${next.y}px, 0) scale(${next.scale})`;
  };

  const scheduleWorld = () => {
    if (paintFrame.current) return;
    paintFrame.current = requestAnimationFrame(() => {
      paintFrame.current = 0;
      paintWorld();
    });
  };

  const publishView = () => {
    window.clearTimeout(publishTimer.current);
    publishTimer.current = window.setTimeout(() => {
      const next = viewRef.current;
      setView((current) => (current.x === next.x && current.y === next.y && current.scale === next.scale ? current : { ...next }));
    }, 80);
  };

  const moveWorld = (next: { x: number; y: number; scale: number }) => {
    viewRef.current = next;
    scheduleWorld();
    publishView();
  };

  useLayoutEffect(() => {
    paintWorld();
  });

  useEffect(
    () => () => {
      cancelAnimationFrame(paintFrame.current);
      window.clearTimeout(publishTimer.current);
    },
    []
  );

  useEffect(() => {
    const previous = document.title;
    document.title = "Searchless Library";
    return () => {
      document.title = previous;
    };
  }, []);

  useEffect(() => {
    function savePlace() {
      localStorage.setItem(VIEW_KEY, JSON.stringify(viewRef.current));
    }
    const saveTimer = setTimeout(savePlace, 200);
    window.addEventListener("pagehide", savePlace);
    return () => {
      clearTimeout(saveTimer);
      window.removeEventListener("pagehide", savePlace);
    };
  }, [view]);

  useEffect(() => {
    const stage = stageRef.current;
    if (!stage) return undefined;
    const stageEl = stage;
    if (!keptPlace.current) {
      const rect = stage.getBoundingClientRect();
      moveWorld({
        x: rect.width / 2 - focus.cx * 0.34,
        y: rect.height / 2 - focus.cy * 0.34,
        scale: 0.34,
      });
    }

    function onWheel(event: WheelEvent) {
      event.preventDefault();
      const bounds = stageEl.getBoundingClientRect();
      const px = event.clientX - bounds.left;
      const py = event.clientY - bounds.top;
      const current = viewRef.current;
      if (event.ctrlKey || event.metaKey) {
        let delta = event.deltaY;
        if (event.deltaMode === 1) delta *= 100;
        else if (event.deltaMode === 2) delta *= 800;
        const raw = Math.exp(-delta * WHEEL_ZOOM);
        const factor = Math.min(WHEEL_CAP, Math.max(1 / WHEEL_CAP, raw));
        const scale = clampScale(current.scale * factor);
        const ratio = current.scale ? scale / current.scale : 1;
        moveWorld({
          scale,
          x: px - (px - current.x) * ratio,
          y: py - (py - current.y) * ratio,
        });
        return;
      }
      moveWorld({
        ...current,
        x: current.x - event.deltaX,
        y: current.y - event.deltaY,
      });
    }

    stage.addEventListener("wheel", onWheel, { passive: false });
    return () => stage.removeEventListener("wheel", onWheel);
  }, []);

  function onPointerDown(event: ReactPointerEvent<HTMLDivElement>) {
    if (event.button !== 0) return;
    if (event.target instanceof Element && event.target.closest(".scroll-card, .scroll-picture, .scroll-ui, .scroll-detail")) return;
    dragRef.current = {
      id: event.pointerId,
      x: event.clientX,
      y: event.clientY,
      vx: viewRef.current.x,
      vy: viewRef.current.y,
    };
    event.currentTarget.setPointerCapture(event.pointerId);
    setDragging(true);
  }

  function onPointerMove(event: ReactPointerEvent<HTMLDivElement>) {
    const drag = dragRef.current;
    if (!drag || drag.id !== event.pointerId) return;
    if (!drag.panning) {
      drag.panning = true;
      setDragging(true);
    }
    moveWorld({
      ...viewRef.current,
      x: drag.vx + (event.clientX - drag.x),
      y: drag.vy + (event.clientY - drag.y),
    });
  }

  function endDrag(event: ReactPointerEvent<HTMLDivElement>) {
    if (!dragRef.current || dragRef.current.id !== event.pointerId) return;
    dragRef.current = null;
    setDragging(false);
  }

  useEffect(() => {
    if (!selected) return undefined;
    function onKey(event: KeyboardEvent) {
      if (event.key === "Escape") setSelected(null);
    }
    window.addEventListener("keydown", onKey);
    return () => window.removeEventListener("keydown", onKey);
  }, [selected]);

  function focusInterests(ids: string[]) {
    const stage = stageRef.current;
    if (!stage) return;
    const rect = stage.getBoundingClientRect();
    if (!ids.length) {
      moveWorld({
        x: rect.width / 2 - focus.cx * 0.34,
        y: rect.height / 2 - focus.cy * 0.34,
        scale: 0.34,
      });
      return;
    }
    const members = themeMap.items.filter((item) => item.theme && ids.includes(item.theme));
    if (!members.length) return;
    const box = groupBounds(members);
    const cx = (box.left + box.right) / 2;
    const cy = (box.top + box.bottom) / 2;
    const spanW = Math.max(1, box.right - box.left);
    const spanH = Math.max(1, box.bottom - box.top);
    const roomW = Math.max(160, rect.width - 48);
    const roomH = Math.max(120, rect.height - 48);
    const fit = Math.min(roomW / (spanW + 48), roomH / (spanH + 48));
    const scale = clampScale(Math.min(0.95, fit));
    moveWorld({
      scale,
      x: rect.width / 2 - cx * scale,
      y: rect.height / 2 - cy * scale,
    });
  }

  function zoomTheme(factor: number) {
    const stage = stageRef.current;
    if (!stage) return;
    const rect = stage.getBoundingClientRect();
    const px = rect.width / 2;
    const py = rect.height / 2;
    const current = viewRef.current;
    const scale = clampScale(current.scale * factor);
    const ratio = current.scale ? scale / current.scale : 1;
    moveWorld({
      scale,
      x: px - (px - current.x) * ratio,
      y: py - (py - current.y) * ratio,
    });
  }

  function openView(next: "theme" | "type" | "period") {
    if (next === perspective) return;
    if (next === "period") {
      const origins: Record<string, Origin> = {};
      document.querySelectorAll(".scroll-picture").forEach((node) => {
        if (!(node instanceof HTMLElement)) return;
        const id = node.dataset.id;
        if (!id) return;
        const rect = node.getBoundingClientRect();
        origins[id] = { x: rect.left, y: rect.top, w: rect.width, h: rect.height, hidden: node.classList.contains("is-filtered-out") };
      });
      setPeriodOrigins(origins);
      setPerspective("period");
      return;
    }
    setPerspective(next);
    if (next === "theme" && interests.length) focusInterests(interests);
  }

  function onViewKey(event: ReactKeyboardEvent<HTMLDivElement>) {
    const order = ["theme", "type", "period"] as const;
    const index = order.indexOf(perspective);
    const step = event.key === "ArrowDown" ? 1 : event.key === "ArrowUp" ? -1 : 0;
    if (!step) return;
    event.preventDefault();
    const next = order[(index + step + order.length) % order.length];
    openView(next);
    window.requestAnimationFrame(() => document.getElementById(`viz-${next}`)?.focus());
  }

  function chooseInterest(id: string | null) {
    const next = id == null ? [] : interests.includes(id) ? interests.filter((item) => item !== id) : [...interests, id];
    setInterests(next);
    if (perspective === "theme") focusInterests(next);
  }

  const browseItems = perspective === "period" ? timePictures : themeMap.items;
  const browseCount = browseItems.filter((item) => matchesBrowseFilters(item, interests, kindFilter)).length;

  function atPerspective(picture: LibraryPicture): LibraryPicture {
    const found = perspective === "theme" ? (picture.bookImage?.src ? picture.bookImage : bookImageFor(picture.id)) : null;
    const base = found
      ? { ...picture, bookImage: found, src: found.src, displayBookImage: true, coverUnavailable: false }
      : picture;
    if (perspective === "theme") {
      if (!themeVisible.has(picture.id)) return { ...base, filteredOut: true };
      const placed = themeMap.positions.get(picture.id);
      const next = placed
        ? {
            ...base,
            x: placed.x,
            y: placed.y,
            w: placed.w,
            h: placed.h,
            role: placed.role,
            tilt: placed.tilt,
            radius: placed.radius,
            theme: placed.theme || base.theme,
          }
        : { ...base };
      if (!next.displayBookImage && next.catalogue && (next.contentType || "book") === "book") next.coverUnavailable = true;
      const kind = next.catalogueUnavailable ? "" : (next.contentType || "book");
      const themeId = placed?.theme || next.theme || "";
      if (interests.length && !interests.includes(themeId)) return { ...next, filteredOut: true };
      if (kindFilter && kind !== kindFilter) return { ...next, filteredOut: true };
      return { ...next, filteredOut: false };
    }
    const themed = (base.id === "lang-10" || base.id === "lang-13") && base.x != null
      ? { ...base, x: base.x + historyDx / 2 }
      : base;
    if (perspective === "type") {
      const spot = typeLayout.positions.get(themed.id);
      return spot ? { ...themed, x: spot.x, y: spot.y, filteredOut: false } : { ...themed, filteredOut: false };
    }
    if (!kindFilter) return { ...themed, filteredOut: false };
    const kind = themed.contentType || "book";
    if (kind !== kindFilter) return { ...themed, filteredOut: true };
    const layout = kindFilter === "book" || kindFilter === "workshop" || kindFilter === "event" || kindFilter === "exhibition"
      ? themeFilterLayouts[kindFilter]
      : undefined;
    const spot = layout?.get(themed.id);
    return spot ? { ...themed, x: spot.x, y: spot.y, filteredOut: false } : { ...themed, filteredOut: false };
  }

  const showFilters = perspective === "theme" || perspective === "period";
  const views = [
    { id: "theme" as const, label: "Theme", icon: "theme" as const },
    { id: "type" as const, label: "Gallery", icon: "gallery" as const },
    { id: "period" as const, label: "Period", icon: "period" as const },
  ];

  return (
    <div className={`free-scroll${perspective === "period" ? " is-period" : ""}${perspective === "type" ? " is-type" : ""}`}>
      <div className="library-frame">
        <p className="scroll-kicker">Searchless Library</p>
        <div className="library-body">
          <aside className="library-sidebar scroll-ui" aria-label="Library">
            <section className="library-section">
              <p className="library-label" id="library-views-label">Visualisation</p>
              <div className="library-tabs" role="tablist" aria-labelledby="library-views-label" aria-orientation="vertical" onKeyDown={onViewKey}>
                {views.map((view) => (
                  <button
                    key={view.id}
                    id={`viz-${view.id}`}
                    type="button"
                    role="tab"
                    aria-selected={perspective === view.id}
                    tabIndex={perspective === view.id ? 0 : -1}
                    className={perspective === view.id ? "is-active" : ""}
                    onClick={() => openView(view.id)}
                  >
                    <VizIcon name={view.icon} />
                    {view.label}
                  </button>
                ))}
              </div>
            </section>
            {showFilters && (
              <>
                <section className="library-section">
                  <p className="library-label" id="library-interests-label">Interests</p>
                  <div className="library-interests" role="group" aria-labelledby="library-interests-label">
                    <button
                      type="button"
                      aria-pressed={interests.length === 0}
                      className={interests.length === 0 ? "is-selected" : ""}
                      onClick={() => chooseInterest(null)}
                    >
                      All interests
                    </button>
                    {THEME_FILTERS.map((item) => (
                      <button
                        key={item.id}
                        type="button"
                        aria-pressed={interests.includes(item.id)}
                        className={interests.includes(item.id) ? "is-selected" : ""}
                        onClick={() => chooseInterest(item.id)}
                      >
                        {item.name}
                      </button>
                    ))}
                  </div>
                </section>
                <section className="library-section">
                  <p className="library-label" id="library-kinds-label">Content types</p>
                  <div className="library-kinds" role="group" aria-labelledby="library-kinds-label">
                    {LEGEND_FILTERS.map((item) => (
                      <label key={item.kind} className="library-kind" data-kind={item.kind}>
                        <span className="library-swatch" aria-hidden="true" />
                        <span>{item.label}</span>
                        <input
                          type="checkbox"
                          checked={kindFilter == null || kindFilter === item.kind}
                          onChange={() => setKindFilter((current) => (current === item.kind ? null : item.kind))}
                        />
                      </label>
                    ))}
                  </div>
                </section>
                {browseCount === 0 && <p className="library-empty">No works match these filters.</p>}
              </>
            )}
          </aside>
          <div className="library-canvas">
      <div
        ref={stageRef}
        className={`scroll-stage${dragging ? " is-dragging" : ""}`}
        aria-hidden={perspective === "period" || undefined}
        onPointerDown={onPointerDown}
        onPointerMove={onPointerMove}
        onPointerUp={endDrag}
        onPointerCancel={endDrag}
      >
        <div ref={worldRef} className="scroll-world">
          <div className={`constellation-layer${perspective === "theme" ? " is-on" : ""}`} aria-hidden={perspective !== "theme" || undefined}>
          {themeMap.captions.map((caption) => (
            interests.length > 0 && !interests.includes(caption.id || "") ? null : (
            <p
              key={caption.id}
              className="collage-caption theme-map-caption"
              style={{ left: caption.x, top: caption.y, width: caption.w, height: caption.h }}
            >
              <span>{caption.name}</span>
              {caption.description}
            </p>
            )
          ))}
          {!kindFilter && themeMap.subcaptions.map((caption) => (
            interests.length > 0 && !interests.includes(subcaptionTheme(caption.id || "")) ? null : (
            <p
              key={caption.id}
              className="language-subtheme"
              style={{ left: caption.x, top: caption.y, width: caption.w, height: caption.h }}
            >
              {caption.label}
            </p>
            )
          ))}
          </div>
          <div className={`constellation-layer${perspective === "type" ? " is-on" : ""}`}>
            {typeLayout.captions.map((caption) => (
              <p
                key={caption.id}
                className={`collage-caption collage-caption-${caption.id}`}
                style={{ left: caption.x, top: caption.y, width: caption.w, height: caption.h }}
              >
                <span>{caption.label}</span>
              </p>
            ))}
          </div>
          {perspective !== "theme" && communityCollage.items.map((picture) => (
            <PictureCard
              key={picture.id}
              picture={atPerspective(picture)}
              note="A picture in the Community collection. It is not a confirmed community programme at Bibliotheek Eindhoven."
              onSelect={setSelected}
            />
          ))}
          {typedPlanting.map((picture) => (
            <PictureCard
              key={picture.id}
              picture={atPerspective(picture)}
              note="A picture in the Planting collection. It is not a confirmed garden programme at Bibliotheek Eindhoven."
              onSelect={setSelected}
            />
          ))}
          {typedGaps.map((picture) => (
            <PictureCard
              key={picture.id}
              picture={atPerspective(picture)}
              note="A picture in the open space between Planting and the collections beside it. It is not a confirmed programme at Bibliotheek Eindhoven."
              onSelect={setSelected}
            />
          ))}
          {typedBridges.map((picture) => (
            <PictureCard
              key={picture.id}
              picture={atPerspective(picture)}
              note="A picture placed in the space between two collections."
              onSelect={setSelected}
            />
          ))}
          {languageCollage.items.map((picture) => (
            <PictureCard
              key={picture.id}
              picture={atPerspective(picture)}
              note="A picture in the Languages collection. It is not a confirmed language course at Bibliotheek Eindhoven."
              onSelect={setSelected}
            />
          ))}
          {historyTheme.items.map((picture) => (
            <PictureCard
              key={picture.id}
              picture={atPerspective(picture)}
              note="A picture in the History collection. It is not a book or event at Bibliotheek Eindhoven."
              onSelect={setSelected}
            />
          ))}
          {perspective === "theme" && themeOnly.map((picture) => (
            <PictureCard
              key={picture.id}
              picture={atPerspective(picture)}
              note={picture.detail || ""}
              onSelect={setSelected}
            />
          ))}
          {technologyCollage.items.map((card) => (
            <PictureCard
              key={card.id}
              picture={atPerspective(card)}
              note={card.teaser || ""}
              onSelect={setSelected}
            />
          ))}
        </div>
      </div>

      {perspective === "type" && (
        <InfiniteCanvasPOC
          embedded
          media={galleryMedia}
          onSelect={(item) => {
            if (!item) return;
            const picture = (item.id && themeCollection.find((entry) => entry.id === item.id)) || canvasPicture(item.url);
            if (!picture) return;
            setSelected(sheetFromLibraryPicture(picture));
          }}
        />
      )}

      {perspective === "period" && (
        <TimeExplore onSelect={setSelected} origins={periodOrigins} kindFilter={kindFilter} interests={interests} />
      )}

      {perspective === "theme" && (
        <CanvasZoomControls
          onZoomIn={() => zoomTheme(1.28)}
          onZoomOut={() => zoomTheme(1 / 1.28)}
          onReset={() => focusInterests(interests)}
          atMin={view.scale <= MIN_SCALE + 0.001}
          atMax={view.scale >= MAX_SCALE - 0.001}
          atOverview={interests.length === 0 && view.scale > 0.32 && view.scale < 0.36}
        />
      )}

      {selected && (
        <div className="scroll-detail" onClick={() => setSelected(null)}>
          <div
            className="scroll-sheet"
            role="dialog"
            aria-modal="true"
            aria-labelledby="scroll-detail-title"
            onClick={(event) => event.stopPropagation()}
          >
            <img className={selected.displayBookImage && selected.bookImage?.type !== "illustration" ? "is-book-image" : undefined} src={selected.image} alt="" />
            <div className="scroll-sheet-body">
              <p className="scroll-type">
                {selected.catalogueUnavailable ? "Catalogue" : (selected.contentType ? labelFor(selected.contentType) : selected.type)}
                {selected.sample ? " · Sample" : ""}
              </p>
              <h2 id="scroll-detail-title">{selected.title}</h2>
              {selected.detail && !selected.catalogue ? <p>{selected.detail}</p> : null}
              {selected.catalogue ? (
                <BookFacts picture={selected} />
              ) : null}
              {selected.sample && (
                <p className="scroll-note">Sample content. Not a confirmed current listing.</p>
              )}
              <button type="button" className="scroll-close" onClick={() => setSelected(null)}>
                Back to the space
              </button>
            </div>
          </div>
        </div>
      )}
          </div>
        </div>
      </div>
    </div>
  );
}
