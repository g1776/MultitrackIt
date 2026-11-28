/**
 * The wire shape for Project persistence IPC. Deliberately duplicated from
 * (rather than importing) `src/persistence/types.ts`'s `ProjectSnapshot`:
 * the main process only needs to store/retrieve opaque JSON plus media
 * bytes, never interpret Track/Take/Guide structure, so it stays decoupled
 * from the engine's domain types (and out of the renderer's `rootDir`).
 */
export interface StoredProjectSnapshot {
  id: string;
  name: string;
  [key: string]: unknown;
}

export interface StoredMediaFile {
  ref: string;
  bytes: ArrayBuffer;
  mimeType: string;
}

/**
 * The wire shape for a diagnostics report. Like `StoredProjectSnapshot`, the
 * main process only writes opaque JSON — the event timeline's structure is
 * the renderer's business.
 */
export interface StoredDiagnosticsReport {
  createdAt: string;
  [key: string]: unknown;
}

export interface StoredProjectSummary {
  id: string;
  name: string;
  /** The project file — how a saved Project is addressed (ADR 0008). */
  path: string;
  updatedAt: number;
}

/**
 * A pick from the native application menu (see `appMenu.ts`), forwarded to
 * the renderer, which owns what it means — e.g. confirming before leaving a
 * Project with unsaved changes.
 */
export type AppMenuCommand =
  | { type: "new-project" }
  | { type: "open" }
  | { type: "open-project"; path: string }
  | { type: "save" }
  | { type: "save-as" }
  | { type: "reload"; ignoreCache: boolean };

/** The answer to "Save changes to this Project?" — asked before closing the window or leaving the Project. */
export type UnsavedChangesChoice = "save" | "discard" | "cancel";
