import { useProjectStore } from "../store/useProjectStore";
import { confirmLeaveProject, reloadWindow } from "./unsavedChanges";
import { storage } from "../store/engine";

/** Mirrors `AppMenuCommand` in `electron/ipcTypes.ts` (the renderer can't import across that rootDir). */
export type AppMenuCommand =
  | { type: "new-project" }
  | { type: "open" }
  | { type: "open-project"; path: string }
  | { type: "save" }
  | { type: "save-as" }
  | { type: "reload"; ignoreCache: boolean };

interface AppMenuBridge {
  onCommand(listener: (command: AppMenuCommand) => void): () => void;
}

declare global {
  interface Window {
    /** Present only under Electron (see `electron/preload.ts`); absent in a plain browser. */
    appMenu?: AppMenuBridge;
  }
}

/**
 * Opens the Project at `path`, first settling the open one's unsaved
 * changes. Reopening the Project that's already open does nothing.
 */
export async function openProject(path: string): Promise<void> {
  const { projectPath } = useProjectStore.getState();
  if (projectPath !== null && samePathLoosely(projectPath, path)) return;
  if (await confirmLeaveProject()) await useProjectStore.getState().loadProject(path);
}

/** File > Open: asks for a project file, then opens it. */
export async function openProjectFromDisk(): Promise<void> {
  let path: string | null;
  try {
    path = await storage.chooseProjectToOpen();
  } catch (e) {
    useProjectStore.setState({ error: (e as Error).message });
    return;
  }
  if (path) await openProject(path);
}

/** Paths from the same main process, compared without regard to case or separator. */
function samePathLoosely(a: string, b: string): boolean {
  const norm = (p: string) => p.replace(/\\/g, "/").toLowerCase();
  return norm(a) === norm(b);
}

async function handleCommand(command: AppMenuCommand): Promise<void> {
  const store = useProjectStore.getState();
  switch (command.type) {
    case "save":
      if (store.project && !store.isSaving) await store.saveProject();
      return;
    case "save-as":
      if (store.project && !store.isSaving) await store.saveProjectAs();
      return;
    case "new-project":
      if (!store.project) return;
      if (await confirmLeaveProject()) await useProjectStore.getState().closeProject();
      return;
    case "open":
      await openProjectFromDisk();
      return;
    case "reload":
      await reloadWindow(command.ignoreCache);
      return;
    case "open-project":
      await openProject(command.path);
      return;
  }
}

/** Subscribes to native menu picks. A no-op outside Electron. Returns an unsubscribe function. */
export function subscribeToAppMenu(): () => void {
  return window.appMenu?.onCommand((command) => void handleCommand(command)) ?? (() => undefined);
}
