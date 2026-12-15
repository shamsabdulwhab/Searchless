import { useEffect, useLayoutEffect, useRef, useState } from "react";
import type { MouseEvent as ReactMouseEvent, PointerEvent as ReactPointerEvent, WheelEvent as ReactWheelEvent } from "react";
import type { CanvasFrame, CanvasLimits, CanvasView } from "../types.ts";

const REST = { scale: 1, x: 0, y: 0 };

function clampNumber(value: number, min: number, max: number) {
  return Math.min(max, Math.max(min, value));
}

function wheelDelta(event: WheelEvent | ReactWheelEvent) {
  let delta = event.deltaY;
  if (event.deltaMode === 1) delta *= 100;
  else if (event.deltaMode === 2) delta *= 800;
  return delta;
}

function zoomFactor(delta: number, step: number) {
  const raw = Math.exp(-delta * step);
  const cap = 1.65;
  return Math.min(cap, Math.max(1 / cap, raw));
}

function transformOf(view: CanvasView) {
  return `translate3d(${view.x}px, ${view.y}px, 0) scale(${view.scale})`;
}

export function clampCanvasView(view: CanvasView, frame: CanvasFrame, limits: CanvasLimits) {
  const scale = clampNumber(view.scale, limits.min, limits.max);
  const visualW = frame.cw * scale;
  const visualH = frame.ch * scale;
  return {
    scale,
    x: clampNumber(view.x, Math.min(0, frame.w - visualW), Math.max(0, frame.w - visualW)),
    y: clampNumber(view.y, Math.min(0, frame.h - visualH), Math.max(0, frame.h - visualH)),
  };
}

export function zoomCanvasAt(view: CanvasView, frame: CanvasFrame, limits: CanvasLimits, px: number, py: number, nextScale: number) {
  const scale = clampNumber(nextScale, limits.min, limits.max);
  const ratio = view.scale ? scale / view.scale : 1;
  return clampCanvasView(
    {
      scale,
      x: px - (px - view.x) * ratio,
      y: py - (py - view.y) * ratio,
    },
    frame,
    limits
  );
}

