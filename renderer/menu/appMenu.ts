import { useProjectStore } from "../store/useProjectStore";
import { confirmLeaveProject } from "./unsavedChanges";

/** Mirrors `AppMenuCommand` in `electron/ipcTypes.ts` (the renderer can't import across that rootDir). */
export type AppMenuCommand =
  | { type: "new-project" }
  | { type: "open-project"; id: string }
  | { type: "save" }
  | { type: "save-as" };

interface AppMenuBridge {
  onCommand(listener: (command: AppMenuCommand) => void): () => void;
}

declare global {
  interface Window {
    /** Present only under Electron (see `electron/preload.ts`); absent in a plain browser. */
    appMenu?: AppMenuBridge;
  }
}

async function handleCommand(command: AppMenuCommand): Promise<void> {
  const store = useProjectStore.getState();
  switch (command.type) {
    case "save":
      if (store.project && !store.isSaving) await store.saveProject();
      return;
    case "save-as":
      if (store.project && !store.isSaving) store.setSaveAsOpen(true);
      return;
    case "new-project":
      if (!store.project) return;
      if (await confirmLeaveProject()) await useProjectStore.getState().closeProject();
      return;
    case "open-project":
      if (store.project?.id === command.id) return;
      if (await confirmLeaveProject()) await useProjectStore.getState().loadProject(command.id);
      return;
  }
}

/** Subscribes to native menu picks. A no-op outside Electron. Returns an unsubscribe function. */
export function subscribeToAppMenu(): () => void {
  return window.appMenu?.onCommand((command) => void handleCommand(command)) ?? (() => undefined);
}
