import { app, dialog, shell, type BrowserWindow } from "electron";
import path from "node:path";
import fs from "node:fs/promises";
import type { StoredMediaFile, StoredProjectSnapshot, StoredProjectSummary } from "./ipcTypes";
import {
  LEGACY_PROJECT_FILE,
  PROJECT_EXTENSION,
  canTrashWholeFolder,
  layoutForChosenPath,
  mediaDirFor,
  parseRecent,
  pathKey,
  renamedLayout,
  samePath,
  withRecentProject,
  type RecentEntry,
} from "./projectLayout";

const PROJECT_FILE_FILTERS = [{ name: "MultitrackIt Project", extensions: [PROJECT_EXTENSION.slice(1)] }];

/** Where the old, app-owned layout kept Projects (ADR 0008): `<this>/<id>/project.json`. */
function legacyProjectsDir(): string {
  return path.join(app.getPath("userData"), "projects");
}

function legacyFileForId(id: string): string {
  return path.join(legacyProjectsDir(), id, LEGACY_PROJECT_FILE);
}

function recentFile(): string {
  return path.join(app.getPath("userData"), "recent.json");
}

/** Where a Save dialog starts for a Project that has never been saved. */
function defaultProjectsDir(): string {
  return path.join(app.getPath("documents"), "MultitrackIt");
}

async function exists(p: string): Promise<boolean> {
  try {
    await fs.access(p);
    return true;
  } catch {
    return false;
  }
}

async function readSnapshot(projectFile: string): Promise<StoredProjectSnapshot> {
  return JSON.parse(await fs.readFile(projectFile, "utf-8"));
}

async function writeSnapshot(projectFile: string, snapshot: StoredProjectSnapshot): Promise<void> {
  await fs.writeFile(projectFile, JSON.stringify(snapshot, null, 2), "utf-8");
}

/**
 * Projects on disk (ADR 0008): each is a project file — a `.mtproj`
 * anywhere the user chose, or an old-layout `project.json` — with its
 * `media/` folder beside it, and is addressed by that file's path.
 *
 * Paths come back from the renderer over IPC, so this only ever acts on a
 * path it handed out itself — from its own dialogs, the recent list, or the
 * old layout — never an arbitrary one. That matters most for delete.
 */
export class ProjectLibrary {
  private readonly known = new Set<string>();

  /** Called whenever the recent list changes, so the File menu can follow. */
  onRecentChanged: () => void = () => undefined;

  private remember(projectFile: string): string {
    this.known.add(pathKey(projectFile));
    return projectFile;
  }

  private requireKnown(projectFile: string): string {
    if (typeof projectFile !== "string" || !this.known.has(pathKey(projectFile))) {
      throw new Error("That Project isn't one the app opened or saved — open it with File > Open.");
    }
    return path.resolve(projectFile);
  }

  async readRecent(): Promise<RecentEntry[]> {
    try {
      return parseRecent(JSON.parse(await fs.readFile(recentFile(), "utf-8")), legacyFileForId);
    } catch {
      return [];
    }
  }

  private async writeRecent(entries: RecentEntry[]): Promise<void> {
    await fs.mkdir(path.dirname(recentFile()), { recursive: true });
    await fs.writeFile(recentFile(), JSON.stringify(entries), "utf-8");
    this.onRecentChanged();
  }

  /** Records a Project as just opened or saved. */
  async noteUsed(projectFile: string): Promise<void> {
    await this.writeRecent(withRecentProject(await this.readRecent(), projectFile, Date.now()));
  }

  async clearRecent(): Promise<void> {
    await this.writeRecent([]);
  }

  private async summarize(projectFile: string): Promise<StoredProjectSummary | null> {
    try {
      const [snapshot, stat] = await Promise.all([readSnapshot(projectFile), fs.stat(projectFile)]);
      this.remember(projectFile);
      return { id: snapshot.id, name: snapshot.name, path: projectFile, updatedAt: stat.mtimeMs };
    } catch {
      // Moved, renamed or deleted outside the app: it simply drops out.
      return null;
    }
  }

  /** The File > Open Recent list: recently used Projects that still exist, most recent first. */
  async listRecent(): Promise<StoredProjectSummary[]> {
    const summaries = await Promise.all((await this.readRecent()).map((e) => this.summarize(e.path)));
    return summaries.filter((s): s is StoredProjectSummary => s !== null);
  }

