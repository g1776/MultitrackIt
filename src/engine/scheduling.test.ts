import { describe, it, expect } from "vitest";
import {
  seekSchedule,
  computePlaybackSchedule,
  selectAudibleTracks,
  buildMonitorMixSchedule,
  buildCompositeSchedule,
  buildMixUpdates,
  computeGridLayout,
  computeGridDimensions,
  computeAudioGraphSchedule,
} from "./scheduling";
import type { Guide, Track } from "./types";

function makeTrack(overrides: Partial<Track> & { id: string }): Track {
  return {
    name: overrides.name ?? overrides.id,
    takes: overrides.takes ?? [],
    selectedTakeId: overrides.selectedTakeId ?? null,
    mute: overrides.mute ?? false,
    solo: overrides.solo ?? false,
    ...overrides,
  };
}

describe("computePlaybackSchedule", () => {
  it("returns an empty schedule for no inputs", () => {
    expect(computePlaybackSchedule([])).toEqual({ entries: [] });
  });

  it("uses offsets directly as startAtMs when all offsets are non-negative", () => {
    const schedule = computePlaybackSchedule([
      { takeId: "t1", mediaRef: "m1", offsetMs: 0, volume: 1, muted: false },
      { takeId: "t2", mediaRef: "m2", offsetMs: 250, volume: 1, muted: false },
    ]);
    expect(schedule.entries.map((e) => e.startAtMs)).toEqual([0, 250]);
  });

  it("normalizes negative offsets so the earliest Take starts at 0, preserving relative timing", () => {
    const schedule = computePlaybackSchedule([
      { takeId: "t1", mediaRef: "m1", offsetMs: -200, volume: 1, muted: false },
      { takeId: "t2", mediaRef: "m2", offsetMs: 0, volume: 1, muted: false },
      { takeId: "t3", mediaRef: "m3", offsetMs: 100, volume: 1, muted: false },
    ]);
    expect(schedule.entries.map((e) => e.startAtMs)).toEqual([0, 200, 300]);
  });

  it("keeps all Takes starting together when all offsets are equal (including all-zero)", () => {
    const schedule = computePlaybackSchedule([
      { takeId: "t1", mediaRef: "m1", offsetMs: 0, volume: 1, muted: false },
      { takeId: "t2", mediaRef: "m2", offsetMs: 0, volume: 1, muted: false },
    ]);
    expect(schedule.entries.map((e) => e.startAtMs)).toEqual([0, 0]);
  });

  it("normalizes a single negative-offset Take to start at 0", () => {
    const schedule = computePlaybackSchedule([
      { takeId: "t1", mediaRef: "m1", offsetMs: -500, volume: 1, muted: false },
    ]);
    expect(schedule.entries[0].startAtMs).toBe(0);
  });

  it("preserves volume, muted, and takeId/mediaRef on each entry", () => {
    const schedule = computePlaybackSchedule([
      { takeId: "t1", mediaRef: "m1", offsetMs: 0, volume: 0.5, muted: true },
    ]);
    expect(schedule.entries[0]).toEqual({
      takeId: "t1",
      mediaRef: "m1",
      startAtMs: 0,
      volume: 0.5,
      muted: true,
    });
  });
});

describe("selectAudibleTracks", () => {
  it("returns all Tracks when none are soloed", () => {
    const tracks = [
      makeTrack({ id: "a", selectedTakeId: "t1" }),
      makeTrack({ id: "b", selectedTakeId: "t2" }),
    ];
    expect(selectAudibleTracks(tracks).map((t) => t.id)).toEqual(["a", "b"]);
  });

  it("returns only soloed Tracks when at least one Track is soloed", () => {
    const tracks = [
      makeTrack({ id: "a", solo: true, selectedTakeId: "t1" }),
      makeTrack({ id: "b", selectedTakeId: "t2" }),
    ];
    expect(selectAudibleTracks(tracks).map((t) => t.id)).toEqual(["a"]);
  });

  it("excludes muted Tracks and Tracks with no selected Take", () => {
    const tracks = [
      makeTrack({ id: "a", mute: true, selectedTakeId: "take-a" }),
      makeTrack({ id: "b", selectedTakeId: null }),
      makeTrack({ id: "c", selectedTakeId: "take-c" }),
    ];
    expect(selectAudibleTracks(tracks).map((t) => t.id)).toEqual(["c"]);
  });

  it("returns an empty list for an empty Track list", () => {
    expect(selectAudibleTracks([])).toEqual([]);
  });
});

