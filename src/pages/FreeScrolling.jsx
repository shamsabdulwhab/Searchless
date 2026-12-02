import { useEffect, useRef, useState } from "react";
import { community } from "../collection/community";
import { gap } from "../collection/gap";
import { languages } from "../collection/languages";
import { pictures } from "../collection/pictures";
import { planting } from "../collection/planting";
import { fillVerticalGaps, offerings, openingFocus, place } from "../scrolling/offerings";
import { THEMES, layoutThemeCollage } from "../scrolling/themeCollage";
import ThemeMark from "./ThemeMark";
import "./FreeScrolling.css";

const PICTURE_SIZE = { w: 300, h: 220 };
const KIND_LABEL = { book: "Book", workshop: "Workshop", event: "Event" };

function hashString(value) {
  let hash = 2166136261;
  const text = String(value);
  for (let index = 0; index < text.length; index += 1) {
    hash ^= text.charCodeAt(index);
    hash = Math.imul(hash, 16777619);
  }
  return hash >>> 0;
}

function assignContentTypes(items, cluster) {
  const count = items.length;
  if (!count) return items;
  let books = Math.round(count * 0.8);
  let workshops = Math.round(count * 0.1);
  let events = count - books - workshops;
  if (events < 0) {
    books += events;
    events = 0;
  }
  if (count >= 8 && workshops < 1) {
    workshops = 1;
    books -= 1;
  }
  if (count >= 8 && events < 1) {
    events = 1;
    books -= 1;
  }
  const seed = hashString(cluster);
  const order = items.map((item, index) => index);
  order.sort((a, b) => (hashString(items[a].id) ^ seed) - (hashString(items[b].id) ^ seed));
  const types = [...Array(books).fill("book"), ...Array(workshops).fill("workshop"), ...Array(events).fill("event")];
  const assigned = items.map((item) => ({ ...item }));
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

const PLANTING_MARKS = [
  { id: "halo", kind: "wash", x: 820, y: 0, w: 660, h: 500 },
  { id: "wash", kind: "wash", x: 700, y: 1120, w: 880, h: 380 },
  { id: "leaf-a", kind: "leaf", x: 470, y: 1300, w: 190, h: 140, tilt: "-18deg" },
  { id: "leaf-b", kind: "leaf", x: 36, y: 1496, w: 160, h: 90, tilt: "12deg" },
  { id: "sprig", kind: "sprig", x: 2040, y: 1188, w: 150, h: 176, tilt: "8deg" },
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
    offerings.map((card) => ({ ...card, src: card.image })),
    "technology"
  ),
  THEMES.technology,
  [clusterObstacle(clusteredCommunity), clusterObstacle(clusteredPlanting)]
);
const languageCollage = layoutThemeCollage(assignContentTypes(clusteredLanguages, "languages"), THEMES.languages, [
  clusterObstacle(clusteredPlanting),
  clusterObstacle(offerings),
  clusterObstacle(clusteredPictures),
]);
const historyCollage = layoutThemeCollage(assignContentTypes(clusteredPictures, "history"), THEMES.history, [
  clusterObstacle(clusteredPlanting),
  clusterObstacle(clusteredLanguages),
]);
const communityCollage = layoutThemeCollage(assignContentTypes(clusteredCommunity, "community"), THEMES.community, [
  clusterObstacle(offerings),
  clusterObstacle(clusteredPlanting),
]);
const typedGaps = assignContentTypes(gapPictures, "nature");
const typedBridges = assignContentTypes([...betweenImages, emptySpot, emptySpot2], "bridges");

const TYPE_LABELS = {
  book: "Books",
  workshop: "Workshops",
  event: "Events & Activities",
};

function layoutByType(items) {
  const groups = ["book", "workshop", "event"].flatMap((key) => {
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
  ...languageCollage.items,
  ...historyCollage.items,
  ...technologyCollage.items,
]);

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
    marks: PLANTING_MARKS.map((mark) => ({
      ...mark,
      x: box.left + mark.x,
      y: box.top + mark.y,
    })),
  };
}

function PlantingMark({ mark }) {
  const style = {
    left: mark.x,
    top: mark.y,
    width: mark.w,
    height: mark.h,
    transform: mark.tilt ? `rotate(${mark.tilt})` : undefined,
  };
  if (mark.kind === "leaf") {
    return (
      <svg className="planting-ornament" style={style} viewBox="0 0 120 80" aria-hidden="true">
        <path d="M8 48 C30 10 82 4 114 30 C84 36 68 50 60 74 C38 58 20 56 8 48 Z" fill="#6f9a88" fillOpacity="0.34" />
        <path d="M18 46 C50 38 78 30 106 28" fill="none" stroke="#b7d4c6" strokeWidth="1.4" strokeOpacity="0.4" />
      </svg>
    );
  }
  if (mark.kind === "sprig") {
    return (
      <svg className="planting-ornament" style={style} viewBox="0 0 80 140" aria-hidden="true">
        <path d="M40 132 C38 92 44 58 34 16" fill="none" stroke="#b7d4c6" strokeWidth="1.6" strokeOpacity="0.4" />
        <path d="M36 86 C14 76 6 54 14 40 C30 50 36 68 36 86 Z" fill="#7eae98" fillOpacity="0.36" />
        <path d="M38 52 C60 40 74 22 66 12 C50 24 40 38 38 52 Z" fill="#6f9a88" fillOpacity="0.4" />
      </svg>
    );
  }
  return (
    <svg className="planting-ornament" style={style} viewBox="0 0 200 140" aria-hidden="true">
      <ellipse cx="104" cy="74" rx="92" ry="54" fill="#1c3a4e" fillOpacity="0.55" />
      <ellipse cx="78" cy="66" rx="46" ry="30" fill="#7eb6ea" fillOpacity="0.12" />
    </svg>
  );
}

