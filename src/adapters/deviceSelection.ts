/**
 * Which microphone, camera and speaker the user picked, remembered across
 * launches. An unset kind means "the system default". Read by the capture
 * adapters when they open a stream and by the playback adapter when it
 * creates its AudioContext, so a choice made before arming/playing applies
 * to the next acquisition; switching on the fly is the renderer's job
 * (re-arm, `setOutputDevice`).
 */
export type DeviceKind = "mic" | "camera" | "speaker";

const KEYS: Record<DeviceKind, string> = {
  mic: "multitrackit.micId",
  camera: "multitrackit.cameraId",
  speaker: "multitrackit.speakerId",
};

export function getSelectedDevice(kind: DeviceKind): string | undefined {
  try {
    return globalThis.localStorage?.getItem(KEYS[kind]) || undefined;
  } catch {
    return undefined;
  }
}

export function setSelectedDevice(kind: DeviceKind, id: string | undefined): void {
  try {
    if (id) globalThis.localStorage?.setItem(KEYS[kind], id);
    else globalThis.localStorage?.removeItem(KEYS[kind]);
  } catch {
    // Storage unavailable: the choice just won't outlive this session.
  }
}

/** `{ deviceId: { exact } }` for the saved device, or nothing for the default. */
export function deviceConstraint(kind: "mic" | "camera"): { deviceId: { exact: string } } | Record<string, never> {
  const id = getSelectedDevice(kind);
  return id ? { deviceId: { exact: id } } : {};
}
