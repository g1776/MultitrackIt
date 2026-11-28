import { useRef } from "react";
import { usePlayClock } from "./usePlayClock";

function format(ms: number): string {
  const totalTenths = Math.floor(ms / 100);
  const m = Math.floor(totalTenths / 600);
  const s = Math.floor((totalTenths % 600) / 10);
  return `${String(m).padStart(2, "0")}:${String(s).padStart(2, "0")}.${totalTenths % 10}`;
}

/** Elapsed time since play/record began, in a monospace readout beside the transport. */
export function Timecode() {
  const ref = useRef<HTMLSpanElement>(null);
  usePlayClock((elapsedMs) => {
    if (ref.current) ref.current.textContent = format(elapsedMs ?? 0);
  });
  return (
    <span className="timecode" ref={ref} title="Elapsed time" aria-label="Elapsed time">
      00:00.0
    </span>
  );
}
