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
import { DiagnosticsPanel } from "./components/DiagnosticsPanel";
import { subscribeToAppMenu } from "./menu/appMenu";

export function App() {
  const project = useProjectStore((s) => s.project);
  const error = useProjectStore((s) => s.error);
  const clearError = useProjectStore((s) => s.clearError);
  const refreshSavedProjects = useProjectStore((s) => s.refreshSavedProjects);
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

  const tracks = project?.tracks ?? [];
  const hasAnyRecordedTake = tracks.some((t) => t.selectedTakeId);

  // Two panes, both sized to the viewport: controls on the left (the only
  // thing that ever scrolls, and only when there are more Tracks than fit)
  // and the video grid on the right, sized to fit its pane so the grid is
  // always wholly visible. Keeping the grid on screen alongside the
  // transport is what makes sync problems observable while recording rather
  // than only after scrolling to find the grid.
  return (
    <main className="app">
      <aside className="app__controls">
        <h1 className="brand">
          <AudioWaveform size={20} aria-hidden /> MultitrackIt
        </h1>

        {/* The Diagnostics panel replaces the recording UI rather than
            sitting alongside it, keeping a hard boundary between the app and
            the instrument measuring it (ADR 0004). Its only door is on the
            home screen (ADR 0007) — the suite builds its own ephemeral
            Project, so it doesn't need a real one open. */}
        {showDiagnostics && (
          <section className="card">
            <DiagnosticsPanel onClose={() => setShowDiagnostics(false)} />
          </section>
        )}

        {!showDiagnostics && !project && <ProjectPicker onOpenDiagnostics={() => setShowDiagnostics(true)} />}

        {!showDiagnostics && project && (
          <>
            <Toolbar projectName={project.name} hasAnyRecordedTake={hasAnyRecordedTake} />
            <TempoMetronome />
            <MonitorMixPanel />
            <GuideSection />
            <TrackList tracks={tracks} />
          </>
        )}
      </aside>

      <div className="app__stage">
        {project && !showDiagnostics && tracks.length === 0 && !isRecording ? (
          <EmptyState />
        ) : (
          project && <VideoGrid tracks={tracks} />
        )}
      </div>

      <Toast message={error} onDismiss={clearError} />
    </main>
  );
}
