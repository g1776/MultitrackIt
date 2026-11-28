import { useEffect, useRef, useState } from "react";
import type { Track } from "../../src/engine/types";
import { useProjectStore } from "../store/useProjectStore";
import { TrackCard } from "./TrackCard";
import { loadTakeWaveform } from "./useTakeWaveform";
import { useTransportStore } from "../store/useTransportStore";
import { usePlayClock } from "./usePlayClock";

const MIN_TIMELINE_MS = 5000;
/** At most this many bar labels on the ruler, however long the timeline. */
const MAX_BAR_LABELS = 16;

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

  const barMs = (beatsPerBar * 60000) / tempoBpm;
  const barCount = Math.floor(timelineMs / barMs) + 1;
  const labelStride = Math.max(1, Math.ceil(barCount / MAX_BAR_LABELS));
  const bars = Array.from({ length: barCount }, (_, i) => i);

  return (
    <div className="timeline">
      <div className="ruler">
        <div className="ruler__head" />
        <div
          className={`ruler__scale${canSeek ? " ruler__scale--seekable" : ""}`}
          title={canSeek ? "Click to move the playhead" : undefined}
          onPointerDown={(e) => {
            if (!canSeek) return;
            const rect = e.currentTarget.getBoundingClientRect();
            const fraction = Math.min(1, Math.max(0, (e.clientX - rect.left) / rect.width));
            void seek(fraction * timelineMs);
          }}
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
        {bars.map((i) => (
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
