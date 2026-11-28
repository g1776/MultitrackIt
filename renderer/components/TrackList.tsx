import { useEffect, useState } from "react";
import type { Track } from "../../src/engine/types";
import { TrackCard } from "./TrackCard";
import { loadTakeWaveform } from "./useTakeWaveform";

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

export function TrackList({ tracks }: { tracks: Track[] }) {
  const timelineMs = useTimelineMs(tracks);
  return (
    <ul className="track-list" aria-label="Tracks">
      {tracks.map((t) => (
        <TrackCard key={t.id} track={t} timelineMs={timelineMs} />
      ))}
    </ul>
  );
}
