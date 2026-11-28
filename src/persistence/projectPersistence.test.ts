import { describe, it, expect } from "vitest";
import { prepareSnapshotForSave, projectNameFromPath, rehydrateSnapshot } from "./projectPersistence";
import { FakeProjectStorageAdapter } from "./fakeStorageAdapter";
import type { ProjectSnapshot } from "./types";

function makeSnapshot(overrides: Partial<ProjectSnapshot> = {}): ProjectSnapshot {
  return {
    id: "project-1",
    name: "My Song",
    createdAt: 0,
    tracks: [],
    guide: null,
    monitorMix: [],
    ...overrides,
  };
}

describe("prepareSnapshotForSave", () => {
  it("rewrites Take mediaRefs to stable file names and collects their bytes", async () => {
    const snapshot = makeSnapshot({
      tracks: [
        {
          id: "track-1",
          name: "Track 1",
          mute: false,
          solo: false,
          selectedTakeId: "take-1",
          takes: [
            { id: "take-1", trackId: "track-1", mediaRef: "blob:live-ref-1", offsetMs: 0, createdAt: 0 },
          ],
        },
      ],
    });

    const fetchMedia = async (ref: string) => ({
      bytes: new TextEncoder().encode(`bytes-for-${ref}`).buffer,
      mimeType: "video/webm",
    });

    const { snapshot: prepared, media } = await prepareSnapshotForSave(snapshot, fetchMedia);

    expect(prepared.tracks[0].takes[0].mediaRef).toBe("take-1.webm");
    expect(media).toHaveLength(1);
    expect(media[0].ref).toBe("take-1.webm");
    expect(media[0].mimeType).toBe("video/webm");
  });

  it("rewrites the Guide's mediaRef too", async () => {
    const snapshot = makeSnapshot({
      guide: { mediaRef: "blob:guide-ref", includeInMonitorMix: true, includeInMixdown: false },
    });
    const fetchMedia = async () => ({ bytes: new ArrayBuffer(4), mimeType: "audio/wav" });

    const { snapshot: prepared, media } = await prepareSnapshotForSave(snapshot, fetchMedia);

    expect(prepared.guide?.mediaRef).toBe("guide.wav");
    expect(media.map((m) => m.ref)).toEqual(["guide.wav"]);
  });

  it("fetches a shared mediaRef only once even if reused across Takes", async () => {
    let fetchCount = 0;
    const snapshot = makeSnapshot({
      tracks: [
        {
          id: "track-1",
          name: "Track 1",
          mute: false,
          solo: false,
          selectedTakeId: "take-1",
          takes: [
            { id: "take-1", trackId: "track-1", mediaRef: "shared-ref", offsetMs: 0, createdAt: 0 },
            { id: "take-2", trackId: "track-1", mediaRef: "shared-ref", offsetMs: 0, createdAt: 0 },
          ],
        },
      ],
    });
    const fetchMedia = async () => {
      fetchCount += 1;
      return { bytes: new ArrayBuffer(1), mimeType: "video/webm" };
    };

    await prepareSnapshotForSave(snapshot, fetchMedia);

    expect(fetchCount).toBe(1);
  });
});

describe("rehydrateSnapshot", () => {
  it("rewrites Take/Guide mediaRefs from stable file names back to fresh live refs", () => {
    const saved = {
      snapshot: makeSnapshot({
        tracks: [
          {
            id: "track-1",
            name: "Track 1",
            mute: false,
            solo: false,
            selectedTakeId: "take-1",
            takes: [
              { id: "take-1", trackId: "track-1", mediaRef: "take-1.webm", offsetMs: 0, createdAt: 0 },
            ],
          },
        ],
        guide: { mediaRef: "guide.wav", includeInMonitorMix: true, includeInMixdown: false },
      }),
      media: [
        { ref: "take-1.webm", bytes: new ArrayBuffer(2), mimeType: "video/webm" },
        { ref: "guide.wav", bytes: new ArrayBuffer(2), mimeType: "audio/wav" },
      ],
    };

    const createMediaRef = (bytes: ArrayBuffer, mimeType: string) =>
      `live-ref-for-${mimeType}-${bytes.byteLength}`;

    const rehydrated = rehydrateSnapshot(saved, createMediaRef);

    expect(rehydrated.tracks[0].takes[0].mediaRef).toBe("live-ref-for-video/webm-2");
    expect(rehydrated.guide?.mediaRef).toBe("live-ref-for-audio/wav-2");
  });

  it("throws when a referenced media file is missing", () => {
    const saved = {
      snapshot: makeSnapshot({
        guide: { mediaRef: "missing.wav", includeInMonitorMix: true, includeInMixdown: false },
      }),
      media: [],
    };

    expect(() => rehydrateSnapshot(saved, () => "ref")).toThrow();
  });
});

