import type { Track } from "../../src/engine/types";
import { TrackCard } from "./TrackCard";

export function TrackList({ tracks }: { tracks: Track[] }) {
  // Nothing rather than a bare "Tracks" heading over an empty list — the
  // stage's empty state already invites the first recording.
  if (tracks.length === 0) return null;

  return (
    <section aria-labelledby="tracks-title">
      <h3 className="section-title" id="tracks-title">
        Tracks
      </h3>
      <ul className="track-list">
        {tracks.map((t) => (
          <TrackCard key={t.id} track={t} />
        ))}
      </ul>
    </section>
  );
}
