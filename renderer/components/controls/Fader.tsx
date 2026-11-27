import { useRef } from "react";
import { clampMonitorLevel } from "../../../src/engine/monitorMix";

/**
 * A thin vertical fader (ADR 0007, #34). Drag or click anywhere on the track
 * to set the level; arrow keys nudge by 5%, Page Up/Down by 20%, Home/End
 * jump to the ends. Every value goes through `clampMonitorLevel` before it
 * reaches `onChange`.
 */
export function Fader({
  label,
  level,
  onChange,
  variant = "track",
  muted = false,
}: {
  label: string;
  level: number;
  onChange: (level: number) => void;
  variant?: "track" | "guide" | "master";
  muted?: boolean;
}) {
  const trackRef = useRef<HTMLDivElement>(null);
  const draggingPointer = useRef<number | null>(null);

  function setFromY(clientY: number) {
    const el = trackRef.current;
    if (!el) return;
    const rect = el.getBoundingClientRect();
    onChange(clampMonitorLevel(1 - (clientY - rect.top) / rect.height));
  }

  const pct = clampMonitorLevel(level) * 100;

  return (
    <div
      ref={trackRef}
      role="slider"
      tabIndex={0}
      aria-label={`Monitor Mix level for ${label}`}
      aria-orientation="vertical"
      aria-valuemin={0}
      aria-valuemax={100}
      aria-valuenow={Math.round(pct)}
      aria-valuetext={`${Math.round(pct)}%`}
      className={`fader fader--${variant}${muted ? " fader--muted" : ""}`}
      onPointerDown={(e) => {
        if (e.button !== 0) return;
        draggingPointer.current = e.pointerId;
        e.currentTarget.setPointerCapture(e.pointerId);
        setFromY(e.clientY);
      }}
      onPointerMove={(e) => {
        if (draggingPointer.current === e.pointerId) setFromY(e.clientY);
      }}
      onPointerUp={() => (draggingPointer.current = null)}
      onPointerCancel={() => (draggingPointer.current = null)}
      onKeyDown={(e) => {
        const steps: Record<string, number> = {
          ArrowUp: 0.05,
          ArrowRight: 0.05,
          ArrowDown: -0.05,
          ArrowLeft: -0.05,
          PageUp: 0.2,
          PageDown: -0.2,
        };
        if (e.key in steps) onChange(clampMonitorLevel(level + steps[e.key]));
        else if (e.key === "Home") onChange(0);
        else if (e.key === "End") onChange(1);
        else return;
        e.preventDefault();
      }}
    >
      <div className="fader__fill" style={{ height: `${pct}%` }} />
      <div className="fader__handle" style={{ bottom: `calc(${pct}% - 7px)` }} />
    </div>
  );
}