describe("buildMonitorMixSchedule", () => {
  const take = (id: string, trackId: string, offsetMs: number) => ({
    id,
    trackId,
    mediaRef: `media-${id}`,
    offsetMs,
    createdAt: 0,
  });

  it("schedules previously recorded Tracks' selected Takes, offset-corrected, excluding the Track being recorded", () => {
    const trackA = makeTrack({
      id: "a",
      takes: [take("take-a", "a", -100)],
      selectedTakeId: "take-a",
    });
    const trackB = makeTrack({
      id: "b",
      takes: [take("take-b", "b", 0)],
      selectedTakeId: "take-b",
    });
    const recordingTrack = makeTrack({ id: "c" });

    const schedule = buildMonitorMixSchedule(
      [trackA, trackB, recordingTrack],
      null,
      new Map(),
      "c"
    );

    expect(schedule.entries.map((e) => e.takeId)).toEqual(["take-a", "take-b"]);
    expect(schedule.entries.map((e) => e.startAtMs)).toEqual([0, 100]);
  });

  it("applies per-Track Monitor Mix levels as volume", () => {
    const trackA = makeTrack({
      id: "a",
      takes: [take("take-a", "a", 0)],
      selectedTakeId: "take-a",
    });
    const schedule = buildMonitorMixSchedule(
      [trackA],
      null,
      new Map([["a", 0.3]]),
      undefined
    );
    expect(schedule.entries[0].volume).toBe(0.3);
  });

  it("returns an empty schedule when there are no other recorded Tracks and no Guide", () => {
    const recordingTrack = makeTrack({ id: "c" });
    const schedule = buildMonitorMixSchedule([recordingTrack], null, new Map(), "c");
    expect(schedule.entries).toEqual([]);
  });

  it("includes the Guide at its Monitor Mix level, starting at 0", () => {
    const guide: Guide = { mediaRef: "guide-media", includeInMonitorMix: true, includeInMixdown: false };
    const schedule = buildMonitorMixSchedule(
      [],
      guide,
      new Map([["guide", 0.4]]),
      undefined
    );
    expect(schedule.entries).toEqual([
      { takeId: "guide", mediaRef: "guide-media", startAtMs: 0, volume: 0.4, muted: false },
    ]);
  });

  it("defaults the Guide's Monitor Mix volume to 1 when no level is set", () => {
    const guide: Guide = { mediaRef: "guide-media", includeInMonitorMix: true, includeInMixdown: false };
    const schedule = buildMonitorMixSchedule([], guide, new Map(), undefined);
    expect(schedule.entries[0].volume).toBe(1);
  });

  it("syncs the Guide alongside Track Takes, sharing the same negative-offset shift", () => {
    const guide: Guide = { mediaRef: "guide-media", includeInMonitorMix: true, includeInMixdown: false };
    const trackA = makeTrack({
      id: "a",
      takes: [take("take-a", "a", -100)],
      selectedTakeId: "take-a",
    });
    const schedule = buildMonitorMixSchedule([trackA], guide, new Map(), undefined);
    expect(schedule.entries.map((e) => ({ takeId: e.takeId, startAtMs: e.startAtMs }))).toEqual([
      { takeId: "take-a", startAtMs: 0 },
      { takeId: "guide", startAtMs: 100 },
    ]);
  });

  it("excludes the Guide when includeInMonitorMix is false", () => {
    const guide: Guide = { mediaRef: "guide-media", includeInMonitorMix: false, includeInMixdown: false };
    const schedule = buildMonitorMixSchedule([], guide, new Map(), undefined);
    expect(schedule.entries).toEqual([]);
  });

  it("delays the Guide by the lead-in so it begins at capture start rather than at lead-in start", () => {
    const guide: Guide = { mediaRef: "guide-media", includeInMonitorMix: true, includeInMixdown: false };
    const schedule = buildMonitorMixSchedule([], guide, new Map(), undefined, 3000);
    expect(schedule.entries[0].startAtMs).toBe(3000);
  });

  it("places timeline t=0 at capture start, letting a latency-corrected negative Offset start inside the lead-in", () => {
    const guide: Guide = { mediaRef: "guide-media", includeInMonitorMix: true, includeInMixdown: false };
    const trackA = makeTrack({
      id: "a",
      takes: [take("take-a", "a", -100)],
      selectedTakeId: "take-a",
    });
    const trackB = makeTrack({
      id: "b",
      takes: [take("take-b", "b", 50)],
      selectedTakeId: "take-b",
    });

    const schedule = buildMonitorMixSchedule([trackA, trackB], guide, new Map(), undefined, 3000);

    // The Guide (Offset 0) sits exactly at capture start; the negative Offset
    // starts 100ms earlier, inside the lead-in, dragging nothing with it.
    expect(schedule.entries.map((e) => e.startAtMs)).toEqual([2900, 3050, 3000]);
  });

  it("normalizes an Offset negative enough to precede the lead-in itself, preserving relative timing", () => {
    const trackA = makeTrack({
      id: "a",
      takes: [take("take-a", "a", -5000)],
      selectedTakeId: "take-a",
    });
    const trackB = makeTrack({
      id: "b",
      takes: [take("take-b", "b", 0)],
      selectedTakeId: "take-b",
    });

    const schedule = buildMonitorMixSchedule([trackA, trackB], null, new Map(), undefined, 3000);

    expect(schedule.entries.map((e) => e.startAtMs)).toEqual([0, 5000]);
  });
});

