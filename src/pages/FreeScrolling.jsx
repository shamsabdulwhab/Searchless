import { useEffect, useLayoutEffect, useMemo, useRef, useState } from "react";
import { CanvasZoomControls, useCanvasZoom } from "../scrolling/canvasZoom";
import { community } from "../collection/community";
import { gap } from "../collection/gap";
import { languages } from "../collection/languages";
import { pictures } from "../collection/pictures";
import { planting } from "../collection/planting";
import { applyBookImages } from "../collection/bookImages";
import { BOOK_IMAGE_LABEL } from "../collection/coverSources";
import { applyThemeBooks } from "../collection/themeBooks";
import { fillVerticalGaps, offerings, openingFocus, place } from "../scrolling/offerings";
import { THEMES, layoutThemeCollage } from "../scrolling/themeCollage";
import { layoutLanguageConstellation } from "../scrolling/languageLayout";
import "./FreeScrolling.css";

const PICTURE_SIZE = { w: 300, h: 220 };
const KIND_LABEL = { book: "Book", workshop: "Workshop", event: "Event", exhibition: "Exhibition" };

function hashString(value) {
  let hash = 2166136261;
  const text = String(value);
  for (let index = 0; index < text.length; index += 1) {
    hash ^= text.charCodeAt(index);
    hash = Math.imul(hash, 16777619);
  }
  return hash >>> 0;
}

const CONTENT_KINDS = new Set(["book", "workshop", "event", "exhibition"]);

