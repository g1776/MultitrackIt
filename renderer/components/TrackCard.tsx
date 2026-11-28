import { Circle, Settings2, Square, Video } from "lucide-react";
import type { Track } from "../../src/engine/types";
import { useProjectStore } from "../store/useProjectStore";
import { useTransportStore } from "../store/useTransportStore";
import { DoubleClickName } from "./controls/DoubleClickName";
import { Popover } from "./controls/Popover";
import { TakeOffsetInput } from "./controls/TakeOffsetInput";
import { useTakeThumbnail } from "./useTakeThumbnail";
import { useTakeWaveform } from "./useTakeWaveform";
import { TrackWaveform } from "./TrackWaveform";

/**
 * One Track as a DAW-style lane: thumbnail, name (double-click to rename),
 * mute/solo, a record button with the active Take's label (T1, T2… — click
 * to switch Takes), and a gear holding the advanced Offset — then the
 * Take's waveform filling the rest of the row. Monitor Mix level lives in
 * the Mix popover, not here.
 */
export function TrackCard({ track, timelineMs }: { track: Track; timelineMs: number }) {
  const renameTrack = useProjectStore((s) => s.renameTrack);
  const selectTake = useProjectStore((s) => s.selectTake);
  const setTrackMuteSolo = useProjectStore((s) => s.setTrackMuteSolo);
  const setTakeOffset = useProjectStore((s) => s.setTakeOffset);

  const isRecording = useTransportStore((s) => s.isRecording);
  const leadInPhase = useTransportStore((s) => s.leadInPhase);
  const livePreviewTrackId = useTransportStore((s) => s.livePreviewTrackId);
  const recordToggle = useTransportStore((s) => s.recordToggle);

  const selectedTake = track.takes.find((t) => t.id === track.selectedTakeId);
  const selectedIndex = track.takes.findIndex((t) => t.id === track.selectedTakeId);
  const thumbnail = useTakeThumbnail(selectedTake?.mediaRef);
  const waveform = useTakeWaveform(selectedTake?.mediaRef);

  // livePreviewTrackId also covers a brand-new Track recorded from the
  // toolbar, whose recordingTrackId is undefined.
  const isThisRecording = isRecording && livePreviewTrackId === track.id;
  const recordDisabled = leadInPhase !== null || (isRecording && !isThisRecording);

  const classes = [
    "track-card",
    isThisRecording && "track-card--recording",
    track.mute && "track-card--muted",
  ]
    .filter(Boolean)
    .join(" ");

  return (
    <li className={classes}>
      <div className="track-card__head">
      <div className="track-card__thumb">
        {thumbnail ? <img src={thumbnail} alt="" /> : <Video size={18} aria-hidden />}
      </div>

      <div className="track-card__controls">
        <DoubleClickName name={track.name} className="track-card__name" onRename={(name) => renameTrack(track.id, name)} />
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

          <button
            type="button"
            className={`track-card__rec${isThisRecording ? " is-recording" : ""}`}
            disabled={recordDisabled}
            aria-label={isThisRecording ? `Stop recording ${track.name}` : `Record a new Take on ${track.name}`}
            title={isThisRecording ? "Stop" : "Record a new Take"}
            onClick={() => void recordToggle(track.id)}
          >
            {isThisRecording ? <Square size={10} aria-hidden fill="currentColor" /> : <Circle size={10} aria-hidden fill="currentColor" />}
          </button>

          {selectedIndex >= 0 && (
            <Popover
              label={`Takes for ${track.name}`}
              title="Active Take — click to switch"
              className="take-badge"
              side="up"
              trigger={`T${selectedIndex + 1}`}
              width={120}
            >
              <ul className="take-menu">
                {track.takes.map((take, i) => (
                  <li key={take.id}>
                    <button
                      type="button"
                      className="take-menu__item"
                      aria-pressed={take.id === track.selectedTakeId}
                      onClick={() => selectTake(track.id, take.id)}
                    >
                      T{i + 1}
                    </button>
                  </li>
                ))}
              </ul>
            </Popover>
          )}

          <Popover
            label={`Advanced settings for ${track.name}`}
            title="Advanced"
            className="btn--quiet btn--sm track-card__gear"
            side="up"
            align="end"
            trigger={<Settings2 size={14} aria-hidden />}
          >
            {selectedTake ? (
              <TakeOffsetInput
                offsetMs={selectedTake.offsetMs}
                onChange={(offsetMs) => void setTakeOffset(selectedTake.id, offsetMs)}
              />
            ) : (
              <span className="hint">Nothing recorded yet.</span>
            )}
          </Popover>
        </div>
      </div>
      </div>

      <TrackWaveform
        waveform={waveform}
        offsetMs={selectedTake?.offsetMs ?? 0}
        timelineMs={timelineMs}
        muted={track.mute}
      />
    </li>
  );
}