export function useCanvasZoom({ min = 0.5, max = 4, step = 0.012, buttonFactor = 1.65 } = {}) {
  const rootRef = useRef<HTMLDivElement>(null);
  const viewportRef = useRef<HTMLDivElement>(null);
  const contentRef = useRef<HTMLDivElement>(null);
  const limitsRef = useRef({ min, max, step, buttonFactor });
  const frameRef = useRef<CanvasFrame>({ w: 0, h: 0, cw: 0, ch: 0 });
  const viewRef = useRef<CanvasView>(REST);
  const pointerRef = useRef<{ x: number; y: number } | null>(null);
  const dragRef = useRef<{ id: number; x: number; y: number; ox: number; oy: number; moved: boolean; panning?: boolean } | null>(null);
  const suppressClick = useRef(false);
  const paintFrame = useRef(0);
  const publishTimer = useRef(0);
  const [view, setView] = useState(REST);
  const [frame, setFrame] = useState(frameRef.current);
  const [smooth, setSmooth] = useState(false);
  const [dragging, setDragging] = useState(false);

  limitsRef.current = { min, max, step, buttonFactor };

  const paint = () => {
    const node = contentRef.current;
    if (!node) return;
    node.style.transform = transformOf(viewRef.current);
  };

  const schedulePaint = () => {
    if (paintFrame.current) return;
    paintFrame.current = requestAnimationFrame(() => {
      paintFrame.current = 0;
      paint();
    });
  };

  const publish = () => {
    window.clearTimeout(publishTimer.current);
    publishTimer.current = window.setTimeout(() => {
      const next = viewRef.current;
      setView((current) => (current.x === next.x && current.y === next.y && current.scale === next.scale ? current : { ...next }));
    }, 80);
  };

  const write = (next: CanvasView, animated: boolean) => {
    viewRef.current = next;
    const node = contentRef.current;
    if (node) node.style.transition = animated ? "transform 0.12s cubic-bezier(0.22, 1, 0.36, 1)" : "none";
    setSmooth(animated);
    schedulePaint();
    publish();
  };

  const commit = (next: CanvasView | ((current: CanvasView) => CanvasView), animated: boolean) => {
    const resolved = typeof next === "function" ? next(viewRef.current) : next;
    write(resolved, animated);
  };

  useEffect(
    () => () => {
      cancelAnimationFrame(paintFrame.current);
      window.clearTimeout(publishTimer.current);
    },
    []
  );

  useLayoutEffect(() => {
    paint();
  });

  useEffect(() => {
    const viewport = viewportRef.current;
    const content = contentRef.current;
    if (!viewport || !content) return undefined;
    const measure = () => {
      const next = {
        w: viewport.clientWidth,
        h: viewport.clientHeight,
        cw: content.offsetWidth,
        ch: content.offsetHeight,
      };
      frameRef.current = next;
      setFrame((current) =>
        current.w === next.w && current.h === next.h && current.cw === next.cw && current.ch === next.ch ? current : next
      );
    };
    measure();
    const observer = new ResizeObserver(measure);
    observer.observe(viewport);
    observer.observe(content);
    return () => observer.disconnect();
  }, []);

  useEffect(() => {
    const next = clampCanvasView(viewRef.current, frame, limitsRef.current);
    const current = viewRef.current;
    if (
      Math.abs(next.scale - current.scale) < 0.0001 &&
      Math.abs(next.x - current.x) < 1 &&
      Math.abs(next.y - current.y) < 1
    ) {
      return;
    }
    commit(next, false);
  }, [frame]);

  useEffect(() => {
    const root = rootRef.current;
    const viewport = viewportRef.current;
    if (!root || !viewport) return undefined;
    const onWheel = (event: WheelEvent) => {
      if (event.target instanceof Element && event.target.closest("[data-zoom-ignore]")) return;
      event.preventDefault();
      const bounds = viewport.getBoundingClientRect();
      const px = event.clientX - bounds.left;
      const py = event.clientY - bounds.top;
      pointerRef.current = { x: px, y: py };
      if (event.ctrlKey || event.metaKey) {
        const factor = zoomFactor(wheelDelta(event), limitsRef.current.step);
        commit(
          (current) => zoomCanvasAt(current, frameRef.current, limitsRef.current, px, py, current.scale * factor),
          false
        );
        return;
      }
      const delta = Math.abs(event.deltaX) > Math.abs(event.deltaY) ? event.deltaX : event.deltaY;
      if (!delta) return;
      commit((current) => clampCanvasView({ ...current, x: current.x - delta }, frameRef.current, limitsRef.current), false);
    };
    root.addEventListener("wheel", onWheel, { passive: false });
    return () => root.removeEventListener("wheel", onWheel);
  }, []);

  const pointInViewport = () => {
    const viewport = viewportRef.current;
    if (!viewport) return { x: 0, y: 0 };
    if (pointerRef.current) return pointerRef.current;
    return { x: viewport.clientWidth / 2, y: viewport.clientHeight / 2 };
  };

  const zoomBy = (factor: number) => {
    const point = pointInViewport();
    commit(
      (current) => zoomCanvasAt(current, frameRef.current, limitsRef.current, point.x, point.y, current.scale * factor),
      true
    );
  };

  const reset = () => commit(REST, true);

  const focusContent = (contentX: number, contentWidth = 0) => {
    const viewport = viewportRef.current;
    const viewWidth = viewport ? viewport.clientWidth : 0;
    commit((current) => {
      const x = viewWidth / 2 - (contentX + contentWidth / 2) * current.scale;
      return clampCanvasView({ ...current, x }, frameRef.current, limitsRef.current);
    }, true);
  };

  const setScroll = (value: number) => {
    commit((current) => clampCanvasView({ ...current, x: -value }, frameRef.current, limitsRef.current), false);
  };

  const onPointerDown = (event: ReactPointerEvent<HTMLDivElement>) => {
    if (event.button !== 0 || viewRef.current.scale === 1) return;
    if (event.target instanceof Element && event.target.closest("[data-zoom-ignore]")) return;
    dragRef.current = {
      id: event.pointerId,
      x: event.clientX,
      y: event.clientY,
      ox: viewRef.current.x,
      oy: viewRef.current.y,
      moved: false,
    };
    event.currentTarget.setPointerCapture(event.pointerId);
  };

  const onPointerMove = (event: ReactPointerEvent<HTMLDivElement>) => {
    const viewport = viewportRef.current;
    if (viewport) {
      const bounds = viewport.getBoundingClientRect();
      pointerRef.current = { x: event.clientX - bounds.left, y: event.clientY - bounds.top };
    }
    const drag = dragRef.current;
    if (!drag || drag.id !== event.pointerId) return;
    const dx = event.clientX - drag.x;
    const dy = event.clientY - drag.y;
    if (!drag.moved && Math.hypot(dx, dy) < 5) return;
    drag.moved = true;
    if (!drag.panning) {
      drag.panning = true;
      setDragging(true);
    }
    write(clampCanvasView({ ...viewRef.current, x: drag.ox + dx, y: drag.oy + dy }, frameRef.current, limitsRef.current), false);
  };

  const endDrag = (event: ReactPointerEvent<HTMLDivElement>) => {
    const drag = dragRef.current;
    if (!drag || drag.id !== event.pointerId) return;
    if (drag.moved) suppressClick.current = true;
    dragRef.current = null;
    setDragging(false);
  };

  const onClickCapture = (event: ReactMouseEvent<HTMLDivElement>) => {
    if (!suppressClick.current) return;
    suppressClick.current = false;
    event.preventDefault();
    event.stopPropagation();
  };

  const span = Math.max(0, frame.cw * view.scale - frame.w);

  return {
    rootRef,
    viewportRef,
    contentRef,
    view,
    smooth,
    dragging,
    atMin: view.scale <= min + 0.001,
    atMax: view.scale >= max - 0.001,
    atOverview: view.scale === 1 && view.x === 0 && view.y === 0,
    contentStyle: undefined,
    scroll: { value: clampNumber(-view.x, 0, span), max: span, set: setScroll },
    zoomIn: () => zoomBy(buttonFactor),
    zoomOut: () => zoomBy(1 / buttonFactor),
    reset,
    focusContent,
    viewportProps: { onPointerDown, onPointerMove, onPointerUp: endDrag, onPointerCancel: endDrag, onClickCapture },
  };
}

export function CanvasZoomControls({ onZoomIn, onZoomOut, onReset, atMin, atMax, atOverview }: { onZoomIn: () => void; onZoomOut: () => void; onReset: () => void; atMin: boolean; atMax: boolean; atOverview: boolean }) {
  return (
    <div className="canvas-zoom scroll-ui" data-zoom-ignore role="group" aria-label="Zoom">
      <button type="button" onClick={onZoomIn} disabled={atMax} aria-label="Zoom in">
        +
      </button>
      <button type="button" onClick={onZoomOut} disabled={atMin} aria-label="Zoom out">
        −
      </button>
      <button type="button" onClick={onReset} disabled={atOverview} aria-label="Reset view">
        <svg viewBox="0 0 16 16" aria-hidden="true">
          <path d="M13 8a5 5 0 1 1-1.4-3.4" fill="none" stroke="currentColor" strokeWidth="1.4" strokeLinecap="round" />
          <path d="M12.8 2.6v3.1H9.7" fill="none" stroke="currentColor" strokeWidth="1.4" strokeLinecap="round" strokeLinejoin="round" />
        </svg>
      </button>
    </div>
  );
}
