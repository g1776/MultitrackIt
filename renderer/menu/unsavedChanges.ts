import { useProjectStore } from "../store/useProjectStore";
import { useTransportStore } from "../store/useTransportStore";

/** Mirrors `UnsavedChangesChoice` in `electron/ipcTypes.ts` (the renderer can't import across that rootDir). */
type UnsavedChangesChoice = "save" | "discard" | "cancel";

interface AppWindowBridge {
  setDirty(dirty: boolean): void;
  askUnsavedChanges(projectName: string): Promise<UnsavedChangesChoice>;
  onCloseRequested(listener: () => void): () => void;
  confirmClose(): void;
}

declare global {
  interface Window {
    /** Present only under Electron (see `electron/preload.ts`); absent in a plain browser. */
    appWindow?: AppWindowBridge;
  }
}

/** True while a lead-in, recording, or playback is running — nothing should swap the Project out from under it. */
export function isTransportBusy(): boolean {
  const { isRecording, isPlaying, leadInPhase } = useTransportStore.getState();
  return isRecording || isPlaying || leadInPhase !== null;
}

/** Asks Save / Don't Save / Cancel — natively under Electron, with a plain confirm (no Save) in a browser. */
function askUnsavedChanges(projectName: string): Promise<UnsavedChangesChoice> {
  if (window.appWindow) return window.appWindow.askUnsavedChanges(projectName);
  return Promise.resolve(
    window.confirm(`Discard unsaved changes to "${projectName}"?`) ? "discard" : "cancel"
  );
}

/**
 * Settles the open Project's unsaved changes before it's left or the window
 * closes: nothing to ask when there are none; otherwise Save (and go only if
 * the save succeeded), Don't Save, or Cancel. Resolves true if it's safe to
 * go ahead.
 */
export async function resolveUnsavedChanges(): Promise<boolean> {
  const { project, isDirty } = useProjectStore.getState();
  if (!project || !isDirty) return true;
  switch (await askUnsavedChanges(project.name)) {
    case "discard":
      return true;
    case "cancel":
      return false;
    case "save":
      await useProjectStore.getState().saveProject();
      // A failed save has already surfaced its error; stay so nothing is lost.
      return !useProjectStore.getState().isDirty && useProjectStore.getState().error === null;
  }
}

/**
 * Before leaving the open Project for another (or the home screen). Refuses
 * outright while recording or playing, then settles unsaved changes.
 */
export async function confirmLeaveProject(): Promise<boolean> {
  if (!useProjectStore.getState().project) return true;
  if (isTransportBusy()) return false;
  return resolveUnsavedChanges();
}

/**
 * Closing the window. Unlike leaving a Project, this can't simply refuse
 * while busy, so a recording in progress is stopped first — keeping its
 * Take, which then counts as an unsaved change like any other.
 */
async function handleCloseRequested(): Promise<void> {
  const transport = useTransportStore.getState();
  if (transport.isRecording) await transport.recordToggle(undefined);
  else if (transport.isPlaying) await transport.playToggle();
  if (await resolveUnsavedChanges()) window.appWindow?.confirmClose();
}

/**
 * Keeps the main process told whether there's anything to lose, and answers
 * its close requests. A no-op outside Electron. Returns an unsubscribe function.
 */
export function subscribeToWindowClose(): () => void {
  const bridge = window.appWindow;
  if (!bridge) return () => undefined;
  bridge.setDirty(useProjectStore.getState().isDirty);
  const unsubscribeDirty = useProjectStore.subscribe((state, previous) => {
    if (state.isDirty !== previous.isDirty) bridge.setDirty(state.isDirty);
  });
  const unsubscribeClose = bridge.onCloseRequested(() => void handleCloseRequested());
  return () => {
    unsubscribeDirty();
    unsubscribeClose();
  };
}