function PictureCard({ picture, note, onSelect }) {
  const kind = picture.contentType || "book";
  const label = KIND_LABEL[kind];
  const role = picture.role ? (picture.theme ? ` collage-${picture.role}` : ` planting-${picture.role}`) : "";
  return (
    <article
      className={`scroll-picture${role}`}
      data-kind={kind}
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
        onClick={() =>
          onSelect(
            picture.detail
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
        aria-label={`${picture.title}, ${label}`}
      >
        <img src={picture.src} alt="" width={picture.w} height={picture.h} loading="lazy" decoding="async" />
        <span className="scroll-caption">
          <span className="scroll-caption-kind">{label}</span>
          {picture.title}
        </span>
      </button>
    </article>
  );
}

const MIN_SCALE = 0.08;
const MAX_SCALE = 6;
const WHEEL_ZOOM = 0.016;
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
  const dragRef = useRef(null);
  const keptPlace = useRef(false);
  const [view, setView] = useState(() => {
    const saved = readSavedView();
    keptPlace.current = Boolean(saved);
    return saved || { x: 0, y: 0, scale: 0.9 };
  });
  const [dragging, setDragging] = useState(false);
  const [selected, setSelected] = useState(null);
  const [perspective, setPerspective] = useState("theme");
  const viewRef = useRef(view);
  viewRef.current = view;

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
      setView({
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
      if (event.ctrlKey || event.metaKey) {
        let delta = event.deltaY;
        if (event.deltaMode === 1) delta *= 100;
        else if (event.deltaMode === 2) delta *= 800;
        const factor = Math.exp(-delta * WHEEL_ZOOM);
        setView((current) => {
          const scale = clampScale(current.scale * factor);
          const ratio = scale / current.scale;
          return {
            scale,
            x: px - (px - current.x) * ratio,
            y: py - (py - current.y) * ratio,
          };
        });
        return;
      }
      setView((current) => ({
        ...current,
        x: current.x - event.deltaX,
        y: current.y - event.deltaY,
      }));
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
      vx: view.x,
      vy: view.y,
    };
    event.currentTarget.setPointerCapture(event.pointerId);
    setDragging(true);
  }

  function onPointerMove(event) {
    const drag = dragRef.current;
    if (!drag || drag.id !== event.pointerId) return;
    setView((current) => ({
      ...current,
      x: drag.vx + (event.clientX - drag.x),
      y: drag.vy + (event.clientY - drag.y),
    }));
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
    if (perspective !== "type") return picture;
    const spot = typeLayout.positions.get(picture.id);
    return spot ? { ...picture, x: spot.x, y: spot.y } : picture;
  }

  return (
    <div className="free-scroll">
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
        </div>
      </header>

      <div
        ref={stageRef}
        className={`scroll-stage${dragging ? " is-dragging" : ""}`}
        onPointerDown={onPointerDown}
        onPointerMove={onPointerMove}
        onPointerUp={endDrag}
        onPointerCancel={endDrag}
      >
        <div
          className="scroll-world"
          style={{
            transform: `translate(${view.x}px, ${view.y}px) scale(${view.scale})`,
          }}
        >
          <div className={`constellation-layer${perspective === "theme" ? " is-on" : ""}`}>
          {technologyCollage.marks.map((mark) => (
            <ThemeMark key={mark.id} mark={mark} />
          ))}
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
          {plantingCollage.marks.map((mark) => (
            <PlantingMark key={mark.id} mark={mark} />
          ))}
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
          {communityCollage.marks.map((mark) => (
            <ThemeMark key={mark.id} mark={mark} />
          ))}
          <p
            className="collage-caption collage-caption-community"
            style={{
              left: communityCollage.caption.x,
              top: communityCollage.caption.y,
              width: communityCollage.caption.w,
              height: communityCollage.caption.h,
            }}
          >
            <span>{communityCollage.theme.name}</span>
            {communityCollage.theme.description}
          </p>
          {languageCollage.marks.map((mark) => (
            <ThemeMark key={mark.id} mark={mark} />
          ))}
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
          {historyCollage.marks.map((mark) => (
            <ThemeMark key={mark.id} mark={mark} />
          ))}
          <p
            className="collage-caption collage-caption-history"
            style={{
              left: historyCollage.caption.x,
              top: historyCollage.caption.y,
              width: historyCollage.caption.w,
              height: historyCollage.caption.h,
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
          {communityCollage.items.map((picture) => (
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
          {historyCollage.items.map((picture) => (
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

      <ul className="scroll-ui scroll-legend" aria-label="Content types">
        <li>
          <i data-kind="book" />
          Books
        </li>
        <li>
          <i data-kind="workshop" />
          Workshops
        </li>
        <li>
          <i data-kind="event" />
          Events & Activities
        </li>
      </ul>

      {selected && (
        <div className="scroll-detail" onClick={() => setSelected(null)}>
          <div
            className="scroll-sheet"
            role="dialog"
            aria-modal="true"
            aria-labelledby="scroll-detail-title"
            onClick={(event) => event.stopPropagation()}
          >
            <img src={selected.image} alt="" />
            <div className="scroll-sheet-body">
              <p className="scroll-type">
                {selected.contentType ? KIND_LABEL[selected.contentType] : selected.type}
                {selected.sample ? " · Sample" : ""}
              </p>
              <h2 id="scroll-detail-title">{selected.title}</h2>
              <p>{selected.detail}</p>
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
