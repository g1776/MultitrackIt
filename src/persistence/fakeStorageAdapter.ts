import type { MediaFile, ProjectSnapshot, ProjectStorageAdapter, ProjectSummary } from "./types";

/**
 * In-memory storage adapter for tests: no real disk I/O. Projects are keyed
 * by path, as on disk; the dialogs answer with whatever the test queued.
 */
export class FakeProjectStorageAdapter implements ProjectStorageAdapter {
  private saved = new Map<string, { snapshot: ProjectSnapshot; media: MediaFile[] }>();
  /** What the next `chooseSaveLocation` / `chooseProjectToOpen` calls answer (null = cancelled). */
  nextSaveLocations: (string | null)[] = [];
  nextProjectsToOpen: (string | null)[] = [];

  async saveProject(path: string, snapshot: ProjectSnapshot, media: MediaFile[]): Promise<void> {
    this.saved.set(path, { snapshot, media });
  }

  async loadProject(path: string): Promise<{ snapshot: ProjectSnapshot; media: MediaFile[] } | null> {
    return this.saved.get(path) ?? null;
  }

  async listProjects(): Promise<ProjectSummary[]> {
    return Array.from(this.saved.entries())
      .map(([path, { snapshot }]) => ({ id: snapshot.id, name: snapshot.name, path, updatedAt: snapshot.createdAt }))
      .sort((a, b) => b.updatedAt - a.updatedAt);
  }

  async renameProject(path: string, name: string): Promise<string> {
    const saved = this.saved.get(path);
    if (!saved) throw new Error(`No Project at ${path}`);
    const newPath = path.replace(/[^/\\]+$/, `${name}.mtproj`);
    this.saved.delete(path);
    this.saved.set(newPath, { ...saved, snapshot: { ...saved.snapshot, name } });
    return newPath;
  }

  async deleteProject(path: string): Promise<void> {
    if (!this.saved.delete(path)) throw new Error(`No Project at ${path}`);
  }

  async chooseSaveLocation(_suggestedName: string, _currentPath: string | null): Promise<string | null> {
    return this.nextSaveLocations.shift() ?? null;
  }

  async chooseProjectToOpen(): Promise<string | null> {
    return this.nextProjectsToOpen.shift() ?? null;
  }
}
