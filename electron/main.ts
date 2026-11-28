import { app, BrowserWindow, dialog, ipcMain, shell } from "electron";
import path from "node:path";
import fs from "node:fs/promises";
import type {
  StoredDiagnosticsReport,
  StoredMediaFile,
  StoredProjectSnapshot,
  StoredProjectSummary,
  UnsavedChangesChoice,
} from "./ipcTypes";
import { AppMenu } from "./appMenu";

const isDev = !app.isPackaged;

function projectsDir(): string {
  return path.join(app.getPath("userData"), "projects");
}

function projectDir(id: string): string {
  // Ids arrive over IPC, so they're checked rather than trusted: one holding
  // a path separator or ".." would reach outside the projects directory —
  // which matters most for delete.
  if (!id || id !== path.basename(id) || id === "." || id === "..") {
    throw new Error(`Invalid Project id: ${id}`);
  }
  return path.join(projectsDir(), id);
}

async function saveProject(snapshot: StoredProjectSnapshot, media: StoredMediaFile[]): Promise<void> {
  const dir = projectDir(snapshot.id);
  const mediaDir = path.join(dir, "media");
  await fs.mkdir(mediaDir, { recursive: true });
  await fs.writeFile(path.join(dir, "project.json"), JSON.stringify(snapshot, null, 2), "utf-8");
  // Recorded alongside the files themselves so a file's original MIME type
  // survives the round trip exactly, rather than being re-guessed from its
  // extension on load (lossy for anything the guess table doesn't cover).
  const manifest: Record<string, string> = Object.fromEntries(
    media.map((file) => [file.ref, file.mimeType])
  );
  await fs.writeFile(path.join(mediaDir, "manifest.json"), JSON.stringify(manifest), "utf-8");
  await Promise.all(
    media.map((file) => fs.writeFile(path.join(mediaDir, file.ref), Buffer.from(file.bytes)))
  );
}

async function loadProject(
  id: string
): Promise<{ snapshot: StoredProjectSnapshot; media: StoredMediaFile[] } | null> {
  const dir = projectDir(id);
  let raw: string;
  try {
    raw = await fs.readFile(path.join(dir, "project.json"), "utf-8");
  } catch {
    return null;
  }
  const snapshot: StoredProjectSnapshot = JSON.parse(raw);

  const mediaDir = path.join(dir, "media");
  const manifest: Record<string, string> = JSON.parse(
    await fs.readFile(path.join(mediaDir, "manifest.json"), "utf-8")
  );
  const fileNames = (await fs.readdir(mediaDir)).filter((name) => name !== "manifest.json");
  const media: StoredMediaFile[] = await Promise.all(
    fileNames.map(async (ref) => {
      const buffer = await fs.readFile(path.join(mediaDir, ref));
      return {
        ref,
        bytes: buffer.buffer.slice(buffer.byteOffset, buffer.byteOffset + buffer.byteLength),
        mimeType: manifest[ref] ?? "application/octet-stream",
      };
    })
  );
  return { snapshot, media };
}

async function listProjects(): Promise<StoredProjectSummary[]> {
  let ids: string[];
  try {
    ids = await fs.readdir(projectsDir());
  } catch {
    return [];
  }
  const summaries = await Promise.all(
    ids.map(async (id) => {
      try {
        const raw = await fs.readFile(path.join(projectDir(id), "project.json"), "utf-8");
        const stat = await fs.stat(path.join(projectDir(id), "project.json"));
        const snapshot: StoredProjectSnapshot = JSON.parse(raw);
        return { id: snapshot.id, name: snapshot.name, updatedAt: stat.mtimeMs };
      } catch {
        return null;
      }
    })
  );
  return summaries
    .filter((s): s is StoredProjectSummary => s !== null)
    .sort((a, b) => b.updatedAt - a.updatedAt);
}

async function renameProject(id: string, name: string): Promise<void> {
  if (!name.trim()) throw new Error("A Project needs a name");
  const file = path.join(projectDir(id), "project.json");
  const snapshot: StoredProjectSnapshot = JSON.parse(await fs.readFile(file, "utf-8"));
  await fs.writeFile(file, JSON.stringify({ ...snapshot, name: name.trim() }, null, 2), "utf-8");
}

/** To the Recycle Bin / Trash rather than gone for good: recorded Takes can't be re-recorded. */
async function deleteProject(id: string): Promise<void> {
  const dir = projectDir(id);
  await fs.access(path.join(dir, "project.json"));
  await shell.trashItem(dir);
}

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

const appMenu = new AppMenu(listProjects);

// Saving or loading a Project is what makes it "recent" for File > Open
// Recent. A failure to update the recent list never fails the save/load.
ipcMain.handle(
  "project:save",
  async (_event, snapshot: StoredProjectSnapshot, media: StoredMediaFile[]) => {
    await saveProject(snapshot, media);
    void appMenu.noteProjectUsed(snapshot.id).catch(() => undefined);
  }
);
ipcMain.handle("project:load", async (_event, id: string) => {
  const loaded = await loadProject(id);
  if (loaded) void appMenu.noteProjectUsed(id).catch(() => undefined);
  return loaded;
});
ipcMain.handle("project:list", () => listProjects());
// Both change what File > Open Recent shows, so the menu is rebuilt after.
ipcMain.handle("project:rename", async (_event, id: string, name: string) => {
  await renameProject(id, name);
  void appMenu.rebuild().catch(() => undefined);
});
ipcMain.handle("project:delete", async (_event, id: string) => {
  await deleteProject(id);
  void appMenu.rebuild().catch(() => undefined);
});

// Each window's open Project has unsaved changes (as last reported by its
// renderer). Only then is closing intercepted, so a window whose renderer
// has nothing to lose — or has crashed — always closes normally.
const dirtyWindows = new WeakSet<BrowserWindow>();
// Windows whose renderer has resolved their unsaved changes and asked to close.
const closeConfirmedWindows = new WeakSet<BrowserWindow>();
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
  closeConfirmedWindows.add(win);
  if (isQuitting) app.quit();
  else win.close();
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
    if (!dirtyWindows.has(win) || closeConfirmedWindows.has(win)) return;
    // Hand the decision to the renderer, which can save before closing.
    event.preventDefault();
    win.webContents.send("window:close-requested");
  });
  // A renderer that crashed or reloaded can no longer answer — never let it
  // trap the window open.
  win.webContents.on("render-process-gone", () => dirtyWindows.delete(win));
  win.webContents.on("did-start-navigation", (details) => {
    if (details.isMainFrame && !details.isSameDocument) dirtyWindows.delete(win);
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
