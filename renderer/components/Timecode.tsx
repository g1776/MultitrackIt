import { useRef } from "react";
import { usePlayClock } from "./usePlayClock";

function format(ms: number): string {
  const totalTenths = Math.floor(ms / 100);
  const m = Math.floor(totalTenths / 600);
  const s = Math.floor((totalTenths % 600) / 10);
  return `${String(m).padStart(2, "0")}:${String(s).padStart(2, "0")}.${totalTenths % 10}`;
}

/** Position on the Project timeline (the cursor when idle), in a monospace readout beside the transport. */
export function Timecode() {
  const ref = useRef<HTMLSpanElement>(null);
  usePlayClock((positionMs) => {
    if (ref.current) ref.current.textContent = format(positionMs);
  });
  return (
    <span className="timecode" ref={ref} title="Position" aria-label="Position">
      00:00.0
    </span>
  );
}