describe("projectNameFromPath", () => {
  it("names a Project after its project file, on either platform's paths", () => {
    expect(projectNameFromPath("C:\\Users\\me\\Music\\Danny Boy\\Danny Boy.mtproj")).toBe("Danny Boy");
    expect(projectNameFromPath("/Users/me/Music/Rain/Rain.MTPROJ")).toBe("Rain");
  });
});

describe("FakeProjectStorageAdapter", () => {
  it("round-trips a saved Project through save/load/list, by path", async () => {
    const adapter = new FakeProjectStorageAdapter();
    const snapshot = makeSnapshot({ id: "p1", name: "Song A" });

    await adapter.saveProject("/Music/Song A/Song A.mtproj", snapshot, []);

    expect(await adapter.loadProject("/Music/Song A/Song A.mtproj")).toEqual({ snapshot, media: [] });
    expect(await adapter.listProjects()).toEqual([
      { id: "p1", name: "Song A", path: "/Music/Song A/Song A.mtproj", updatedAt: 0 },
    ]);
    expect(await adapter.loadProject("/elsewhere.mtproj")).toBeNull();
  });

  it("lists the most recently saved Project first", async () => {
    const adapter = new FakeProjectStorageAdapter();
    await adapter.saveProject("/old.mtproj", makeSnapshot({ id: "old", createdAt: 1 }), []);
    await adapter.saveProject("/new.mtproj", makeSnapshot({ id: "new", createdAt: 2 }), []);

    expect((await adapter.listProjects()).map((p) => p.id)).toEqual(["new", "old"]);
  });

  it("renames a saved Project, moving it to a path named after it", async () => {
    const adapter = new FakeProjectStorageAdapter();
    await adapter.saveProject("/Music/Song A.mtproj", makeSnapshot({ id: "p1", name: "Song A" }), []);

    const newPath = await adapter.renameProject("/Music/Song A.mtproj", "Song B");

    expect(newPath).toBe("/Music/Song B.mtproj");
    expect((await adapter.loadProject(newPath))!.snapshot.name).toBe("Song B");
    expect(await adapter.loadProject("/Music/Song A.mtproj")).toBeNull();
  });

  it("deletes a saved Project", async () => {
    const adapter = new FakeProjectStorageAdapter();
    await adapter.saveProject("/p1.mtproj", makeSnapshot({ id: "p1" }), []);

    await adapter.deleteProject("/p1.mtproj");

    expect(await adapter.loadProject("/p1.mtproj")).toBeNull();
    expect(await adapter.listProjects()).toEqual([]);
    await expect(adapter.deleteProject("/p1.mtproj")).rejects.toThrow();
  });

  it("answers its dialogs with what was queued, then as cancelled", async () => {
    const adapter = new FakeProjectStorageAdapter();
    adapter.nextSaveLocations = ["/Music/Rain/Rain.mtproj"];
    adapter.nextProjectsToOpen = ["/Music/Song/Song.mtproj"];

    expect(await adapter.chooseSaveLocation("Rain", null)).toBe("/Music/Rain/Rain.mtproj");
    expect(await adapter.chooseSaveLocation("Rain", null)).toBeNull();
    expect(await adapter.chooseProjectToOpen()).toBe("/Music/Song/Song.mtproj");
    expect(await adapter.chooseProjectToOpen()).toBeNull();
  });
});
