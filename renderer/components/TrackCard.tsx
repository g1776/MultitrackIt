import { Circle, Square, Video } from "lucide-react";
import type { Track } from "../../src/engine/types";
import { useProjectStore } from "../store/useProjectStore";
import { useTransportStore } from "../store/useTransportStore";
import { TrackNameInput } from "./controls/TrackNameInput";
import { TakeOffsetInput } from "./controls/TakeOffsetInput";
import { useTakeThumbnail } from "./useTakeThumbnail";

/**
 * One Track as a horizontal card (ADR 0007, #35): a still of the selected
 * Take on the left; name, mute/solo and record on top; the Take strip and the
 * selected Take's Offset below. Takes are chips rather than a dropdown because
 * comping between them is a frequent, core workflow. Monitor Mix level lives
 * in the Monitor Mix panel, not here.
 */
export function TrackCard({ track }: { track: Track }) {
  const renameTrack = useProjectStore((s) => s.renameTrack);
  const selectTake = useProjectStore((s) => s.selectTake);
  const setTrackMuteSolo = useProjectStore((s) => s.setTrackMuteSolo);
  const setTakeOffset = useProjectStore((s) => s.setTakeOffset);

  const isRecording = useTransportStore((s) => s.isRecording);
  const leadInPhase = useTransportStore((s) => s.leadInPhase);
  const livePreviewTrackId = useTransportStore((s) => s.livePreviewTrackId);
  const recordToggle = useTransportStore((s) => s.recordToggle);

  const selectedTake = track.takes.find((t) => t.id === track.selectedTakeId);
  const thumbnail = useTakeThumbnail(selectedTake?.mediaRef);

  // livePreviewTrackId also covers a brand-new Track recorded from the
  // toolbar, whose recordingTrackId is undefined.
  const isThisRecording = isRecording && livePreviewTrackId === track.id;
  const recordDisabled = leadInPhase !== null || (isRecording && !isThisRecording);

  const classes = [
    "track-card",
    isThisRecording && "track-card--recording is-recording",
    track.mute && "track-card--muted",
  ]
    .filter(Boolean)
    .join(" ");

  return (
    <li className={classes}>
      <div className="track-card__thumb">
        {thumbnail ? <img src={thumbnail} alt="" /> : <Video size={18} aria-hidden />}
      </div>

      <div className="track-card__body">
        <div className="track-card__header">
          <TrackNameInput
            name={track.name}
            className="track-card__name"
            onRename={(name) => renameTrack(track.id, name)}
          />
          <div className="track-card__actions">
            <button
              type="button"
              className="ms-btn"
              aria-pressed={track.mute}
              aria-label={`Mute ${track.name}`}
              title={track.mute ? "Unmute" : "Mute"}
              onClick={() => setTrackMuteSolo(track.id, { mute: !track.mute })}
            >
              M
            </button>
            <button
              type="button"
              className="ms-btn"
              aria-pressed={track.solo}
              aria-label={`Solo ${track.name}`}
              title={track.solo ? "Unsolo" : "Solo"}
              onClick={() => setTrackMuteSolo(track.id, { solo: !track.solo })}
            >
              S
            </button>
          </div>
        </div>

        <div className="track-card__footer">
          <div className="take-strip" role="group" aria-label={`Takes for ${track.name}`}>
            {track.takes.map((take, i) => (
              <button
                key={take.id}
                type="button"
                className="take-chip"
                aria-pressed={take.id === track.selectedTakeId}
                onClick={() => selectTake(track.id, take.id)}
              >
                Take {i + 1}
              </button>
            ))}
          </div>
        </div>

        <div className="track-card__meta">
          {selectedTake && (
            <TakeOffsetInput
              offsetMs={selectedTake.offsetMs}
              onChange={(offsetMs) => void setTakeOffset(selectedTake.id, offsetMs)}
            />
          )}
          <button
            type="button"
            className={`btn--sm${isThisRecording ? " btn--record" : ""}`}
            disabled={recordDisabled}
            aria-label={isThisRecording ? `Stop recording ${track.name}` : `Record a new Take on ${track.name}`}
            onClick={() => void recordToggle(track.id)}
          >
            {isThisRecording ? <Square size={12} aria-hidden /> : <Circle size={12} aria-hidden fill="var(--record)" color="var(--record)" />}
            {isThisRecording ? "Stop" : "New take"}
          </button>
        </div>
      </div>
    </li>
  );
}
