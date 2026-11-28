import { useRef, useState, type KeyboardEvent, type PointerEvent, type ReactNode } from "react";

const STORAGE_KEY = "multitrackit.lanesHeight";
const MIN_HEIGHT = 96;
/** Space always left for the top bar and the video stage above the lanes. */
const RESERVED_ABOVE = 240;
const KEY_STEP = 24;

function readStored(): number | null {
  try {
    const n = Number(localStorage.getItem(STORAGE_KEY));
    return Number.isFinite(n) && n > 0 ? n : null;
  } catch {
    return null;
  }
}

function clamp(height: number): number {
  return Math.round(Math.min(Math.max(height, MIN_HEIGHT), window.innerHeight - RESERVED_ABOVE));
}

/**
 * The Track lanes' panel with a draggable divider above it. Until the user
 * drags, the panel sizes to its lanes (capped by CSS); a drag fixes its
 * height, which is remembered across sessions. The divider also responds to
 * the arrow keys and double-click (reset) so it works without a mouse.
 */
export function TracksPanel({ children }: { children: ReactNode }) {
  const [height, setHeight] = useState<number | null>(readStored);
  const panelRef = useRef<HTMLElement>(null);
  const drag = useRef<{ startY: number; startHeight: number } | null>(null);

  function persist(h: number | null) {
    try {
      if (h === null) localStorage.removeItem(STORAGE_KEY);
      else localStorage.setItem(STORAGE_KEY, String(h));
    } catch {
      // Not persisting is fine; the divider still works for this session.
    }
  }

  function onPointerDown(e: PointerEvent<HTMLDivElement>) {
    e.currentTarget.setPointerCapture(e.pointerId);
    drag.current = { startY: e.clientY, startHeight: panelRef.current?.offsetHeight ?? MIN_HEIGHT };
  }

  function onPointerMove(e: PointerEvent<HTMLDivElement>) {
    if (!drag.current) return;
    // Dragging up (smaller clientY) grows the lanes.
    setHeight(clamp(drag.current.startHeight + (drag.current.startY - e.clientY)));
  }

  function onPointerUp() {
    if (!drag.current) return;
    drag.current = null;
    persist(height);
  }

  function onKeyDown(e: KeyboardEvent<HTMLDivElement>) {
    if (e.key !== "ArrowUp" && e.key !== "ArrowDown") return;
    e.preventDefault();
    const current = panelRef.current?.offsetHeight ?? MIN_HEIGHT;
    const next = clamp(current + (e.key === "ArrowUp" ? KEY_STEP : -KEY_STEP));
    setHeight(next);
    persist(next);
  }

  return (
    <>
      <div
        className="divider"
        role="separator"
        aria-orientation="horizontal"
        aria-label="Resize Track lanes"
        tabIndex={0}
        title="Drag to resize · double-click to reset"
        onPointerDown={onPointerDown}
        onPointerMove={onPointerMove}
        onPointerUp={onPointerUp}
        onPointerCancel={onPointerUp}
        onKeyDown={onKeyDown}
        onDoubleClick={() => {
          setHeight(null);
          persist(null);
        }}
      />
      <section
        ref={panelRef}
        className="app__tracks"
        aria-label="Tracks"
        style={height === null ? undefined : { height, maxHeight: "none" }}
      >
        {children}
      </section>
    </>
  );
}
