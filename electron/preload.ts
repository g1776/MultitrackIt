// Renderer captures audio/video directly via getUserMedia/MediaRecorder, so
// no privileged APIs need to be bridged for that. Project persistence does
// need main-process filesystem access, bridged here as `window.projectStorage`.
import { contextBridge, ipcRenderer } from "electron";
import type {
  AppMenuCommand,
  StoredDiagnosticsReport,
  StoredMediaFile,
  StoredProjectSnapshot,
  UnsavedChangesChoice,
} from "./ipcTypes";

contextBridge.exposeInMainWorld("projectStorage", {
  saveProject: (snapshot: StoredProjectSnapshot, media: StoredMediaFile[]) =>
    ipcRenderer.invoke("project:save", snapshot, media),
  loadProject: (id: string) => ipcRenderer.invoke("project:load", id),
  listProjects: () => ipcRenderer.invoke("project:list"),
  renameProject: (id: string, name: string) => ipcRenderer.invoke("project:rename", id, name),
  deleteProject: (id: string) => ipcRenderer.invoke("project:delete", id),
});

// Diagnostics reports get their own bridge rather than joining the one
// above: Project persistence is about snapshots and media, and diagnostics
// is an instrument measuring the app, not part of what the app stores.
contextBridge.exposeInMainWorld("diagnosticsStorage", {
  writeReport: (fileName: string, report: StoredDiagnosticsReport) =>
    ipcRenderer.invoke("diagnostics:write", fileName, report),
});

// Native menu picks (File > New Project / Open Recent / Save), delivered to
// the renderer to act on. Returns an unsubscribe function.
contextBridge.exposeInMainWorld("appMenu", {
  onCommand: (listener: (command: AppMenuCommand) => void) => {
    const handler = (_event: Electron.IpcRendererEvent, command: AppMenuCommand) => listener(command);
    ipcRenderer.on("app-menu:command", handler);
    return () => ipcRenderer.removeListener("app-menu:command", handler);
  },
});

// The window's side of unsaved-changes handling. The renderer reports
// whether the open Project has unsaved changes; while it does, closing the
// window is handed to the renderer (`onCloseRequested`) to resolve — save,
// discard, or stay — and it closes the window itself once that's settled.
contextBridge.exposeInMainWorld("appWindow", {
  setDirty: (dirty: boolean) => ipcRenderer.send("window:set-dirty", dirty),
  askUnsavedChanges: (projectName: string): Promise<UnsavedChangesChoice> =>
    ipcRenderer.invoke("window:ask-unsaved-changes", projectName),
  onCloseRequested: (listener: () => void) => {
    const handler = () => listener();
    ipcRenderer.on("window:close-requested", handler);
    return () => ipcRenderer.removeListener("window:close-requested", handler);
  },
  confirmClose: () => ipcRenderer.send("window:confirm-close"),
  confirmMoveToTrash: (projectName: string): Promise<boolean> =>
    ipcRenderer.invoke("window:confirm-move-to-trash", projectName),
});