describe("buildCompositeSchedule", () => {
  const take = (id: string, trackId: string, offsetMs: number) => ({
    id,
    trackId,
    mediaRef: `media-${id}`,
    offsetMs,
    createdAt: 0,
  });

  it("schedules all audible Tracks' selected Takes together, offset-corrected", () => {
    const trackA = makeTrack({
      id: "a",
      takes: [take("take-a", "a", 50)],
      selectedTakeId: "take-a",
    });
    const trackB = makeTrack({
      id: "b",
      takes: [take("take-b", "b", -50)],
      selectedTakeId: "take-b",
    });
    const schedule = buildCompositeSchedule([trackA, trackB], null, new Map());
    expect(schedule.entries.map((e) => e.takeId)).toEqual(["take-a", "take-b"]);
    expect(schedule.entries.map((e) => e.startAtMs)).toEqual([100, 0]);
  });

  it("returns an empty schedule for an empty Track list and no Guide", () => {
    expect(buildCompositeSchedule([], null, new Map())).toEqual({ entries: [] });
  });

  it("includes muted/non-soloed Tracks as muted entries rather than omitting them, so playback stays in sync when mute/solo changes later", () => {
    const trackA = makeTrack({
      id: "a",
      takes: [take("take-a", "a", 0)],
      selectedTakeId: "take-a",
      mute: true,
    });
    const trackB = makeTrack({
      id: "b",
      takes: [take("take-b", "b", 0)],
      selectedTakeId: "take-b",
      solo: true,
    });
    const trackC = makeTrack({
      id: "c",
      takes: [take("take-c", "c", 0)],
      selectedTakeId: "take-c",
    });
    const schedule = buildCompositeSchedule([trackA, trackB, trackC], null, new Map());
    expect(schedule.entries.map((e) => ({ takeId: e.takeId, muted: e.muted }))).toEqual([
      { takeId: "take-a", muted: true },
      { takeId: "take-b", muted: false },
      { takeId: "take-c", muted: true },
    ]);
  });

  it("includes the Guide as a muted entry by default (excluded from Mixdown)", () => {
    const guide: Guide = { mediaRef: "guide-media", includeInMonitorMix: true, includeInMixdown: false };
    const schedule = buildCompositeSchedule([], guide, new Map());
    expect(schedule.entries).toEqual([
      { takeId: "guide", mediaRef: "guide-media", startAtMs: 0, volume: 1, muted: true },
    ]);
  });

  it("includes the Guide as an unmuted entry when includeInMixdown is set", () => {
    const guide: Guide = { mediaRef: "guide-media", includeInMonitorMix: true, includeInMixdown: true };
    const schedule = buildCompositeSchedule([], guide, new Map([["guide", 0.7]]));
    expect(schedule.entries).toEqual([
      { takeId: "guide", mediaRef: "guide-media", startAtMs: 0, volume: 0.7, muted: false },
    ]);
  });
});

