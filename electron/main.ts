import { app, BrowserWindow, dialog, ipcMain } from "electron";
import path from "node:path";
import fs from "node:fs/promises";
import type {
  StoredDiagnosticsReport,
  StoredMediaFile,
  StoredProjectSnapshot,
  UnsavedChangesChoice,
} from "./ipcTypes";
import { AppMenu } from "./appMenu";
import { ProjectLibrary } from "./projectLibrary";

const isDev = !app.isPackaged;

/** The gitignored directory diagnostics reports are written to, relative to the repository root. */
const DIAGNOSTICS_DIR_NAME = "diagnostics";

/**
 * Diagnostics reports go to the repository root rather than the conventional
 * `userData` location, because they are a channel to a coding agent reading
 * the repository, not user-facing artifacts — a stable repo-relative path
 * removes the need to relay absolute paths (ADR 0004). `getAppPath()` is that
 * root when running from source, which is the only way this instrument is
 * meant to be used.
 */
function diagnosticsDir(): string {
  return path.join(app.getAppPath(), DIAGNOSTICS_DIR_NAME);
}

/** Writes a report and returns its repository-relative path, for the panel to display. */
async function writeDiagnosticsReport(
  fileName: string,
  report: StoredDiagnosticsReport
): Promise<string> {
  // Guard the file name rather than trusting it: it reaches the main process
  // over IPC, and a name containing a path separator would write outside the
  // diagnostics directory entirely.
  if (fileName !== path.basename(fileName)) {
    throw new Error(`Invalid diagnostics report name: ${fileName}`);
  }
  await fs.mkdir(diagnosticsDir(), { recursive: true });
  await fs.writeFile(
    path.join(diagnosticsDir(), fileName),
    JSON.stringify(report, null, 2),
    "utf-8"
  );
  return `${DIAGNOSTICS_DIR_NAME}/${fileName}`;
}

ipcMain.handle("diagnostics:write", (_event, fileName: string, report: StoredDiagnosticsReport) =>
  writeDiagnosticsReport(fileName, report)
);

const library = new ProjectLibrary();
const appMenu = new AppMenu(library, (win, ignoreCache) => {
  // Only a window with unsaved changes asks its renderer first (which can
  // offer to Save). Any other reloads at once — including one whose page is
  // broken and couldn't answer, which is often exactly why it's reloaded.
  if (dirtyWindows.has(win)) win.webContents.send("app-menu:command", { type: "reload", ignoreCache });
  else if (ignoreCache) win.webContents.reloadIgnoringCache();
  else win.webContents.reload();
});
library.onRecentChanged = () => void appMenu.rebuild().catch(() => undefined);

// Projects are addressed by their project file's path (ADR 0008); the
// library refuses any path it didn't hand out itself.
ipcMain.handle(
  "project:save",
  (_event, projectFile: string, snapshot: StoredProjectSnapshot, media: StoredMediaFile[]) =>
    library.save(projectFile, snapshot, media)
);
ipcMain.handle("project:load", (_event, projectFile: string) => library.load(projectFile));
ipcMain.handle("project:list", () => library.listProjects());
ipcMain.handle("project:rename", (_event, projectFile: string, name: string) =>
  library.rename(projectFile, name)
);
ipcMain.handle("project:delete", (_event, projectFile: string) => library.delete(projectFile));
ipcMain.handle(
  "project:choose-save-location",
  (event, suggestedName: string, currentFile: string | null) =>
    library.chooseSaveLocation(BrowserWindow.fromWebContents(event.sender), suggestedName, currentFile)
);
ipcMain.handle("project:choose-to-open", (event) =>
  library.chooseProjectToOpen(BrowserWindow.fromWebContents(event.sender))
);

// Each window's open Project has unsaved changes (as last reported by its
// renderer). Only then is closing intercepted, so a window whose renderer
// has nothing to lose — or has crashed — always closes normally.
const dirtyWindows = new WeakSet<BrowserWindow>();
// Windows whose renderer has resolved their unsaved changes and asked to
// close or reload — so the unload that follows isn't questioned again.
const unloadConfirmedWindows = new WeakSet<BrowserWindow>();
// Set while the app is quitting, so a quit held up by a prompt still quits
// once the prompt is answered (on macOS, closing the last window alone doesn't).
let isQuitting = false;

ipcMain.on("window:set-dirty", (event, dirty: boolean) => {
  const win = BrowserWindow.fromWebContents(event.sender);
  if (!win) return;
  if (dirty) dirtyWindows.add(win);
  else dirtyWindows.delete(win);
  win.setDocumentEdited(dirty);
});

