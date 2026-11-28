import { useEffect, useRef, useState } from "react";
import type { Track } from "../../src/engine/types";
import { useProjectStore } from "../store/useProjectStore";
import { useTransportStore } from "../store/useTransportStore";
import { playbackAdapter } from "../store/engine";
import { TrackCard } from "./TrackCard";
import { loadTakeWaveform } from "./useTakeWaveform";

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

/**
 * Moves the playhead element while playing or recording. Driven by the
 * playback AudioContext's clock from the moment the transport flips, so it is
 * a UI readout (accurate to the frame the store updates in), not something
 * anything is scheduled from. Writes the element's style directly rather than
 * re-rendering 60 times a second.
 */
function usePlayhead(timelineMs: number) {
  const ref = useRef<HTMLDivElement>(null);
  const timelineRef = useRef(timelineMs);
  timelineRef.current = timelineMs;
  const active = useTransportStore((s) => s.isPlaying || s.isRecording);

  useEffect(() => {
    const el = ref.current;
    if (!el) return;
    if (!active) {
      el.style.display = "none";
      return;
    }
    const ctx = playbackAdapter.getAudioContext();
    const startedAt = ctx.currentTime;
    let frame = 0;
    const tick = () => {
      const fraction = ((ctx.currentTime - startedAt) * 1000) / timelineRef.current;
      el.style.display = "block";
      el.style.left = `${Math.min(1, Math.max(0, fraction)) * 100}%`;
      frame = requestAnimationFrame(tick);
    };
    tick();
    return () => cancelAnimationFrame(frame);
  }, [active]);

  return ref;
}

export function TrackList({ tracks }: { tracks: Track[] }) {
  const timelineMs = useTimelineMs(tracks);
  const tempoBpm = useProjectStore((s) => s.project?.tempoBpm ?? 100);
  const beatsPerBar = useProjectStore((s) => s.project?.beatsPerBar ?? 4);
  const playheadRef = usePlayhead(timelineMs);

  const barMs = (beatsPerBar * 60000) / tempoBpm;
  const barCount = Math.floor(timelineMs / barMs) + 1;
  const labelStride = Math.max(1, Math.ceil(barCount / MAX_BAR_LABELS));
  const bars = Array.from({ length: barCount }, (_, i) => i);

  return (
    <div className="timeline">
      <div className="ruler">
        <div className="ruler__head" />
        <div className="ruler__scale">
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
