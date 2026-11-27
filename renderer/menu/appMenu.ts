import { useProjectStore } from "../store/useProjectStore";
import { useTransportStore } from "../store/useTransportStore";

/** Mirrors `AppMenuCommand` in `electron/ipcTypes.ts` (the renderer can't import across that rootDir). */
export type AppMenuCommand =
  | { type: "new-project" }
  | { type: "open-project"; id: string }
  | { type: "save" };

interface AppMenuBridge {
  onCommand(listener: (command: AppMenuCommand) => void): () => void;
}

declare global {
  interface Window {
    /** Present only under Electron (see `electron/preload.ts`); absent in a plain browser. */
    appMenu?: AppMenuBridge;
  }
}

/** True while a lead-in, recording, or playback is running — nothing should swap the Project out from under it. */
export function isTransportBusy(): boolean {
  const { isRecording, isPlaying, leadInPhase } = useTransportStore.getState();
  return isRecording || isPlaying || leadInPhase !== null;
}

/**
 * Asks before discarding the open Project (if there is one). Returns false if
 * the user declines or something is recording/playing.
 */
export function confirmLeaveProject(): boolean {
  if (!useProjectStore.getState().project) return true;
  if (isTransportBusy()) return false;
  return window.confirm("Leave this Project? Anything not saved will be lost.");
}

async function handleCommand(command: AppMenuCommand): Promise<void> {
  const store = useProjectStore.getState();
  switch (command.type) {
    case "save":
      if (store.project && !store.isSaving) await store.saveProject();
      return;
    case "new-project":
      if (!store.project) return;
      if (confirmLeaveProject()) await store.closeProject();
      return;
    case "open-project":
      if (store.project?.id === command.id) return;
      if (confirmLeaveProject()) await store.loadProject(command.id);
      return;
  }
}

/** Subscribes to native menu picks. A no-op outside Electron. Returns an unsubscribe function. */
export function subscribeToAppMenu(): () => void {
  return window.appMenu?.onCommand((command) => void handleCommand(command)) ?? (() => undefined);
}
