import { describe, it, expect } from "vitest";
import { applyMasterLevel, clampMonitorLevel } from "./monitorMix";

describe("clampMonitorLevel", () => {
  it("passes through levels already in range", () => {
    expect(clampMonitorLevel(0.42)).toBe(0.42);
  });

  it("clamps into [0, 1]", () => {
    expect(clampMonitorLevel(-1)).toBe(0);
    expect(clampMonitorLevel(1.5)).toBe(1);
  });

  it("treats non-finite input as silence", () => {
    expect(clampMonitorLevel(Number.NaN)).toBe(0);
  });
});

describe("applyMasterLevel", () => {
  it("multiplies every target by Master and drops the Master entry itself", () => {
    const levels = new Map([
      ["track-1", 0.5],
      ["guide", 1],
      ["master", 0.5],
    ]);
    expect(applyMasterLevel(levels, ["track-1", "guide"])).toEqual(
      new Map([
        ["track-1", 0.25],
        ["guide", 0.5],
      ])
    );
  });

  it("fills in never-set targets when Master is not unity", () => {
    const levels = new Map([["master", 0.5]]);
    expect(applyMasterLevel(levels, ["track-1"]).get("track-1")).toBe(0.5);
  });

  it("leaves never-set targets absent at unity Master", () => {
    expect(applyMasterLevel(new Map(), ["track-1"]).has("track-1")).toBe(false);
  });
});
