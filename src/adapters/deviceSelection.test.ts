import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import { deviceConstraint, getSelectedDevice, setSelectedDevice } from "./deviceSelection";

describe("deviceSelection", () => {
  beforeEach(() => {
    const data = new Map<string, string>();
    vi.stubGlobal("localStorage", {
      getItem: (k: string) => data.get(k) ?? null,
      setItem: (k: string, v: string) => void data.set(k, v),
      removeItem: (k: string) => void data.delete(k),
    });
  });
  afterEach(() => vi.unstubAllGlobals());

  it("is unset until a device is chosen", () => {
    expect(getSelectedDevice("mic")).toBeUndefined();
    expect(deviceConstraint("mic")).toEqual({});
  });

  it("remembers a choice per kind and constrains to it exactly", () => {
    setSelectedDevice("mic", "usb-1");
    setSelectedDevice("speaker", "hdmi");
    expect(getSelectedDevice("mic")).toBe("usb-1");
    expect(getSelectedDevice("camera")).toBeUndefined();
    expect(deviceConstraint("mic")).toEqual({ deviceId: { exact: "usb-1" } });
  });

  it("clears a choice back to the system default", () => {
    setSelectedDevice("camera", "cam-2");
    setSelectedDevice("camera", undefined);
    expect(getSelectedDevice("camera")).toBeUndefined();
  });

  it("copes with no storage at all", () => {
    vi.stubGlobal("localStorage", undefined);
    expect(getSelectedDevice("mic")).toBeUndefined();
    expect(() => setSelectedDevice("mic", "x")).not.toThrow();
  });
});
