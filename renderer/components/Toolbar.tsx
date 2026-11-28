import { ArrowLeft, Camera, CameraOff, Circle, CopyPlus, Play, Save, Square } from "lucide-react";
import { useProjectStore } from "../store/useProjectStore";
import { useTransportStore } from "../store/useTransportStore";
import { CountIn } from "./CountIn";
import { confirmLeaveProject } from "../menu/unsavedChanges";
import { TrackNameInput } from "./controls/TrackNameInput";

/**
 * The open Project's name and transport: save, arm, record a new Track, and
 * play. Diagnostics is no longer reachable from here (ADR 0007, #36) — it
 * lives on the home screen, which the back button returns to.
 */
export function Toolbar({
  projectName,
  hasAnyRecordedTake,
}: {
  projectName: string;
  hasAnyRecordedTake: boolean;
}) {
  const saveProject = useProjectStore((s) => s.saveProject);
  const closeProject = useProjectStore((s) => s.closeProject);
  const isSaving = useProjectStore((s) => s.isSaving);
  const isDirty = useProjectStore((s) => s.isDirty);
  const renameProject = useProjectStore((s) => s.renameProject);
  const saveProjectAs = useProjectStore((s) => s.saveProjectAs);
  const trackCount = useProjectStore((s) => s.project?.tracks.length ?? 0);

  const isRecording = useTransportStore((s) => s.isRecording);
  const leadInPhase = useTransportStore((s) => s.leadInPhase);
  const isPlaying = useTransportStore((s) => s.isPlaying);
  const isArmed = useTransportStore((s) => s.isArmed);
  const recordingTrackId = useTransportStore((s) => s.recordingTrackId);
  const recordToggle = useTransportStore((s) => s.recordToggle);
  const playToggle = useTransportStore((s) => s.playToggle);
  const armToggle = useTransportStore((s) => s.armToggle);

  const busy = leadInPhase !== null || isRecording || isPlaying;
  const recordingNewTrack = isRecording && recordingTrackId === undefined;

  async function leaveProject() {
    if (await confirmLeaveProject()) await closeProject();
  }

  return (
    <section className="card">
      <div className="toolbar__header">
        <button
          type="button"
          className="btn--quiet btn--sm"
          onClick={() => void leaveProject()}
          disabled={busy}
          aria-label="Back to Projects"
          title="Back to Projects"
        >
          <ArrowLeft size={16} aria-hidden />
        </button>
        {/* Click to rename; saved with the next Save, like any other change. */}
        <TrackNameInput name={projectName} onRename={renameProject} className="toolbar__name" />
        <button
          type="button"
          className="btn--sm"
          onClick={() => void saveProject()}
          disabled={isSaving}
          title={isDirty ? "Unsaved changes — Save (Ctrl+S)" : "Save (Ctrl+S)"}
        >
          <Save size={14} aria-hidden />
          {isSaving ? "Saving…" : "Save"}
          {isDirty && !isSaving && <span className="unsaved-dot" aria-label="unsaved changes" />}
        </button>
        <button
          type="button"
          className="btn--quiet btn--sm"
          onClick={() => void saveProjectAs()}
          disabled={isSaving}
          aria-label="Save As"
          title="Save a copy as… (Ctrl+Shift+S)"
        >
          <CopyPlus size={14} aria-hidden />
        </button>
      </div>

      <div className="toolbar__transport">
        <button
          type="button"
          onClick={() => void armToggle()}
          disabled={leadInPhase !== null || isRecording}
          aria-pressed={isArmed}
          title={isArmed ? "Release the camera & mic" : "Open the camera & mic now, so recording starts sooner"}
        >
          {isArmed ? (
            <>
              <span className="armed-dot is-recording" aria-hidden />
              <CameraOff size={16} aria-hidden /> Disarm
            </>
          ) : (
            <>
              <Camera size={16} aria-hidden /> Arm
            </>
          )}
        </button>
        <button
          type="button"
          className={`btn--record${recordingNewTrack ? " is-recording" : ""}`}
          onClick={() => void recordToggle(undefined)}
          disabled={leadInPhase !== null || isPlaying || (isRecording && recordingTrackId !== undefined)}
        >
          {recordingNewTrack ? <Square size={14} aria-hidden fill="currentColor" /> : <Circle size={14} aria-hidden fill="currentColor" />}
          {recordingNewTrack ? "Stop" : "Record new Track"}
        </button>
        {hasAnyRecordedTake && (
          <button
            type="button"
            className="btn--primary"
            onClick={() => void playToggle()}
            disabled={isRecording || leadInPhase !== null}
          >
            {isPlaying ? <Square size={14} aria-hidden fill="currentColor" /> : <Play size={14} aria-hidden fill="currentColor" />}
            {isPlaying ? "Stop" : "Play all"}
          </button>
        )}
      </div>

      <CountIn />

      {isRecording && trackCount > 1 && (
        <p className="hint">Monitoring {trackCount - 1} previously recorded Track(s) in sync while you record.</p>
      )}
    </section>
  );
}
