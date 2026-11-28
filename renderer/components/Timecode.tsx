import { useEffect, useRef, useState } from "react";
import { parsePosition, toBarBeat } from "../../src/ui/timelineGrid";
import { useProjectStore } from "../store/useProjectStore";
import { useTransportStore } from "../store/useTransportStore";
import { usePlayClock } from "./usePlayClock";

function formatTime(ms: number): string {
  const totalTenths = Math.floor(ms / 100);
  const m = Math.floor(totalTenths / 600);
  const s = Math.floor((totalTenths % 600) / 10);
  return `${String(m).padStart(2, "0")}:${String(s).padStart(2, "0")}.${totalTenths % 10}`;
}

/**
 * Where the playhead is, three ways at once: bar, beat, and time (the cursor
 * when idle). Double-click to type a position — "3.2" for bar 3, beat 2, or
 * "1:23.4" for a time — and Enter jumps there, like clicking the ruler.
 * While playing, the text is written straight to the DOM each frame rather
 * than re-rendering.
 */
export function Timecode() {
  const tempoBpm = useProjectStore((s) => s.project?.tempoBpm ?? 100);
  const beatsPerBar = useProjectStore((s) => s.project?.beatsPerBar ?? 4);
  const seek = useTransportStore((s) => s.seek);
  const canSeek = useTransportStore((s) => !s.isRecording && s.leadInPhase === null);

  const barsRef = useRef<HTMLSpanElement>(null);
  const timeRef = useRef<HTMLSpanElement>(null);
  const positionRef = useRef(0);
  const meterRef = useRef({ tempoBpm, beatsPerBar });
  meterRef.current = { tempoBpm, beatsPerBar };

  const [editing, setEditing] = useState(false);
  const [draft, setDraft] = useState("");
  const [invalid, setInvalid] = useState(false);

  usePlayClock((positionMs) => {
    positionRef.current = positionMs;
    const { bar, beat } = toBarBeat(positionMs, meterRef.current.tempoBpm, meterRef.current.beatsPerBar);
    if (barsRef.current) barsRef.current.textContent = `${bar} | ${beat}`;
    if (timeRef.current) timeRef.current.textContent = formatTime(positionMs);
  });

  // The readout was rewritten from the clock while the editor was open; put
  // the current position back once it closes (the clock only ticks on change).
  useEffect(() => {
    if (editing) return;
    const { bar, beat } = toBarBeat(positionRef.current, tempoBpm, beatsPerBar);
    if (barsRef.current) barsRef.current.textContent = `${bar} | ${beat}`;
    if (timeRef.current) timeRef.current.textContent = formatTime(positionRef.current);
  }, [editing, tempoBpm, beatsPerBar]);

  function startEditing() {
    if (!canSeek) return;
    const { bar, beat } = toBarBeat(positionRef.current, tempoBpm, beatsPerBar);
    setDraft(`${bar}.${beat}`);
    setInvalid(false);
    setEditing(true);
  }

  function commit() {
    const ms = parsePosition(draft, tempoBpm, beatsPerBar);
    if (ms === null) return setInvalid(true);
    setEditing(false);
    void seek(ms);
  }

  if (editing) {
    return (
      <div className="timecode timecode--editing">
        <input
          className="timecode__input"
          value={draft}
          autoFocus
          spellCheck={false}
          aria-label="Go to position — bar.beat, or minutes:seconds"
          aria-invalid={invalid || undefined}
          title={`Bar.beat (e.g. 3.2, beats 1–${beatsPerBar}) or minutes:seconds (e.g. 1:23.4). Enter to jump, Esc to cancel.`}
          onChange={(e) => {
            setDraft(e.target.value);
            setInvalid(false);
          }}
          onFocus={(e) => e.currentTarget.select()}
          onBlur={() => setEditing(false)}
          onKeyDown={(e) => {
            if (e.key === "Enter") commit();
            if (e.key === "Escape") setEditing(false);
          }}
        />
      </div>
    );
  }

  return (
    <div
      className={`timecode${canSeek ? " timecode--editable" : ""}`}
      tabIndex={canSeek ? 0 : undefined}
      title={canSeek ? "Bar | beat and time — double-click to go to a position" : "Position"}
      aria-label="Position"
      onDoubleClick={startEditing}
      onKeyDown={(e) => e.key === "Enter" && startEditing()}
    >
      <span className="timecode__bars" ref={barsRef}>
        1 | 1
      </span>
      <span className="timecode__time" ref={timeRef}>
        00:00.0
      </span>
    </div>
  );
}
