import { useEffect, useState } from "react";
import { AudioWaveform } from "lucide-react";
import { engine } from "./store/engine";
import { useProjectStore } from "./store/useProjectStore";
import { useTransportStore } from "./store/useTransportStore";
import { ProjectPicker } from "./components/ProjectPicker";
import { Toolbar } from "./components/Toolbar";
import { TempoMetronome } from "./components/TempoMetronome";
import { MonitorMixPanel } from "./components/MonitorMixPanel";
import { GuideSection } from "./components/GuideSection";
import { TrackList } from "./components/TrackList";
import { VideoGrid } from "./components/VideoGrid";
import { EmptyState } from "./components/EmptyState";
import { Toast } from "./components/Toast";
import { SaveAsDialog } from "./components/SaveAsDialog";
import { DiagnosticsPanel } from "./components/DiagnosticsPanel";
import { subscribeToAppMenu } from "./menu/appMenu";
import { subscribeToWindowClose } from "./menu/unsavedChanges";

export function App() {
  const project = useProjectStore((s) => s.project);
  const error = useProjectStore((s) => s.error);
  const clearError = useProjectStore((s) => s.clearError);
  const refreshSavedProjects = useProjectStore((s) => s.refreshSavedProjects);
  const isDirty = useProjectStore((s) => s.isDirty);
  const isRecording = useTransportStore((s) => s.isRecording);
  const [showDiagnostics, setShowDiagnostics] = useState(false);

  useEffect(() => {
    return () => {
      if (engine.getStatus() !== "idle") void engine.stop();
    };
  }, []);

  useEffect(() => {
    void refreshSavedProjects();
  }, [refreshSavedProjects]);

  // File menu (New Project / Open Recent / Save) — Electron only.
  useEffect(() => subscribeToAppMenu(), []);

  // Asks before the window closes on unsaved changes — Electron only.
  useEffect(() => subscribeToWindowClose(), []);

  // The window title names the open Project and marks unsaved changes, as
  // desktop document apps do.
  const projectName = project?.name;
  useEffect(() => {
    document.title = projectName ? `${isDirty ? "• " : ""}${projectName} — MultitrackIt` : "MultitrackIt";
  }, [projectName, isDirty]);

  const tracks = project?.tracks ?? [];
  const hasAnyRecordedTake = tracks.some((t) => t.selectedTakeId);

  const brand = (
    <h1 className="brand">
      <AudioWaveform size={20} aria-hidden /> MultitrackIt
    </h1>
  );

  // Home and Diagnostics have no video to show, so they take the whole
  // window as one centred, scrolling page rather than a sidebar beside an
  // empty stage.
  if (showDiagnostics || !project) {
    return (
      <main className="page">
        <div className={`page__inner${showDiagnostics ? " page__inner--wide" : ""}`}>
          {brand}
          {/* The Diagnostics panel replaces the recording UI rather than
              sitting alongside it, keeping a hard boundary between the app
              and the instrument measuring it (ADR 0004). Its only door is
              on the home screen (ADR 0007) — the suite builds its own
              ephemeral Project, so it doesn't need a real one open. */}
          {showDiagnostics ? (
            <section className="card">
              <DiagnosticsPanel onClose={() => setShowDiagnostics(false)} />
            </section>
          ) : (
            <ProjectPicker onOpenDiagnostics={() => setShowDiagnostics(true)} />
          )}
        </div>
        <Toast message={error} onDismiss={clearError} />
      </main>
    );
  }

  // Two panes, both sized to the viewport: controls on the left (the only
  // thing that ever scrolls, and only when there are more Tracks than fit)
  // and the video grid on the right, sized to fit its pane so the grid is
  // always wholly visible. Keeping the grid on screen alongside the
  // transport is what makes sync problems observable while recording rather
  // than only after scrolling to find the grid.
  return (
    <main className="app">
      <aside className="app__controls">
        {brand}
        <Toolbar projectName={project.name} hasAnyRecordedTake={hasAnyRecordedTake} />
        <TempoMetronome />
        <MonitorMixPanel />
        <GuideSection />
        <TrackList tracks={tracks} />
      </aside>

      <div className="app__stage">
        {tracks.length === 0 && !isRecording ? <EmptyState /> : <VideoGrid tracks={tracks} />}
      </div>

      <SaveAsDialog />

      <Toast message={error} onDismiss={clearError} />
    </main>
  );
}
