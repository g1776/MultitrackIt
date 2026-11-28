import type { Guide, MonitorMixLevel, Track } from "../engine/types";

/**
 * A serializable snapshot of a Project's full state — Tracks, Takes, Guide,
 * and Monitor Mix levels — sufficient to reconstruct it in a fresh
 * `RecordingEngine` via `loadSnapshot`. Layout is deliberately not stored
 * here: it's deterministically derived from Tracks (`computeGridLayout`), so
 * persisting Tracks is sufficient to reproduce it on reload.
 */
export interface ProjectSnapshot {
  id: string;
  name: string;
  createdAt: number;
  tracks: Track[];
  guide: Guide | null;
  monitorMix: MonitorMixLevel[];
  /**
   * The Project's tempo and time signature. Optional because snapshots saved
   * before the Project owned them have neither field; `loadSnapshot` fills in
   * the defaults for those.
   */
  tempoBpm?: number;
  beatsPerBar?: number;
}

/** One media file (a Take's or Guide's recorded/imported audio+video) to persist alongside a snapshot. */
export interface MediaFile {
  /** The stable, file-safe name used as this media's `mediaRef` within a saved snapshot. */
  ref: string;
  bytes: ArrayBuffer;
  mimeType: string;
}

export interface ProjectSummary {
  id: string;
  name: string;
  /** The project file — how a saved Project is addressed: by where it is, not its id (ADR 0008). */
  path: string;
  updatedAt: number;
}

/**
 * Seam between Project persistence and actual disk storage. The app depends
 * only on this interface, never on Electron/filesystem APIs directly, so it
 * can be exercised in tests with a fake.
 */
export interface ProjectStorageAdapter {
  /** Writes a Project to its project file (one this adapter handed out), with its media beside it. */
  saveProject(path: string, snapshot: ProjectSnapshot, media: MediaFile[]): Promise<void>;
  loadProject(path: string): Promise<{ snapshot: ProjectSnapshot; media: MediaFile[] } | null>;
  /** Recently used Projects (and any from before ADR 0008), most recently saved first. */
  listProjects(): Promise<ProjectSummary[]>;
  /** Renames a saved Project, on disk as well as inside its file, without loading its media. Resolves to its new path. */
  renameProject(path: string, name: string): Promise<string>;
  /** Removes a saved Project — recoverably, where the platform allows (the Recycle Bin / Trash). */
  deleteProject(path: string): Promise<void>;
  /**
   * Asks where to save a Project (a first Save, or Save As), suggesting a
   * name. Resolves to the project file to write — whose name is the
   * Project's name — or null if the user cancelled.
   */
  chooseSaveLocation(suggestedName: string, currentPath: string | null): Promise<string | null>;
  /** Asks which project file to open (File > Open). Null if the user cancelled. */
  chooseProjectToOpen(): Promise<string | null>;
}