  /**
   * The home screen's list: recent Projects plus every old-layout one (which
   * stay listed even if never opened since — nothing about them moved),
   * most recently saved first.
   */
  async listProjects(): Promise<StoredProjectSummary[]> {
    const recent = (await this.readRecent()).map((e) => e.path);
    let legacyIds: string[] = [];
    try {
      legacyIds = await fs.readdir(legacyProjectsDir());
    } catch {
      // No old-layout Projects.
    }
    const files = [...recent];
    for (const file of legacyIds.map(legacyFileForId)) {
      if (!files.some((f) => samePath(f, file))) files.push(file);
    }
    const summaries = await Promise.all(files.map((f) => this.summarize(f)));
    return summaries
      .filter((s): s is StoredProjectSummary => s !== null)
      .sort((a, b) => b.updatedAt - a.updatedAt);
  }

  async load(projectFile: string): Promise<{ snapshot: StoredProjectSnapshot; media: StoredMediaFile[] } | null> {
    const file = this.requireKnown(projectFile);
    let snapshot: StoredProjectSnapshot;
    try {
      snapshot = await readSnapshot(file);
    } catch {
      return null;
    }
    const mediaDir = mediaDirFor(file);
    let manifest: Record<string, string> = {};
    try {
      manifest = JSON.parse(await fs.readFile(path.join(mediaDir, "manifest.json"), "utf-8"));
    } catch {
      // No media yet (nothing recorded), or a missing manifest: types fall back below.
    }
    // Only the files the manifest names: anything else in media/ (e.g. left
    // over from an earlier save) isn't part of the Project.
    const refs = Object.keys(manifest);
    const media: StoredMediaFile[] = await Promise.all(
      refs.map(async (ref) => {
        if (ref !== path.basename(ref)) throw new Error(`Invalid media name in manifest: ${ref}`);
        const buffer = await fs.readFile(path.join(mediaDir, ref));
        return {
          ref,
          bytes: buffer.buffer.slice(buffer.byteOffset, buffer.byteOffset + buffer.byteLength),
          mimeType: manifest[ref] ?? "application/octet-stream",
        };
      })
    );
    await this.noteUsed(file).catch(() => undefined);
    return { snapshot, media };
  }

  async save(projectFile: string, snapshot: StoredProjectSnapshot, media: StoredMediaFile[]): Promise<void> {
    const file = this.requireKnown(projectFile);
    const mediaDir = mediaDirFor(file);
    await fs.mkdir(mediaDir, { recursive: true });
    for (const m of media) {
      if (m.ref !== path.basename(m.ref)) throw new Error(`Invalid media name: ${m.ref}`);
    }
    // Media first and the project file last, so a save interrupted part-way
    // never leaves a project file pointing at media that isn't there yet.
    await Promise.all(media.map((m) => fs.writeFile(path.join(mediaDir, m.ref), Buffer.from(m.bytes))));
    // Recorded alongside the files themselves so a file's original MIME type
    // survives the round trip exactly, rather than being re-guessed from its
    // extension on load (lossy for anything the guess table doesn't cover).
    const manifest = Object.fromEntries(media.map((m) => [m.ref, m.mimeType]));
    await fs.writeFile(path.join(mediaDir, "manifest.json"), JSON.stringify(manifest), "utf-8");
    await writeSnapshot(file, snapshot);
    await this.noteUsed(file).catch(() => undefined);
  }

