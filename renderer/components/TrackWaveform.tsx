import { useEffect, useRef } from "react";
import type { TakeWaveform } from "./useTakeWaveform";

/**
 * A Take's waveform in a lane whose full width is `timelineMs` of the
 * Project timeline, so every Track's waveform shares one time scale. The
 * Take's Offset shifts it, which makes latency correction visible.
 */
export function TrackWaveform({
  waveform,
  offsetMs,
  timelineMs,
  muted,
}: {
  waveform: TakeWaveform | null;
  offsetMs: number;
  timelineMs: number;
  muted: boolean;
}) {
  const canvasRef = useRef<HTMLCanvasElement>(null);

  useEffect(() => {
    const canvas = canvasRef.current;
    const ctx = canvas?.getContext("2d");
    if (!canvas || !ctx || !waveform) return;
    const { width, height } = canvas;
    ctx.clearRect(0, 0, width, height);
    const color = getComputedStyle(canvas).color;
    ctx.fillStyle = color;
    const n = waveform.peaks.length;
    const mid = height / 2;
    for (let i = 0; i < n; i++) {
      const x = Math.floor((i / n) * width);
      const barW = Math.max(1, Math.ceil(width / n));
      const h = Math.max(1, waveform.peaks[i] * height * 0.95);
      ctx.fillRect(x, mid - h / 2, barW, h);
    }
  }, [waveform]);

  const left = (offsetMs / timelineMs) * 100;
  const width = waveform ? (waveform.durationMs / timelineMs) * 100 : 0;

  return (
    <div className={`waveform-lane${muted ? " waveform-lane--muted" : ""}`}>
      {waveform && (
        <canvas
          ref={canvasRef}
          width={Math.max(1, Math.round(width * 10))}
          height={64}
          className="waveform-lane__canvas"
          style={{ left: `${left}%`, width: `${width}%` }}
          aria-hidden
        />
      )}
    </div>
  );
}
