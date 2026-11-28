/** Mirrors `UnsavedChangesChoice` in `electron/ipcTypes.ts` (the renderer can't import across that rootDir). */
export type UnsavedChangesChoice = "save" | "discard" | "cancel";

/** The window's native dialogs and close handshake — see `electron/preload.ts`. */
interface AppWindowBridge {
  setDirty(dirty: boolean): void;
  askUnsavedChanges(projectName: string): Promise<UnsavedChangesChoice>;
  onCloseRequested(listener: () => void): () => void;
  confirmClose(): void;
  confirmReload(ignoreCache: boolean): void;
  confirmMoveToTrash(projectName: string): Promise<boolean>;
}

declare global {
  interface Window {
    /** Present only under Electron (see `electron/preload.ts`); absent in a plain browser. */
    appWindow?: AppWindowBridge;
  }
}

/** Asks before deleting a saved Project — natively under Electron, with a plain confirm in a browser. */
export function confirmDeleteProject(projectName: string): Promise<boolean> {
  if (window.appWindow) return window.appWindow.confirmMoveToTrash(projectName);
  return Promise.resolve(window.confirm(`Delete "${projectName}"?`));
}
