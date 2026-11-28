import { describe, it, expect } from "vitest";
import path from "node:path";
import {
  MAX_RECENT,
  canTrashWholeFolder,
  layoutForChosenPath,
  mediaDirFor,
  parseRecent,
  pathKey,
  projectNameFromFile,
  renamedLayout,
  samePath,
  withRecentProject,
} from "./projectLayout";

const p = (...parts: string[]) => path.join(path.sep, ...parts);

describe("layoutForChosenPath", () => {
  it("gives the Project its own folder inside the chosen one", () => {
    expect(layoutForChosenPath(p("Music", "Danny Boy.mtproj"))).toEqual({
      folder: p("Music", "Danny Boy"),
      file: p("Music", "Danny Boy", "Danny Boy.mtproj"),
      name: "Danny Boy",
    });
  });

  it("uses a folder already named after the Project rather than nesting another", () => {
    expect(layoutForChosenPath(p("Music", "Danny Boy", "Danny Boy.mtproj")).folder).toBe(
      p("Music", "Danny Boy")
    );
  });

  it("adds the extension when the dialog didn't", () => {
    expect(layoutForChosenPath(p("Music", "Rain")).file).toBe(p("Music", "Rain", "Rain.mtproj"));
  });

  it("rejects a blank name", () => {
    expect(() => layoutForChosenPath(p("Music", ".mtproj"))).toThrow();
  });
});

describe("project file helpers", () => {
  it("puts media beside the project file", () => {
    expect(mediaDirFor(p("Music", "Song", "Song.mtproj"))).toBe(p("Music", "Song", "media"));
    expect(mediaDirFor(p("data", "projects", "id", "project.json"))).toBe(p("data", "projects", "id", "media"));
  });

  it("names a Project after its file", () => {
    expect(projectNameFromFile(p("Music", "Song", "Danny Boy.mtproj"))).toBe("Danny Boy");
  });
});

describe("canTrashWholeFolder", () => {
  it("allows it when the folder holds only the project file and its media", () => {
    expect(canTrashWholeFolder(["Song.mtproj", "media"], "Song.mtproj")).toBe(true);
    expect(canTrashWholeFolder(["Song.mtproj"], "Song.mtproj")).toBe(true);
  });

  it("refuses when anything else is in the folder", () => {
    expect(canTrashWholeFolder(["Song.mtproj", "media", "lyrics.txt"], "Song.mtproj")).toBe(false);
    expect(canTrashWholeFolder(["Song.mtproj", "Other.mtproj", "media"], "Song.mtproj")).toBe(false);
  });
});

describe("renamedLayout", () => {
  it("renames both the folder and the file of a Project in its own folder", () => {
    expect(renamedLayout(p("Music", "Song", "Song.mtproj"), "Rain")).toEqual({
      file: p("Music", "Rain", "Rain.mtproj"),
      folder: { from: p("Music", "Song"), to: p("Music", "Rain") },
    });
  });

  it("renames only the file of a Project in a folder named otherwise", () => {
    expect(renamedLayout(p("Music", "Takes", "Song.mtproj"), "Rain")).toEqual({
      file: p("Music", "Takes", "Rain.mtproj"),
      folder: null,
    });
  });

  it("leaves an old-layout project.json where it is", () => {
    const legacy = p("data", "projects", "project-1", "project.json");
    expect(renamedLayout(legacy, "Rain")).toEqual({ file: legacy, folder: null });
  });
});

describe("paths as keys", () => {
  it("ignores case except on Linux", () => {
    expect(pathKey(p("Music", "Song"), "win32")).toBe(pathKey(p("music", "SONG"), "win32"));
    expect(pathKey(p("Music", "Song"), "linux")).not.toBe(pathKey(p("music", "SONG"), "linux"));
  });

  it("normalizes . and .. segments", () => {
    expect(samePath(p("Music", "x", "..", "Song"), p("Music", "Song"))).toBe(true);
  });
});

describe("recent list", () => {
  it("moves a reopened Project to the top without duplicating it", () => {
    const entries = [
      { path: p("a.mtproj"), openedAt: 1 },
      { path: p("b.mtproj"), openedAt: 2 },
    ];
    expect(withRecentProject(entries, p("b.mtproj"), 3)).toEqual([
      { path: p("b.mtproj"), openedAt: 3 },
      { path: p("a.mtproj"), openedAt: 1 },
    ]);
  });

  it(`keeps at most ${MAX_RECENT}`, () => {
    let entries: { path: string; openedAt: number }[] = [];
    for (let i = 0; i < MAX_RECENT + 5; i++) entries = withRecentProject(entries, p(`${i}.mtproj`), i);
    expect(entries).toHaveLength(MAX_RECENT);
    expect(entries[0].path).toBe(p(`${MAX_RECENT + 4}.mtproj`));
  });

  it("reads path entries, and converts pre-ADR-0008 id entries to the old layout", () => {
    const legacyFileForId = (id: string) => p("data", "projects", id, "project.json");
    expect(
      parseRecent(
        [
          { path: p("Music", "Song", "Song.mtproj"), openedAt: 2 },
          { id: "project-1", openedAt: 1 },
          { id: "../escape", openedAt: 0 },
          { nonsense: true },
        ],
        legacyFileForId
      )
    ).toEqual([
      { path: p("Music", "Song", "Song.mtproj"), openedAt: 2 },
      { path: legacyFileForId("project-1"), openedAt: 1 },
    ]);
    expect(parseRecent("not a list", legacyFileForId)).toEqual([]);
  });
});
