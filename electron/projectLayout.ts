/**
 * Where a Project's files go on disk (ADR 0008), as pure path logic — no
 * filesystem or Electron access — so it can be unit-tested directly.
 */
import path from "node:path";

/** The project file's extension. */
export const PROJECT_EXTENSION = ".mtproj";

/** The project file name of the old, app-owned layout: `userData/projects/<id>/project.json`. */
export const LEGACY_PROJECT_FILE = "project.json";

/** The folder beside a project file holding its recorded and imported media. */
export const MEDIA_DIR_NAME = "media";

/** How many Projects the recent list remembers. */
export const MAX_RECENT = 50;

export function mediaDirFor(projectFile: string): string {
  return path.join(path.dirname(projectFile), MEDIA_DIR_NAME);
}

/** The name a project file gives its Project: its file name, without the extension. */
export function projectNameFromFile(projectFile: string): string {
  const base = path.basename(projectFile);
  // Case-insensitive, and also for a bare ".mtproj" — which `path.basename`'s
  // own extension argument leaves whole.
  return base.toLowerCase().endsWith(PROJECT_EXTENSION)
    ? base.slice(0, -PROJECT_EXTENSION.length)
    : base;
}

/**
 * Turns the path picked in a Save dialog (`X/Song.mtproj`) into where the
 * Project actually goes: its own folder, `X/Song/Song.mtproj`, so its media
 * never spills loose into X. A user who navigated into a folder already
 * named after the Project (`X/Song/Song.mtproj`) gets that folder as-is.
 */
export function layoutForChosenPath(chosen: string): { folder: string; file: string; name: string } {
  const withExtension = chosen.toLowerCase().endsWith(PROJECT_EXTENSION) ? chosen : chosen + PROJECT_EXTENSION;
  const name = projectNameFromFile(withExtension).trim();
  if (!name) throw new Error("A Project needs a name");
  const parent = path.dirname(withExtension);
  const folder = samePath(path.basename(parent), name) ? parent : path.join(parent, name);
  return { folder, file: path.join(folder, name + PROJECT_EXTENSION), name };
}

/**
 * Whether deleting a Project may take its whole folder: only when the folder
 * holds nothing but the project file and its media. Otherwise just those
 * two go, so nothing a user put alongside is touched.
 */
export function canTrashWholeFolder(folderEntries: string[], projectFileName: string): boolean {
  return folderEntries.every(
    (entry) => samePath(entry, projectFileName) || samePath(entry, MEDIA_DIR_NAME)
  );
}

/**
 * Where a Project goes when renamed: a Project in its own folder
 * (`X/Song/Song.mtproj`) has both renamed (`X/Rain/Rain.mtproj`); a
 * `.mtproj` elsewhere has just its file renamed; an old-layout
 * `project.json` stays put (only the name inside it changes).
 */
export function renamedLayout(
  projectFile: string,
  newName: string
): { file: string; folder: { from: string; to: string } | null } {
  if (path.basename(projectFile) === LEGACY_PROJECT_FILE) return { file: projectFile, folder: null };
  const oldName = projectNameFromFile(projectFile);
  const folder = path.dirname(projectFile);
  if (samePath(path.basename(folder), oldName)) {
    const newFolder = path.join(path.dirname(folder), newName);
    return {
      file: path.join(newFolder, newName + PROJECT_EXTENSION),
      folder: { from: folder, to: newFolder },
    };
  }
  return { file: path.join(folder, newName + PROJECT_EXTENSION), folder: null };
}

/** Compares paths as the platform does — case-insensitively on Windows and macOS. */
export function samePath(a: string, b: string): boolean {
  return pathKey(a) === pathKey(b);
}

/** A normalized form of a path, for using paths as Set/Map keys. */
export function pathKey(p: string, platform: NodeJS.Platform = process.platform): string {
  const resolved = path.resolve(p);
  return platform === "linux" ? resolved : resolved.toLowerCase();
}

export interface RecentEntry {
  /** The project file's path. */
  path: string;
  openedAt: number;
}

/** Moves (or adds) a Project to the top of the recent list, most recent first. */
export function withRecentProject(entries: RecentEntry[], projectFile: string, now: number): RecentEntry[] {
  return [
    { path: projectFile, openedAt: now },
    ...entries.filter((e) => !samePath(e.path, projectFile)),
  ].slice(0, MAX_RECENT);
}

/**
 * Reads the stored recent list. Entries written before ADR 0008 named a
 * Project by id (`{ id, openedAt }`); those are converted to the old
 * layout's project file, via `legacyFileForId`, so they stay listed.
 */
export function parseRecent(raw: unknown, legacyFileForId: (id: string) => string): RecentEntry[] {
  if (!Array.isArray(raw)) return [];
  return raw.flatMap((e): RecentEntry[] => {
    if (typeof e?.openedAt !== "number") return [];
    if (typeof e.path === "string") return [{ path: e.path, openedAt: e.openedAt }];
    if (typeof e.id === "string" && e.id && e.id === path.basename(e.id) && e.id !== "..") {
      return [{ path: legacyFileForId(e.id), openedAt: e.openedAt }];
    }
    return [];
  });
}
