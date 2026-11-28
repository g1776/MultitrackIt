import { useProjectStore } from "../store/useProjectStore";
import { useTransportStore } from "../store/useTransportStore";
import type { UnsavedChangesChoice } from "./appWindow";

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
      // False when the Save dialog was cancelled or the save failed (its
      // error already surfaced): either way, stay so nothing is lost.
      return useProjectStore.getState().saveProject();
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

/** Closing the window, once the main process has asked (only while there are unsaved changes). */
async function handleCloseRequested(): Promise<void> {
  if (await settleBeforeUnload()) window.appWindow?.confirmClose();
}

/**
 * View > Reload / Force Reload with unsaved changes (the main process
 * reloads a clean window itself). Reloading throws the page — and the open
 * Project — away just as closing does, so it asks the same way.
 */
export async function reloadWindow(ignoreCache: boolean): Promise<void> {
  if (await settleBeforeUnload()) window.appWindow?.confirmReload(ignoreCache);
}

/**
 * Shared by closing and reloading: neither can refuse while busy the way
 * leaving a Project does, so a recording in progress is stopped first —
 * keeping its Take, which then counts as an unsaved change like any other.
 */
async function settleBeforeUnload(): Promise<boolean> {
  const transport = useTransportStore.getState();
  if (transport.isRecording) await transport.recordToggle(undefined);
  else if (transport.isPlaying) await transport.playToggle();
  return resolveUnsavedChanges();
}

/**
 * The backstop for an unload that didn't come through the app's own prompt
 * (a reload from DevTools, the dev server's full-page reload, a plain
 * browser's refresh): holds the page while there are unsaved changes, so
 * the browser — or, under Electron, the main process — asks first.
 */
function holdPageWhileDirty(event: BeforeUnloadEvent): void {
  if (!useProjectStore.getState().isDirty) return;
  event.preventDefault();
  // Still required by some browsers to show their prompt.
  event.returnValue = "";
}

/**
 * Guards against losing unsaved changes when the page unloads: keeps the
 * main process told whether there's anything to lose, answers its close
 * requests, and holds any other unload (`holdPageWhileDirty`). Outside
 * Electron only the last applies. Returns an unsubscribe function.
 */
export function subscribeToWindowClose(): () => void {
  window.addEventListener("beforeunload", holdPageWhileDirty);
  const bridge = window.appWindow;
  if (!bridge) return () => window.removeEventListener("beforeunload", holdPageWhileDirty);
  bridge.setDirty(useProjectStore.getState().isDirty);
  const unsubscribeDirty = useProjectStore.subscribe((state, previous) => {
    if (state.isDirty !== previous.isDirty) bridge.setDirty(state.isDirty);
  });
  const unsubscribeClose = bridge.onCloseRequested(() => void handleCloseRequested());
  return () => {
    window.removeEventListener("beforeunload", holdPageWhileDirty);
    unsubscribeDirty();
    unsubscribeClose();
  };
}
