import type { MediaFile, ProjectSnapshot, ProjectStorageAdapter, ProjectSummary } from "../persistence/types";

/** The IPC surface `electron/preload.ts` exposes on `window.projectStorage`. */
export type ProjectStorageBridge = ProjectStorageAdapter;

declare global {
  interface Window {
    projectStorage: ProjectStorageBridge;
  }
}

/**
 * Real storage adapter, backed by Electron main-process filesystem access
 * via the `window.projectStorage` IPC bridge (see `electron/preload.ts` and
 * `electron/projectLibrary.ts`). This is the Electron-backed implementation
 * of the `ProjectStorageAdapter` seam; the app never touches `fs`/IPC
 * directly.
 */
export class ElectronProjectStorageAdapter implements ProjectStorageAdapter {
  saveProject(path: string, snapshot: ProjectSnapshot, media: MediaFile[]): Promise<void> {
    return window.projectStorage.saveProject(path, snapshot, media);
  }

  loadProject(path: string): Promise<{ snapshot: ProjectSnapshot; media: MediaFile[] } | null> {
    return window.projectStorage.loadProject(path);
  }

  listProjects(): Promise<ProjectSummary[]> {
    return window.projectStorage.listProjects();
  }

  renameProject(path: string, name: string): Promise<string> {
    return window.projectStorage.renameProject(path, name);
  }

  deleteProject(path: string): Promise<void> {
    return window.projectStorage.deleteProject(path);
  }

  chooseSaveLocation(suggestedName: string, currentPath: string | null): Promise<string | null> {
    return window.projectStorage.chooseSaveLocation(suggestedName, currentPath);
  }

  chooseProjectToOpen(): Promise<string | null> {
    return window.projectStorage.chooseProjectToOpen();
  }
}