  /**
   * Renames a saved Project, on disk as well as inside its file (see
   * `renamedLayout`). Returns the project file's new path.
   */
  async rename(projectFile: string, name: string): Promise<string> {
    const file = this.requireKnown(projectFile);
    const newName = name.trim();
    if (!newName) throw new Error("A Project needs a name");
    if (/[<>:"/\\|?*]/.test(newName) || newName === "." || newName === "..") {
      throw new Error(`A Project name can't contain any of < > : " / \\ | ? *`);
    }
    const target = renamedLayout(file, newName);
    const snapshot = await readSnapshot(file);
    if (target.folder && !samePath(target.folder.from, target.folder.to) && (await exists(target.folder.to))) {
      throw new Error(`A folder named "${newName}" already exists there.`);
    }
    if (!target.folder && !samePath(file, target.file) && (await exists(target.file))) {
      throw new Error(`A Project named "${newName}" already exists there.`);
    }
    await writeSnapshot(file, { ...snapshot, name: newName });
    if (target.folder) {
      // The file is renamed while still in the old folder, then the folder.
      await fs.rename(file, path.join(target.folder.from, path.basename(target.file)));
      await fs.rename(target.folder.from, target.folder.to);
    } else if (file !== target.file) {
      await fs.rename(file, target.file);
    }
    await this.replaceInRecent(file, target.file);
    return this.remember(target.file);
  }

  /** Moves a saved Project to the Recycle Bin / Trash — its whole folder only when nothing else is in it. */
  async delete(projectFile: string): Promise<void> {
    const file = this.requireKnown(projectFile);
    await fs.access(file);
    const folder = path.dirname(file);
    if (canTrashWholeFolder(await fs.readdir(folder), path.basename(file))) {
      await shell.trashItem(folder);
    } else {
      const mediaDir = mediaDirFor(file);
      if (await exists(mediaDir)) await shell.trashItem(mediaDir);
      await shell.trashItem(file);
    }
    this.known.delete(pathKey(file));
    await this.replaceInRecent(file, null);
  }

  private async replaceInRecent(from: string, to: string | null): Promise<void> {
    const entries = await this.readRecent();
    if (!entries.some((e) => samePath(e.path, from))) return;
    await this.writeRecent(
      entries.flatMap((e) => (samePath(e.path, from) ? (to ? [{ ...e, path: to }] : []) : [e]))
    );
  }

  /**
   * The Save dialog for a first Save or a Save As. Returns the project file
   * to write — inside its own folder (`layoutForChosenPath`) — or null if
   * cancelled. Never hands back a different, non-empty folder to write into:
   * the user is asked to choose again instead.
   */
  async chooseSaveLocation(
    win: BrowserWindow | null,
    suggestedName: string,
    currentFile: string | null
  ): Promise<string | null> {
    const startDir = currentFile ? path.dirname(path.dirname(currentFile)) : defaultProjectsDir();
    await fs.mkdir(startDir, { recursive: true }).catch(() => undefined);
    let defaultPath = path.join(startDir, (suggestedName.trim() || "Untitled") + PROJECT_EXTENSION);
    for (;;) {
      const options = {
        title: "Save Project",
        buttonLabel: "Save",
        defaultPath,
        filters: PROJECT_FILE_FILTERS,
        properties: ["createDirectory" as const, "showOverwriteConfirmation" as const],
      };
      const result = win ? await dialog.showSaveDialog(win, options) : await dialog.showSaveDialog(options);
      if (result.canceled || !result.filePath) return null;

      const layout = layoutForChosenPath(result.filePath);
      const isOwnFolder = currentFile !== null && samePath(path.dirname(currentFile), layout.folder);
      const choseInsideFolder = samePath(path.dirname(result.filePath), layout.folder);
      let entries: string[] = [];
      try {
        entries = await fs.readdir(layout.folder);
      } catch {
        // Doesn't exist yet: it will be created.
      }
      if (entries.length > 0 && !isOwnFolder && !choseInsideFolder) {
        const message = {
          type: "warning" as const,
          title: "MultitrackIt",
          message: `A folder named "${layout.name}" already exists there.`,
          detail: "Choose a different name or location.",
        };
        if (win) await dialog.showMessageBox(win, message);
        else await dialog.showMessageBox(message);
        defaultPath = result.filePath;
        continue;
      }
      await fs.mkdir(layout.folder, { recursive: true });
      return this.remember(layout.file);
    }
  }

  /** File > Open: picks a project file. Returns its path, or null if cancelled. */
  async chooseProjectToOpen(win: BrowserWindow | null): Promise<string | null> {
    const defaultPath = (await exists(defaultProjectsDir())) ? defaultProjectsDir() : app.getPath("documents");
    const options = {
      title: "Open Project",
      defaultPath,
      filters: PROJECT_FILE_FILTERS,
      properties: ["openFile" as const],
    };
    const result = win ? await dialog.showOpenDialog(win, options) : await dialog.showOpenDialog(options);
    const file = result.canceled ? undefined : result.filePaths[0];
    return file ? this.remember(file) : null;
  }
}
