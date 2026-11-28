import { describe, it, expect } from "vitest";
import {
  clampBpm,
  holdRepeatDelayMs,
  parseBpmInput,
  resolveBpmScrub,
  HOLD_INITIAL_DELAY_MS,
  HOLD_MIN_INTERVAL_MS,
  HOLD_START_INTERVAL_MS,
  MAX_BPM,
  MIN_BPM,
} from "./tempoControls";

describe("clampBpm", () => {
  it("rounds to a whole BPM", () => {
    expect(clampBpm(120.4)).toBe(120);
    expect(clampBpm(120.6)).toBe(121);
  });

  it("clamps into the supported range", () => {
    expect(clampBpm(5)).toBe(MIN_BPM);
    expect(clampBpm(1000)).toBe(MAX_BPM);
  });

  it("falls back for non-finite input", () => {
    expect(clampBpm(Number.NaN, 100)).toBe(100);
  });
});

describe("holdRepeatDelayMs", () => {
  it("waits the initial delay after the immediate first step", () => {
    expect(holdRepeatDelayMs(1)).toBe(HOLD_INITIAL_DELAY_MS);
  });

  it("then repeats at the start interval", () => {
    expect(holdRepeatDelayMs(2)).toBe(HOLD_START_INTERVAL_MS);
  });

  it("accelerates the longer the hold goes on", () => {
    expect(holdRepeatDelayMs(3)).toBeLessThan(holdRepeatDelayMs(2));
    expect(holdRepeatDelayMs(6)).toBeLessThan(holdRepeatDelayMs(3));
  });

  it("never repeats faster than the floor", () => {
    expect(holdRepeatDelayMs(500)).toBe(HOLD_MIN_INTERVAL_MS);
  });
});

describe("resolveBpmScrub", () => {
  it("does not change the value for a click with no real movement", () => {
    expect(resolveBpmScrub(120, 2, -1)).toMatchObject({ isDragging: false, bpm: 120 });
  });

  it("dragging up makes it faster", () => {
    expect(resolveBpmScrub(120, 0, -40)).toMatchObject({ isDragging: true, axis: "vertical", bpm: 130 });
  });

  it("dragging down makes it slower", () => {
    expect(resolveBpmScrub(120, 0, 40).bpm).toBe(110);
  });

  it("dragging right makes it faster", () => {
    expect(resolveBpmScrub(120, 40, 0)).toMatchObject({ axis: "horizontal", bpm: 130 });
  });

  it("follows whichever axis has moved further", () => {
    // Mostly sideways with a little upward wobble: horizontal wins.
    expect(resolveBpmScrub(120, -40, -8)).toMatchObject({ axis: "horizontal", bpm: 110 });
    // Mostly vertical with sideways wobble: vertical wins.
    expect(resolveBpmScrub(120, 8, -40)).toMatchObject({ axis: "vertical", bpm: 130 });
  });

  it("clamps scrubbed values into range", () => {
    expect(resolveBpmScrub(290, 0, -400).bpm).toBe(MAX_BPM);
  });
});

describe("parseBpmInput", () => {
  it("parses and clamps a typed number", () => {
    expect(parseBpmInput(" 120 ")).toBe(120);
    expect(parseBpmInput("999")).toBe(MAX_BPM);
  });

  it("rejects empty or non-numeric text", () => {
    expect(parseBpmInput("")).toBeNull();
    expect(parseBpmInput("fast")).toBeNull();
  });
});
