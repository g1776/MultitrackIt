import { describe, it, expect } from "vitest";
import {
  beatMs,
  fromBarBeat,
  parsePosition,
  rulerDensity,
  snapToBeat,
  toBarBeat,
  MIN_LABEL_PX,
} from "./timelineGrid";

describe("beatMs", () => {
  it("is 60000 / bpm", () => {
    expect(beatMs(120)).toBe(500);
    expect(beatMs(60)).toBe(1000);
  });
});

describe("snapToBeat", () => {
  // 120 bpm: a beat every 500ms.
  it("snaps to the nearest beat", () => {
    expect(snapToBeat(740, 120, 10000)).toBe(500);
    expect(snapToBeat(760, 120, 10000)).toBe(1000);
  });

  it("lands exactly on bar starts, which are beats", () => {
    expect(snapToBeat(2010, 120, 10000)).toBe(2000); // bar 2 of 4/4 at 120bpm
  });

  it("snaps the very start to 0 and never goes negative", () => {
    expect(snapToBeat(100, 120, 10000)).toBe(0);
    expect(snapToBeat(-300, 120, 10000)).toBe(0);
  });

  it("falls back to the last beat inside the timeline rather than one past its end", () => {
    // Timeline ends at 2200ms; 2400 would round up to the beat at 2500, which is off the end.
    expect(snapToBeat(2400, 120, 2200)).toBe(2000);
  });
});

describe("rulerDensity", () => {
  it("shows every tick and labels every bar when there is plenty of room", () => {
    // 10s at 120bpm 4/4 across 1000px: 50px per beat, 200px per bar.
    expect(rulerDensity(1000, 10000, 120, 4)).toEqual({
      labelStride: 1,
      showBarTicks: true,
      showBeatTicks: true,
    });
  });

  it("drops beat ticks before bar ticks as the timeline gets long", () => {
    // 100s across 1000px: 5px per beat, 20px per bar.
    const d = rulerDensity(1000, 100000, 120, 4);
    expect(d.showBeatTicks).toBe(false);
    expect(d.showBarTicks).toBe(true);
  });

  it("skips bars in the labels so they are at least MIN_LABEL_PX apart", () => {
    const d = rulerDensity(1000, 100000, 120, 4); // 20px per bar
    expect(d.labelStride * 20).toBeGreaterThanOrEqual(MIN_LABEL_PX);
    expect((d.labelStride - 1) * 20).toBeLessThan(MIN_LABEL_PX);
  });

  it("falls back to labelling every bar before the ruler has been measured", () => {
    expect(rulerDensity(0, 10000, 120, 4).labelStride).toBe(1);
  });
});

describe("toBarBeat", () => {
  // 120bpm 4/4: a beat every 500ms, a bar every 2000ms.
  it("starts at bar 1, beat 1", () => {
    expect(toBarBeat(0, 120, 4)).toEqual({ bar: 1, beat: 1 });
  });

  it("steps through the beats of a bar and into the next", () => {
    expect(toBarBeat(499, 120, 4)).toEqual({ bar: 1, beat: 1 });
    expect(toBarBeat(500, 120, 4)).toEqual({ bar: 1, beat: 2 });
    expect(toBarBeat(1999, 120, 4)).toEqual({ bar: 1, beat: 4 });
    expect(toBarBeat(2000, 120, 4)).toEqual({ bar: 2, beat: 1 });
    expect(toBarBeat(4600, 120, 4)).toEqual({ bar: 3, beat: 2 });
  });

  it("respects the meter", () => {
    expect(toBarBeat(1500, 120, 3)).toEqual({ bar: 2, beat: 1 });
  });

  it("keeps an exact beat position on that beat despite floating point", () => {
    const bpm = 130; // a beat is 461.538...ms, never exactly representable
    const ms = fromBarBeat(3, 2, bpm, 4);
    expect(toBarBeat(ms, bpm, 4)).toEqual({ bar: 3, beat: 2 });
  });
});

describe("parsePosition", () => {
  it("reads bar and beat with any of the usual separators", () => {
    for (const text of ["3.2", "3 2", "3|2", "3,2", " 3 . 2 "]) {
      expect(parsePosition(text, 120, 4)).toBe(4500); // bar 3, beat 2: (2 bars * 4 + 1 beat) * 500ms
    }
  });

  it("reads a bare bar number as that bar's first beat", () => {
    expect(parsePosition("3", 120, 4)).toBe(4000);
  });

  it("reads a time as minutes:seconds with optional tenths", () => {
    expect(parsePosition("1:23.4", 120, 4)).toBe(83400);
    expect(parsePosition("0:07", 120, 4)).toBe(7000);
  });

  it("refuses a beat the bar doesn't have, a zero bar or beat, and non-positions", () => {
    expect(parsePosition("3.5", 120, 4)).toBeNull();
    expect(parsePosition("0", 120, 4)).toBeNull();
    expect(parsePosition("3.0", 120, 4)).toBeNull();
    expect(parsePosition("0:75", 120, 4)).toBeNull();
    expect(parsePosition("soon", 120, 4)).toBeNull();
    expect(parsePosition("", 120, 4)).toBeNull();
  });

  it("round-trips with toBarBeat", () => {
    const ms = parsePosition("5.3", 100, 4)!;
    expect(toBarBeat(ms, 100, 4)).toEqual({ bar: 5, beat: 3 });
  });
});