function assignContentTypes(items, cluster) {
  const open = [];
  items.forEach((item, index) => {
    if (!CONTENT_KINDS.has(item.contentType)) open.push(index);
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

function contentEdge(items, left, right, edge) {
  const span = items.filter((card) => card.x + (card.w || 0) > left && card.x < right);
  const box = groupBounds(span.length ? span : items);
  return edge === "top" ? box.top : box.bottom;
}

function groupBounds(items) {
  return items.reduce(
    (box, item) => ({
      left: Math.min(box.left, item.x),
      top: Math.min(box.top, item.y),
      right: Math.max(box.right, item.x + (item.w || 0)),
      bottom: Math.max(box.bottom, item.y + (item.h || 0)),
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
function pairInGap(items, left, right) {
  const w = PICTURE_SIZE.w;
  const h = PICTURE_SIZE.h;
  return items.map((source, index) => ({
    ...source,
    w,
    h,
    x: (left + right) / 2 - w / 2,
    y: offerCenterY - h - 18 + index * (h + 36),
  }));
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

function clusterObstacle(items, pad = 56) {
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
const shiftBy = (piece, dx, dy = 0) => ({ ...piece, x: piece.x + dx, y: piece.y + dy });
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
const typedGaps = assignContentTypes(gapPictures, "nature");
const typedBridges = assignContentTypes([...betweenImages, emptySpot, emptySpot2], "bridges");

const TYPE_LABELS = {
  book: "Books",
  workshop: "Workshops",
  event: "Events & Activities",
  exhibition: "Exhibitions",
};

function layoutByType(items) {
  const groups = ["book", "workshop", "event", "exhibition"].flatMap((key) => {
    const members = items.filter((item) => (item.contentType || "book") === key);
    if (!members.length) return [];
    const hole = { x: -240, y: -70, w: 480, h: 160 };
    const placed = place(members.map((item) => ({ ...item })), hole);
    return [{ key, hole, placed, bounds: groupBounds(placed) }];
  });
  let cursor = 0;
  const positions = new Map();
  const captions = [];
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
      return { x: spot.x, y: spot.y, w: item.w, h: item.h };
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

function yearFromTitle(title) {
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

function publicationYear(picture) {
  const value = Number(picture.year);
  if (Number.isFinite(value) && value >= 1500 && value <= 2026) return value;
  return null;
}

function timelineGroups(items, note) {
  const dated = [];
  const undated = [];
  for (const picture of items) {
    const stored = publicationYear(picture);
    const year = stored ?? (picture.catalogue ? null : yearFromTitle(picture.title));
    const typeNote = picture.teaser || note;
    if (year) dated.push({ ...picture, year, typeNote });
    else undated.push({ ...picture, typeNote });
  }
  return { dated, undated };
}

const timelineSources = [
  timelineGroups(communityCollage.items, "A picture in the Community collection. It is not a confirmed community programme at Bibliotheek Eindhoven."),
  timelineGroups(typedPlanting, "A picture in the Planting collection. It is not a confirmed garden programme at Bibliotheek Eindhoven."),
  timelineGroups(typedGaps, "A picture in the open space between Planting and the collections beside it. It is not a confirmed programme at Bibliotheek Eindhoven."),
  timelineGroups(typedBridges, "A picture placed in the space between two collections."),
  timelineGroups(languageCollage.items, "A picture in the Languages collection. It is not a confirmed language course at Bibliotheek Eindhoven."),
  timelineGroups(historyCollage.items, "A picture in the History collection. It is not a book or event at Bibliotheek Eindhoven."),
  timelineGroups(technologyCollage.items, ""),
];
const seenTimelineIds = new Set();
const datedTimeline = [];
for (const group of timelineSources) {
  for (const picture of group.dated) {
    if (seenTimelineIds.has(picture.id)) continue;
    seenTimelineIds.add(picture.id);
    datedTimeline.push(picture);
  }
}
const periodHidden = new Set(["c005", "c055", "community-20", "exhibition"]);
const timePictures = datedTimeline.filter((picture) => !periodHidden.has(picture.id));

const timeStart = Math.min(...timePictures.map((picture) => picture.year));
const timeEnd = Math.max(...timePictures.map((picture) => picture.year));
const PERIOD_GAP = 8;

function periodTile(id) {
  let hash = 0;
  const text = String(id);
  for (let index = 0; index < text.length; index += 1) hash = (hash * 33 + text.charCodeAt(index)) >>> 0;
  const widths = [74, 92, 108, 128, 152];
  const aspects = [0.68, 0.84, 1, 1.16, 1.38, 0.76];
  const w = widths[hash % widths.length];
  const h = Math.round(w * aspects[(hash >>> 4) % aspects.length]);
  return { w, h };
}

function periodSpotsOverlap(a, b, gap) {
  return !(a.x + a.w + gap <= b.x || b.x + b.w + gap <= a.x || a.bottom + a.h + gap <= b.bottom || b.bottom + b.h + gap <= a.bottom);
}

function packPeriodTiles(tiles, widthBudget) {
  const placed = [];
  tiles.forEach((tile) => {
    let best = null;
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
    placed.push({ picture: tile.picture, x: best.x, bottom: best.bottom, w: tile.w, h: tile.h });
  });
  return placed;
}

function periodBounds(placed) {
  let width = 0;
  let height = 0;
  placed.forEach((spot) => {
    width = Math.max(width, spot.x + spot.w);
    height = Math.max(height, spot.bottom + spot.h);
  });
  return { width, height };
}

function stackWidth(count) {
  if (count <= 5) return 168;
  if (count <= 10) return 200;
  if (count <= 16) return 240;
  return 280;
}

function layoutDecade(items, maxHeight) {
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

function layoutPeriodBands(pictures, maxHeight) {
  const byDecade = new Map();
  pictures.forEach((picture) => {
    const decade = Math.floor(picture.year / 10) * 10;
    if (!byDecade.has(decade)) byDecade.set(decade, []);
    byDecade.get(decade).push(picture);
  });
  return [...byDecade.keys()].sort((a, b) => a - b).map((decade) => {
    const items = byDecade.get(decade).slice().sort((a, b) => a.year - b.year || String(a.id).localeCompare(String(b.id)));
    return { year: decade, ...layoutDecade(items, maxHeight) };
  });
}

const themeClusters = [
  technologyCollage,
  { items: typedPlanting, caption: plantingCollage.caption },
  languageCollage,
  historyTheme,
];

function rectsOverlap(a, b, gap) {
  return !(a.x + a.w + gap <= b.x || b.x + b.w + gap <= a.x || a.y + a.h + gap <= b.y || b.y + b.h + gap <= a.y);
}

function packCluster(items, box, holes) {
  const gap = 12;
  const cx = (box.left + box.right) / 2;
  const cy = (box.top + box.bottom) / 2;
  const placed = items.map((item) => ({ id: item.id, x: item.x, y: item.y, w: item.w, h: item.h }));
  const blockedByHole = (rect) => holes.some((hole) => rectsOverlap(hole, rect, gap));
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
  const spots = new Map();
  placed.forEach((item) => spots.set(item.id, { x: item.x, y: item.y }));
  return spots;
}

function buildKindLayouts() {
  const floaters = [...typedGaps, ...typedBridges];
  const layouts = { book: new Map(), workshop: new Map(), event: new Map(), exhibition: new Map() };
  ["book", "workshop", "event", "exhibition"].forEach((kind) => {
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
        if ((item.contentType || "book") !== kind) return;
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

function layoutPlantingCollage(items) {
  const box = groupBounds(items);
  const byId = new Map(items.map((item) => [item.id, item]));
  const placed = PLANTING_SPOTS.filter((spot) => byId.has(spot.id)).map((spot) => ({
    ...byId.get(spot.id),
    role: spot.role,
    tilt: spot.tilt,
    radius: spot.radius,
    x: box.left + spot.x,
    y: box.top + spot.y,
    w: spot.w,
    h: spot.h,
  }));
  return {
    items: placed,
    caption: { x: box.left + 830, y: box.top + 685, w: 640, h: 240 },
  };
}

function openTimedPicture(picture, onSelect) {
  const label = KIND_LABEL[picture.contentType || "book"];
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

function flightImageStyle(item, phase) {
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

function TimeExplore({ onSelect, origins }) {
  const axisRef = useRef(null);
  const flightReady = useRef(false);
  const [band, setBand] = useState(0);
  const [hovered, setHovered] = useState(null);
  const [settled, setSettled] = useState(false);
  const [motion, setMotion] = useState({ phase: "from", items: [], labels: [] });
  const zoom = useCanvasZoom({ min: 0.5, max: 4, step: 0.012, buttonFactor: 1.65 });
  const periodColumns = useMemo(() => (band ? layoutPeriodBands(timePictures, band) : []), [band]);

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
    const items = [];
    axis.querySelectorAll(".time-dot").forEach((node) => {
      const picture = timePictures.find((item) => item.id === node.dataset.id);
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
    const labels = [];
    axis.querySelectorAll(".time-year-label").forEach((node) => {
      const text = node.textContent.trim();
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
  }, [band, origins]);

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
    const block = (event) => {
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
                            <span>{KIND_LABEL[kind]}</span>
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
                    const node = event.currentTarget.parentElement.getBoundingClientRect();
                    const canvas = zoom.contentRef.current.getBoundingClientRect();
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

function PictureCard({ picture, note, onSelect }) {
  const kind = picture.contentType || "book";
  const label = KIND_LABEL[kind];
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
        aria-label={`${picture.title}, ${label}${picture.displayBookImage ? `, ${BOOK_IMAGE_LABEL[picture.bookImage.type]}` : ""}`}
      >
        <img
          className={picture.displayBookImage ? "is-book-image" : undefined}
          src={picture.src}
          alt=""
          width={picture.w}
          height={picture.h}
          loading="lazy"
          decoding="async"
        />
        {picture.displayBookImage ? (
          <span className="book-image-mark">{BOOK_IMAGE_LABEL[picture.bookImage.type]}</span>
        ) : null}
        <span className="scroll-caption">
          <span className="scroll-caption-kind">{label}</span>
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
const focus = openingFocus(technologyCollage.items);

const VIEW_KEY = "searchless-scroll-view";

function clampScale(value) {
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
  const stageRef = useRef(null);
  const worldRef = useRef(null);
  const dragRef = useRef(null);
  const keptPlace = useRef(false);
  const paintFrame = useRef(0);
  const publishTimer = useRef(0);
  const [view, setView] = useState(() => {
    const saved = readSavedView();
    keptPlace.current = Boolean(saved);
    return saved || { x: 0, y: 0, scale: 0.9 };
  });
  const [dragging, setDragging] = useState(false);
  const [selected, setSelected] = useState(null);
  const [perspective, setPerspective] = useState("theme");
  const [periodOrigins, setPeriodOrigins] = useState(null);
  const [kindFilter, setKindFilter] = useState(null);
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

  const moveWorld = (next) => {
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
    if (!keptPlace.current) {
      const rect = stage.getBoundingClientRect();
      moveWorld({
        x: rect.width / 2 - focus.cx * 0.9,
        y: rect.height / 2 - focus.cy * 0.9,
        scale: 0.9,
      });
    }

    function onWheel(event) {
      event.preventDefault();
      const bounds = stage.getBoundingClientRect();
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

  function onPointerDown(event) {
    if (event.button !== 0) return;
    if (event.target.closest(".scroll-card, .scroll-picture, .scroll-ui, .scroll-detail")) return;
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

  function onPointerMove(event) {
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

  function endDrag(event) {
    if (!dragRef.current || dragRef.current.id !== event.pointerId) return;
    dragRef.current = null;
    setDragging(false);
  }

  useEffect(() => {
    if (!selected) return undefined;
    function onKey(event) {
      if (event.key === "Escape") setSelected(null);
    }
    window.addEventListener("keydown", onKey);
    return () => window.removeEventListener("keydown", onKey);
  }, [selected]);

  function atPerspective(picture) {
    const base = perspective === "theme" && picture.bookImage?.src
      ? { ...picture, src: picture.bookImage.src, displayBookImage: true }
      : picture;
    const themed = base.id === "lang-10" || base.id === "lang-13"
      ? { ...base, x: base.x + historyDx / 2 }
      : base;
    if (perspective === "type") {
      const spot = typeLayout.positions.get(themed.id);
      return spot ? { ...themed, x: spot.x, y: spot.y, filteredOut: false } : { ...themed, filteredOut: false };
    }
    if (!kindFilter) return { ...themed, filteredOut: false };
    const kind = themed.contentType || "book";
    if (kind !== kindFilter) return { ...themed, filteredOut: true };
    const spot = themeFilterLayouts[kindFilter].get(themed.id);
    return spot ? { ...themed, x: spot.x, y: spot.y, filteredOut: false } : { ...themed, filteredOut: false };
  }

  return (
    <div className={`free-scroll${perspective === "period" ? " is-period" : ""}`}>
      <header className="scroll-ui scroll-top">
        <div>
          <p className="scroll-kicker">Searchless Library</p>
        </div>
        <div className="scroll-tabs" role="tablist" aria-label="Grouping">
          <button
            type="button"
            role="tab"
            aria-selected={perspective === "theme"}
            className={perspective === "theme" ? "is-active" : ""}
            onClick={() => setPerspective("theme")}
          >
            Theme
          </button>
          <button
            type="button"
            role="tab"
            aria-selected={perspective === "type"}
            className={perspective === "type" ? "is-active" : ""}
            onClick={() => setPerspective("type")}
          >
            Type
          </button>
          <button
            type="button"
            role="tab"
            aria-selected={perspective === "period"}
            className={perspective === "period" ? "is-active" : ""}
            onClick={() => {
              if (perspective === "period") return;
              const next = {};
              document.querySelectorAll(".scroll-picture").forEach((node) => {
                const id = node.dataset.id;
                if (!id) return;
                const rect = node.getBoundingClientRect();
                next[id] = { x: rect.left, y: rect.top, w: rect.width, h: rect.height, hidden: node.classList.contains("is-filtered-out") };
              });
              setPeriodOrigins(next);
              setPerspective("period");
            }}
          >
            Period
          </button>
        </div>
      </header>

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
          <div className={`constellation-layer${perspective === "theme" ? " is-on" : ""}`}>
          <p
            className="collage-caption collage-caption-technology"
            style={{
              left: technologyCollage.caption.x,
              top: technologyCollage.caption.y,
              width: technologyCollage.caption.w,
              height: technologyCollage.caption.h,
            }}
          >
            <span>{technologyCollage.theme.name}</span>
            {technologyCollage.theme.description}
          </p>
          <p
            className="planting-caption"
            style={{
              left: plantingCollage.caption.x,
              top: plantingCollage.caption.y,
              width: plantingCollage.caption.w,
              height: plantingCollage.caption.h,
            }}
          >
            <span>Planting</span>
          </p>
          <p
            className="collage-caption collage-caption-languages"
            style={{
              left: languageCollage.caption.x,
              top: languageCollage.caption.y,
              width: languageCollage.caption.w,
              height: languageCollage.caption.h,
            }}
          >
            <span>{languageCollage.theme.name}</span>
            {languageCollage.theme.description}
          </p>
          {!kindFilter && languageCollage.subcaptions.map((caption) => (
            <p
              key={caption.id}
              className="language-subtheme"
              style={{ left: caption.x, top: caption.y, width: caption.w, height: caption.h }}
            >
              {caption.label}
            </p>
          ))}
          <p
            className="collage-caption collage-caption-history"
            style={{
              left: historyTheme.caption.x,
              top: historyTheme.caption.y,
              width: historyTheme.caption.w,
              height: historyTheme.caption.h,
            }}
          >
            <span>{historyCollage.theme.name}</span>
            {historyCollage.theme.description}
          </p>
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

      {perspective === "period" && <TimeExplore onSelect={setSelected} origins={periodOrigins} />}

      {perspective === "theme" && (
        <ul className="scroll-ui scroll-legend is-interactive" aria-label="Content types">
          {LEGEND_FILTERS.map((item) => (
            <li key={item.kind}>
              <button
                type="button"
                data-kind={item.kind}
                aria-label={item.label}
                aria-pressed={kindFilter === item.kind}
                className={kindFilter === item.kind ? "is-selected" : ""}
                onClick={() => setKindFilter((current) => (current === item.kind ? null : item.kind))}
              >
                <i data-kind={item.kind} />
              </button>
            </li>
          ))}
        </ul>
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
            <img className={selected.displayBookImage ? "is-book-image" : undefined} src={selected.image} alt="" />
            <div className="scroll-sheet-body">
              <p className="scroll-type">
                {selected.contentType ? KIND_LABEL[selected.contentType] : selected.type}
                {selected.sample ? " · Sample" : ""}
              </p>
              <h2 id="scroll-detail-title">{selected.title}</h2>
              {selected.detail && !selected.catalogue ? <p>{selected.detail}</p> : null}
              {selected.catalogue ? (
                <>
                  <p>
                    {[
                      selected.catalogue.authors?.length
                        ? selected.catalogue.authors.join(", ")
                        : selected.catalogue.responsibility,
                      selected.catalogue.year,
                      selected.catalogue.isbn ? `ISBN ${selected.catalogue.isbn}` : null,
                      selected.catalogue.subjects?.length ? selected.catalogue.subjects.join(", ") : null,
                    ]
                      .filter(Boolean)
                      .join(" · ")}
                  </p>
                  <p className="scroll-note">
                    Metadata: {selected.catalogue.source}. {selected.catalogue.id}
                  </p>
                  {selected.displayBookImage && selected.bookImage ? (
                    <p className="scroll-note">
                      {BOOK_IMAGE_LABEL[selected.bookImage.type]}: {selected.bookImage.source.label}. {selected.bookImage.source.url}
                    </p>
                  ) : selected.artist ? (
                    <p className="scroll-note">
                      Photograph: {selected.imageTitle ? `${selected.imageTitle}. ` : ""}
                      {selected.artist}. {selected.license}.
                    </p>
                  ) : null}
                </>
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
  );
}