describe("buildMixUpdates", () => {
  it("computes muted/volume per Track honoring solo exclusivity and mute", () => {
    const trackA = makeTrack({ id: "a", selectedTakeId: "take-a", mute: true });
    const trackB = makeTrack({ id: "b", selectedTakeId: "take-b", solo: true });
    const trackC = makeTrack({ id: "c", selectedTakeId: "take-c" });
    const updates = buildMixUpdates(
      [trackA, trackB, trackC],
      null,
      new Map([["b", 0.5]])
    );
    expect(updates).toEqual([
      { takeId: "take-a", volume: 1, muted: true },
      { takeId: "take-b", volume: 0.5, muted: false },
      { takeId: "take-c", volume: 1, muted: true },
    ]);
  });

  it("skips Tracks with no selected Take", () => {
    const track = makeTrack({ id: "a", selectedTakeId: null });
    expect(buildMixUpdates([track], null, new Map())).toEqual([]);
  });

  it("includes a Guide update reflecting includeInMixdown", () => {
    const guide: Guide = { mediaRef: "guide-media", includeInMonitorMix: true, includeInMixdown: true };
    const updates = buildMixUpdates([], guide, new Map([["guide", 0.9]]));
    expect(updates).toEqual([{ takeId: "guide", volume: 0.9, muted: false }]);
  });
});

describe("computeGridLayout", () => {
  it("returns one cell per visible (audible) Track", () => {
    const tracks = [
      makeTrack({ id: "a", selectedTakeId: "t1" }),
      makeTrack({ id: "b", selectedTakeId: "t2" }),
      makeTrack({ id: "c", selectedTakeId: "t3", mute: true }),
    ];
    const layout = computeGridLayout(tracks);
    expect(layout.map((c) => c.trackId)).toEqual(["a", "b"]);
  });

  it("arranges cells into a near-square grid and reports shared row/col counts", () => {
    const tracks = [
      makeTrack({ id: "a", selectedTakeId: "t1" }),
      makeTrack({ id: "b", selectedTakeId: "t2" }),
      makeTrack({ id: "c", selectedTakeId: "t3" }),
    ];
    const layout = computeGridLayout(tracks);
    expect(layout).toEqual([
      { trackId: "a", row: 0, col: 0, rows: 2, cols: 2, startAtMs: 0 },
      { trackId: "b", row: 0, col: 1, rows: 2, cols: 2, startAtMs: 0 },
      { trackId: "c", row: 1, col: 0, rows: 2, cols: 2, startAtMs: 0 },
    ]);
  });

  it("returns an empty layout for an empty Track list", () => {
    expect(computeGridLayout([])).toEqual([]);
  });

  it("reports each cell's startAtMs using the same offset normalization as playback, so the grid stays in sync with the audio", () => {
    const tracks = [
      makeTrack({
        id: "a",
        selectedTakeId: "t1",
        takes: [{ id: "t1", trackId: "a", mediaRef: "m1", offsetMs: -200, createdAt: 0 }],
      }),
      makeTrack({
        id: "b",
        selectedTakeId: "t2",
        takes: [{ id: "t2", trackId: "b", mediaRef: "m2", offsetMs: 100, createdAt: 0 }],
      }),
    ];
    const layout = computeGridLayout(tracks);
    expect(layout.map((c) => ({ trackId: c.trackId, startAtMs: c.startAtMs }))).toEqual([
      { trackId: "a", startAtMs: 0 },
      { trackId: "b", startAtMs: 300 },
    ]);
  });
});

