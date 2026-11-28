import { describe, it, expect, beforeEach } from "vitest";
import { projectFingerprint } from "./unsavedChanges";
import { RecordingEngine } from "../engine/RecordingEngine";
import { FakeCaptureAdapter, FakePlaybackAdapter } from "../engine/fakeAdapters";

const NO_LEAD_IN = { countInBars: 0, countInPaddingMs: 0, idleReleaseMs: 0 } as const;

describe("projectFingerprint", () => {
  let engine: RecordingEngine;
  let baseline: string;

  function current(): string {
    return projectFingerprint(engine.exportSnapshot());
  }

  beforeEach(() => {
    engine = new RecordingEngine(new FakeCaptureAdapter(), new FakePlaybackAdapter(), NO_LEAD_IN);
    engine.createProject("My Song");
    baseline = current();
  });

  it("is unchanged when nothing about the Project has changed", () => {
    expect(current()).toBe(baseline);
  });

  it("changes when a Take is recorded", async () => {
    await engine.recordTake(undefined);
    await engine.stopRecording();

    expect(current()).not.toBe(baseline);
  });

  it("changes when a Track is renamed, muted, or re-tempoed", async () => {
    await engine.recordTake(undefined);
    await engine.stopRecording();
    const afterTake = current();
    const trackId = engine.getActiveProject()!.tracks[0].id;

    engine.renameTrack(trackId, "Alto");
    const afterRename = current();
    engine.setTrackMuteSolo(trackId, { mute: true });
    const afterMute = current();
    engine.setTempo({ bpm: 140 });

    expect(new Set([afterTake, afterRename, afterMute, current()]).size).toBe(4);
  });

  it("changes when a Monitor Mix level moves, and matches again once it's moved back", () => {
    engine.setMonitorMixLevel("guide", 0.3);
    const saved = current();
    engine.setMonitorMixLevel("guide", 0.6);
    const moved = current();
    engine.setMonitorMixLevel("guide", 0.3);

    expect(saved).not.toBe(baseline);
    expect(moved).not.toBe(saved);
    expect(current()).toBe(saved);
  });

  it("ignores the order Monitor Mix levels happen to be stored in", () => {
    const snapshot = {
      ...engine.exportSnapshot(),
      monitorMix: [
        { targetId: "a", level: 0.5 },
        { targetId: "b", level: 0.7 },
      ],
    };
    const reordered = { ...snapshot, monitorMix: [...snapshot.monitorMix].reverse() };

    expect(projectFingerprint(reordered)).toBe(projectFingerprint(snapshot));
  });

  it("matches across a reload of the same snapshot", () => {
    const fresh = new RecordingEngine(new FakeCaptureAdapter(), new FakePlaybackAdapter(), NO_LEAD_IN);
    fresh.loadSnapshot(engine.exportSnapshot());

    expect(projectFingerprint(fresh.exportSnapshot())).toBe(baseline);
  });
});
