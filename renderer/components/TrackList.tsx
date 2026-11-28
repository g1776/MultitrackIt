import { useEffect, useRef, useState, type PointerEvent } from "react";
import type { Track } from "../../src/engine/types";
import { useProjectStore } from "../store/useProjectStore";
import { TrackCard } from "./TrackCard";
import { loadTakeWaveform } from "./useTakeWaveform";
import { useTransportStore } from "../store/useTransportStore";
import { setScrubMs, usePlayClock } from "./usePlayClock";
import { beatMs, rulerDensity, snapToBeat } from "../../src/ui/timelineGrid";

const MIN_TIMELINE_MS = 5000;

/**
 * Every lane's waveform shares one time scale: the end of the latest-ending
 * selected Take (Offset included), so a Take that starts late or runs short
 * visibly does.
 */
function useTimelineMs(tracks: Track[]): number {
  const [timelineMs, setTimelineMs] = useState(MIN_TIMELINE_MS);
  const key = tracks
    .map((t) => t.takes.find((x) => x.id === t.selectedTakeId))
    .map((take) => (take ? `${take.mediaRef}@${take.offsetMs}` : ""))
    .join("|");

  useEffect(() => {
    let cancelled = false;
    const takes = tracks.flatMap((t) => t.takes.filter((x) => x.id === t.selectedTakeId));
    void Promise.all(
      takes.map(async (take) => {
        const w = await loadTakeWaveform(take.mediaRef);
        return w ? Math.max(0, take.offsetMs) + w.durationMs : 0;
      })
    ).then((ends) => {
      if (!cancelled) setTimelineMs(Math.max(MIN_TIMELINE_MS, ...ends));
    });
    return () => {
      cancelled = true;
    };
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [key]);

  return timelineMs;
}

/** Positions the playhead: moving while playing or recording, at the cursor otherwise. */
function usePlayhead(timelineMs: number) {
  const ref = useRef<HTMLDivElement>(null);
  const timelineRef = useRef(timelineMs);
  timelineRef.current = timelineMs;

  usePlayClock((positionMs, running) => {
    const el = ref.current;
    if (!el) return;
    // At rest the playhead only shows once the cursor has been moved.
    if (!running && positionMs === 0) {
      el.style.display = "none";
      return;
    }
    el.style.display = "block";
    el.style.left = `${Math.min(1, positionMs / timelineRef.current) * 100}%`;
  });

  return ref;
}

export function TrackList({ tracks }: { tracks: Track[] }) {
  const timelineMs = useTimelineMs(tracks);
  const tempoBpm = useProjectStore((s) => s.project?.tempoBpm ?? 100);
  const beatsPerBar = useProjectStore((s) => s.project?.beatsPerBar ?? 4);
  const playheadRef = usePlayhead(timelineMs);
  const seek = useTransportStore((s) => s.seek);
  const canSeek = useTransportStore((s) => !s.isRecording && s.leadInPhase === null);

  // The ruler's pixel width decides how much detail fits (labels, ticks).
  const scaleRef = useRef<HTMLDivElement>(null);
  const [scaleWidth, setScaleWidth] = useState(0);
  useEffect(() => {
    const el = scaleRef.current;
    if (!el) return;
    const observer = new ResizeObserver(() => setScaleWidth(el.getBoundingClientRect().width));
    observer.observe(el);
    return () => observer.disconnect();
  }, []);

  const barMs = beatsPerBar * beatMs(tempoBpm);
  const barCount = Math.floor(timelineMs / barMs) + 1;
  const bars = Array.from({ length: barCount }, (_, i) => i);
  const { labelStride, showBarTicks, showBeatTicks } = rulerDensity(scaleWidth, timelineMs, tempoBpm, beatsPerBar);

  // Dragging scrubs the playhead, snapping to beats (bar starts included);
  // Alt places it freely. Idle, the cursor follows the pointer. While
  // playing, only the readouts follow, and playback restarts once, from
  // wherever the pointer is released.
  const dragging = useRef(false);
  const lastMs = useRef(0);
  const scrubTo = (e: PointerEvent<HTMLDivElement>) => {
    const rect = e.currentTarget.getBoundingClientRect();
    const fraction = Math.min(1, Math.max(0, (e.clientX - rect.left) / rect.width));
    const raw = fraction * timelineMs;
    const ms = e.altKey ? raw : snapToBeat(raw, tempoBpm, timelineMs);
    lastMs.current = ms;
    if (useTransportStore.getState().isPlaying) setScrubMs(ms);
    else void seek(ms);
  };
  const endScrub = () => {
    if (!dragging.current) return;
    dragging.current = false;
    if (useTransportStore.getState().isPlaying) {
      setScrubMs(null);
      void seek(lastMs.current);
    }
  };

  const tick = (colour: string, spanMs: number, height: number) => ({
    image: `linear-gradient(to right, ${colour} 1px, transparent 1px)`,
    size: `${(spanMs / timelineMs) * 100}% ${height}px`,
  });
  const ticks = [
    showBarTicks && tick("var(--ink-faint)", barMs, 11),
    showBeatTicks && tick("var(--line-strong)", beatMs(tempoBpm), 5),
  ].filter((t): t is { image: string; size: string } => Boolean(t));

  return (
    <div className="timeline">
      <div className="ruler">
        <div className="ruler__head" />
        <div
          ref={scaleRef}
          className={`ruler__scale${canSeek ? " ruler__scale--seekable" : ""}`}
          title={canSeek ? "Click or drag to move the playhead — snaps to beats (hold Alt for free placement)" : undefined}
          style={{
            backgroundImage: ticks.map((t) => t.image).join(", ") || undefined,
            backgroundSize: ticks.map((t) => t.size).join(", ") || undefined,
            backgroundPosition: ticks.map(() => "0 100%").join(", ") || undefined,
            backgroundRepeat: ticks.map(() => "repeat-x").join(", ") || undefined,
          }}
          onPointerDown={(e) => {
            if (!canSeek) return;
            e.preventDefault(); // no text selection while dragging
            e.currentTarget.setPointerCapture(e.pointerId);
            dragging.current = true;
            scrubTo(e);
          }}
          onPointerMove={(e) => dragging.current && scrubTo(e)}
          onPointerUp={endScrub}
          onPointerCancel={endScrub}
        >
          {bars
            .filter((i) => i % labelStride === 0)
            .map((i) => (
              <span key={i} className="ruler__label" style={{ left: `${((i * barMs) / timelineMs) * 100}%` }}>
                {i + 1}
              </span>
            ))}
        </div>
      </div>

      <ul className="track-list" aria-label="Tracks">
        {tracks.map((t) => (
          <TrackCard key={t.id} track={t} timelineMs={timelineMs} />
        ))}
      </ul>

      {/* Bar lines and the playhead sit over the lanes' timeline column. */}
      <div className="timeline__overlay" aria-hidden>
        {showBarTicks &&
          bars.map((i) => (
            <div
              key={i}
              className={`timeline__bar-line${i % labelStride === 0 ? " timeline__bar-line--major" : ""}`}
              style={{ left: `${((i * barMs) / timelineMs) * 100}%` }}
            />
          ))}
        <div className="playhead" ref={playheadRef} />
      </div>
    </div>
  );
}
