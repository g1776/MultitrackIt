import { AudioDevicesPanel } from "./AudioDevicesPanel";
import { ArrowLeft, Camera, CameraOff, Circle, CopyPlus, Headphones, Mic, Music, Pause, Play, Save, Square } from "lucide-react";
import { useProjectStore } from "../store/useProjectStore";
import { useTransportStore } from "../store/useTransportStore";
import { CountIn } from "./CountIn";
import { confirmLeaveProject } from "../menu/unsavedChanges";
import { DoubleClickName } from "./controls/DoubleClickName";
import { Popover } from "./controls/Popover";
import { ProjectTempo } from "./ProjectTempo";
import { MetronomeToggle } from "./MetronomeToggle";
import { MonitorMixPanel } from "./MonitorMixPanel";
import { GuideSection } from "./GuideSection";
import { Timecode } from "./Timecode";
import { ReturnToStartIcon } from "./controls/ReturnToStartIcon";

/**
 * The thin top bar: Project title (with its read-only tempo and meter) and
 * save on the left, the Metronome toggle and the
 * Monitor Mix / backing track popovers in the middle, transport (arm,
 * record, play all) on the right. Diagnostics is not reachable from here
 * (ADR 0007, #36) — it lives on the home screen, which the back button
 * returns to.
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

  const isRecording = useTransportStore((s) => s.isRecording);
  const leadInPhase = useTransportStore((s) => s.leadInPhase);
  const isPlaying = useTransportStore((s) => s.isPlaying);
  const isArmed = useTransportStore((s) => s.isArmed);
  const recordingTrackId = useTransportStore((s) => s.recordingTrackId);
  const recordToggle = useTransportStore((s) => s.recordToggle);
  const playToggle = useTransportStore((s) => s.playToggle);
  const armToggle = useTransportStore((s) => s.armToggle);
  const seek = useTransportStore((s) => s.seek);
  const stop = useTransportStore((s) => s.stop);
  // Paused (or placed by hand) somewhere other than where the run began.
  const awayFromRunStart = useTransportStore((s) => s.cursorMs !== s.runStartMs);

  const busy = leadInPhase !== null || isRecording || isPlaying;
  const recordingNewTrack = isRecording && recordingTrackId === undefined;

  async function leaveProject() {
    if (await confirmLeaveProject()) await closeProject();
  }

  return (
    <header className="topbar">
      <div className="topbar__group topbar__group--title">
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
        <DoubleClickName name={projectName} onRename={renameProject} className="topbar__name" />
        <ProjectTempo />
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

      <div className="topbar__group topbar__group--center">
        <MetronomeToggle />
        <Popover
          label="Audio and video devices"
          title="Microphone, camera and speaker — with a quick test"
          trigger={
            <>
              <Mic size={14} aria-hidden /> Devices
            </>
          }
          width={340}
        >
          <AudioDevicesPanel />
        </Popover>
        <Popover
          label="Monitor Mix"
          title="Monitor Mix — what you hear while recording"
          trigger={
            <>
              <Headphones size={14} aria-hidden /> Mix
            </>
          }
          width={440}
        >
          <MonitorMixPanel />
        </Popover>
        <Popover
          label="Backing track"
          trigger={
            <>
              <Music size={14} aria-hidden /> Backing
            </>
          }
          width={320}
        >
          <GuideSection />
        </Popover>
      </div>

      <div className="topbar__group topbar__group--transport">
        <CountIn />
        <Timecode />
        <div className="transport" role="group" aria-label="Transport">
          <button
            type="button"
            className="transport__btn"
            onClick={() => void armToggle()}
            disabled={leadInPhase !== null || isRecording}
            aria-pressed={isArmed}
            aria-label={isArmed ? "Disarm" : "Arm"}
            title={isArmed ? "Release the camera & mic" : "Arm — open the camera & mic now, so recording starts sooner"}
          >
            {isArmed ? <CameraOff size={15} aria-hidden /> : <Camera size={15} aria-hidden />}
            {isArmed && <span className="armed-dot is-recording" aria-hidden />}
          </button>
          <button
            type="button"
            className={`transport__btn transport__btn--record${recordingNewTrack ? " is-recording" : ""}`}
            onClick={() => void recordToggle(undefined)}
            disabled={leadInPhase !== null || isPlaying || (isRecording && recordingTrackId !== undefined)}
            aria-label={recordingNewTrack ? "Stop recording" : "Record a new Track"}
            title={recordingNewTrack ? "Stop" : "Record a new Track"}
          >
            {recordingNewTrack ? <Square size={13} aria-hidden fill="currentColor" /> : <Circle size={14} aria-hidden fill="currentColor" />}
          </button>
          {hasAnyRecordedTake && (
            <button
              type="button"
              className="transport__btn"
              onClick={() => void seek(0)}
              disabled={isRecording || leadInPhase !== null}
              aria-label="Return to start"
              title="Return to start"
            >
              <ReturnToStartIcon size={15} />
            </button>
          )}
          {hasAnyRecordedTake && (
            <button
              type="button"
              className="transport__btn"
              onClick={() => void stop()}
              disabled={isRecording || leadInPhase !== null || (!isPlaying && !awayFromRunStart)}
              aria-label="Stop"
              title="Stop — back to where you started (Enter)"
            >
              <Square size={13} aria-hidden fill="currentColor" />
            </button>
          )}
          {hasAnyRecordedTake && (
            <button
              type="button"
              className="transport__btn transport__btn--play"
              onClick={() => void playToggle()}
              disabled={isRecording || leadInPhase !== null}
              aria-label={isPlaying ? "Pause" : "Play all"}
              title={isPlaying ? "Pause (Space)" : "Play all (Space)"}
            >
              {isPlaying ? <Pause size={14} aria-hidden fill="currentColor" /> : <Play size={14} aria-hidden fill="currentColor" />}
            </button>
          )}
        </div>
      </div>
    </header>
  );
}