describe("computeAudioGraphSchedule", () => {
  it("returns an empty entries list for an empty schedule, anchored at referenceTime", () => {
    const graphSchedule = computeAudioGraphSchedule({ entries: [] }, 10);
    expect(graphSchedule).toEqual({ entries: [], videoAnchorTime: 10 });
  });

  it("converts each entry's startAtMs (ms) into a contextStartTime (seconds) relative to referenceTime", () => {
    const schedule = {
      entries: [
        { takeId: "t1", mediaRef: "m1", startAtMs: 0, volume: 1, muted: false },
        { takeId: "t2", mediaRef: "m2", startAtMs: 250, volume: 0.5, muted: true },
      ],
    };
    const graphSchedule = computeAudioGraphSchedule(schedule, 5);
    expect(graphSchedule.entries).toEqual([
      { takeId: "t1", mediaRef: "m1", contextStartTime: 5, mediaStartTime: 0, volume: 1, muted: false },
      { takeId: "t2", mediaRef: "m2", contextStartTime: 5.25, mediaStartTime: 0, volume: 0.5, muted: true },
    ]);
  });

  it("sets videoAnchorTime to referenceTime, the same zero point every entry's contextStartTime is relative to", () => {
    const schedule = {
      entries: [{ takeId: "t1", mediaRef: "m1", startAtMs: 0, volume: 1, muted: false }],
    };
    expect(computeAudioGraphSchedule(schedule, 42).videoAnchorTime).toBe(42);
  });
});

describe("seekSchedule", () => {
  const entry = (takeId: string, startAtMs: number) => ({
    takeId,
    mediaRef: `m-${takeId}`,
    startAtMs,
    volume: 1,
    muted: false,
  });

  it("returns the schedule unchanged for a seek of 0", () => {
    const schedule = { entries: [entry("a", 0), entry("b", 500)] };
    expect(seekSchedule(schedule, 0)).toBe(schedule);
  });

  it("starts an entry already under way immediately, that far into its media", () => {
    const { entries } = seekSchedule({ entries: [entry("a", 0), entry("b", 400)] }, 1000);
    expect(entries[0]).toMatchObject({ startAtMs: 0, mediaStartMs: 1000 });
    expect(entries[1]).toMatchObject({ startAtMs: 0, mediaStartMs: 600 });
  });

  it("keeps an entry that hasn't started yet, sooner by the seek, from the start of its media", () => {
    const { entries } = seekSchedule({ entries: [entry("a", 0), entry("late", 3000)] }, 1000);
    expect(entries[1].startAtMs).toBe(2000);
    expect(entries[1].mediaStartMs).toBeUndefined();
  });

  it("preserves the relative timing between entries", () => {
    const before = { entries: [entry("a", 200), entry("b", 900)] };
    const after = seekSchedule(before, 100);
    expect(after.entries[1].startAtMs - after.entries[0].startAtMs).toBe(700);
  });
});

describe("computeAudioGraphSchedule seeking", () => {
  it("carries an entry's mediaStartMs through as mediaStartTime in seconds", () => {
    const graph = computeAudioGraphSchedule(
      { entries: [{ takeId: "t", mediaRef: "m", startAtMs: 0, mediaStartMs: 1500, volume: 1, muted: false }] },
      2
    );
    expect(graph.entries[0].mediaStartTime).toBe(1.5);
  });
});

describe("computeGridDimensions", () => {
  it("returns zero rows/cols for zero cells", () => {
    expect(computeGridDimensions(0)).toEqual({ rows: 0, cols: 0 });
  });

  it("arranges cells into a near-square grid, matching computeGridLayout's own dimensions", () => {
    expect(computeGridDimensions(1)).toEqual({ rows: 1, cols: 1 });
    expect(computeGridDimensions(2)).toEqual({ rows: 1, cols: 2 });
    expect(computeGridDimensions(3)).toEqual({ rows: 2, cols: 2 });
    expect(computeGridDimensions(4)).toEqual({ rows: 2, cols: 2 });
    expect(computeGridDimensions(5)).toEqual({ rows: 2, cols: 3 });
  });
});
