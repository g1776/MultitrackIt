import { useRef, useState } from "react";
import { parseBpmInput, resolveBpmScrub } from "../../../src/ui/tempoControls";

/**
 * The BPM readout in the Tempo & Metronome pill. Double-click to type an
 * exact value (Enter/blur commits, Escape cancels); drag up/right for faster
 * or down/left for slower, on whichever axis has moved further. A plain
 * click changes nothing. Arrow keys step by 1 when focused.
 */
export function ScrubbableBpm({
  bpm,
  disabled,
  onChange,
}: {
  bpm: number;
  disabled?: boolean;
  onChange: (next: number) => void;
}) {
  const [editing, setEditing] = useState(false);
  const [draft, setDraft] = useState(String(bpm));
  const drag = useRef<{ x: number; y: number; bpm: number; pointerId: number } | null>(null);

  function commit() {
    const parsed = parseBpmInput(draft);
    if (parsed !== null) onChange(parsed);
    setEditing(false);
  }

  if (editing && !disabled) {
    return (
      <input
        type="number"
        className="tempo-pill__input"
        autoFocus
        value={draft}
        aria-label="Tempo in BPM"
        onChange={(e) => setDraft(e.target.value)}
        onFocus={(e) => e.target.select()}
        onBlur={commit}
        onKeyDown={(e) => {
          if (e.key === "Enter") commit();
          if (e.key === "Escape") setEditing(false);
        }}
      />
    );
  }

  return (
    <span
      role="spinbutton"
      tabIndex={disabled ? -1 : 0}
      aria-label="Tempo in BPM"
      aria-valuenow={bpm}
      aria-disabled={disabled || undefined}
      className={`tempo-pill__value${disabled ? " tempo-pill__value--disabled" : ""}`}
      title={disabled ? undefined : "Drag to change · double-click to type"}
      onDoubleClick={() => {
        if (disabled) return;
        setDraft(String(bpm));
        setEditing(true);
      }}
      onKeyDown={(e) => {
        if (disabled) return;
        if (e.key === "ArrowUp" || e.key === "ArrowRight") onChange(bpm + 1);
        else if (e.key === "ArrowDown" || e.key === "ArrowLeft") onChange(bpm - 1);
        else if (e.key === "Enter") {
          setDraft(String(bpm));
          setEditing(true);
        } else return;
        e.preventDefault();
      }}
      onPointerDown={(e) => {
        if (disabled || e.button !== 0) return;
        drag.current = { x: e.clientX, y: e.clientY, bpm, pointerId: e.pointerId };
        e.currentTarget.setPointerCapture(e.pointerId);
      }}
      onPointerMove={(e) => {
        const start = drag.current;
        if (!start || start.pointerId !== e.pointerId) return;
        const result = resolveBpmScrub(start.bpm, e.clientX - start.x, e.clientY - start.y);
        if (result.isDragging && result.bpm !== bpm) onChange(result.bpm);
      }}
      onPointerUp={() => (drag.current = null)}
      onPointerCancel={() => (drag.current = null)}
    >
      {bpm} BPM
    </span>
  );
}