ipcMain.handle(
  "window:ask-unsaved-changes",
  async (event, projectName: string): Promise<UnsavedChangesChoice> => {
    const win = BrowserWindow.fromWebContents(event.sender);
    const options = {
      type: "warning" as const,
      title: "MultitrackIt",
      buttons: ["Save", "Don't Save", "Cancel"],
      defaultId: 0,
      cancelId: 2,
      noLink: true,
      message: `Save changes to "${projectName}"?`,
      detail: "Your changes will be lost if you don't save them.",
    };
    const { response } = win
      ? await dialog.showMessageBox(win, options)
      : await dialog.showMessageBox(options);
    const choice = (["save", "discard", "cancel"] as const)[response] ?? "cancel";
    // Staying put also calls off a quit that was waiting on this answer.
    if (choice === "cancel") isQuitting = false;
    return choice;
  }
);

ipcMain.handle("window:confirm-move-to-trash", async (event, projectName: string) => {
  const win = BrowserWindow.fromWebContents(event.sender);
  const bin = process.platform === "win32" ? "the Recycle Bin" : "the Trash";
  const options = {
    type: "warning" as const,
    title: "MultitrackIt",
    buttons: ["Delete", "Cancel"],
    defaultId: 1,
    cancelId: 1,
    noLink: true,
    message: `Delete "${projectName}"?`,
    detail: `The Project and all its recordings will be moved to ${bin}.`,
  };
  const { response } = win
    ? await dialog.showMessageBox(win, options)
    : await dialog.showMessageBox(options);
  return response === 0;
});

ipcMain.on("window:confirm-close", (event) => {
  const win = BrowserWindow.fromWebContents(event.sender);
  if (!win) return;
  unloadConfirmedWindows.add(win);
  if (isQuitting) app.quit();
  else win.close();
});

// View > Reload, after the renderer has settled its unsaved changes.
ipcMain.on("window:confirm-reload", (event, ignoreCache: boolean) => {
  const win = BrowserWindow.fromWebContents(event.sender);
  if (!win) return;
  unloadConfirmedWindows.add(win);
  if (ignoreCache) win.webContents.reloadIgnoringCache();
  else win.webContents.reload();
});

app.on("before-quit", () => {
  isQuitting = true;
});

function createWindow(): void {
  const win = new BrowserWindow({
    width: 1280,
    height: 820,
    // Below this the rail, mixer and video grid can't all stay usable.
    minWidth: 720,
    minHeight: 520,
    backgroundColor: "#faf6ee",
    webPreferences: {
      preload: path.join(__dirname, "preload.js"),
      contextIsolation: true,
      nodeIntegration: false,
    },
  });

  win.on("close", (event) => {
    if (!dirtyWindows.has(win) || unloadConfirmedWindows.has(win)) return;
    // Hand the decision to the renderer, which can save before closing.
    event.preventDefault();
    win.webContents.send("window:close-requested");
  });
  // A renderer that crashed or reloaded can no longer answer — never let it
  // trap the window open.
  win.webContents.on("render-process-gone", () => dirtyWindows.delete(win));
  win.webContents.on("did-start-navigation", (details) => {
    if (!details.isMainFrame || details.isSameDocument) return;
    // A fresh page has nothing unsaved, and nothing confirmed for it yet.
    dirtyWindows.delete(win);
    unloadConfirmedWindows.delete(win);
  });
  // The backstop for any unload the app didn't route through its own
  // Save / Don't Save / Cancel prompt — a reload from DevTools, or the dev
  // server's own full-page reload. The renderer's `beforeunload` holds the
  // page while it has unsaved changes; this asks whether to let it go.
  // (No Save here: the page is already on its way out and can't save.)
  win.webContents.on("will-prevent-unload", (event) => {
    if (unloadConfirmedWindows.has(win)) {
      event.preventDefault();
      return;
    }
    const choice = dialog.showMessageBoxSync(win, {
      type: "warning",
      title: "MultitrackIt",
      buttons: ["Discard Changes", "Cancel"],
      defaultId: 1,
      cancelId: 1,
      noLink: true,
      message: "This Project has unsaved changes.",
      detail: "Leaving this page now will discard them.",
    });
    if (choice === 0) event.preventDefault();
    else isQuitting = false;
  });

  if (isDev && process.env.VITE_DEV_SERVER_URL) {
    void win.loadURL(process.env.VITE_DEV_SERVER_URL);
  } else {
    void win.loadFile(path.join(__dirname, "../dist/index.html"));
  }
}

app.whenReady().then(() => {
  void appMenu.rebuild();
  createWindow();
});

app.on("window-all-closed", () => {
  if (process.platform !== "darwin") app.quit();
});

app.on("activate", () => {
  if (BrowserWindow.getAllWindows().length === 0) createWindow();
});
