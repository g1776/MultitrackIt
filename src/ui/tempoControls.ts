/**
 * Pure interaction math for the Tempo & Metronome cluster (ADR 0007, #33):
 * BPM bounds, press-and-hold stepper timing, and drag-to-scrub. Kept out of
 * the React component so the behaviour can be tested directly, the same way
 * the engine's own logic is.
 */

/** Slowest tempo the UI will set. Matches the bounds ProjectPicker has always offered. */
export const MIN_BPM = 20;
/** Fastest tempo the UI will set. */
export const MAX_BPM = 300;

/** Rounds to a whole BPM and clamps into [MIN_BPM, MAX_BPM]. Non-finite input yields `fallback`. */
export function clampBpm(bpm: number, fallback: number = MIN_BPM): number {
  if (!Number.isFinite(bpm)) return fallback;
  return Math.min(MAX_BPM, Math.max(MIN_BPM, Math.round(bpm)));
}

/** Delay before the first repeat of a held stepper — long enough that a normal click never repeats. */
export const HOLD_INITIAL_DELAY_MS = 400;
/** Interval of the first repeat once a hold has started repeating. */
export const HOLD_START_INTERVAL_MS = 90;
/** How much each successive repeat shortens the interval, so a long hold accelerates. */
export const HOLD_ACCELERATION_MS = 6;
/** The fastest a held stepper will ever repeat. */
export const HOLD_MIN_INTERVAL_MS = 30;

/**
 * How long to wait before firing the next step of a held stepper, given how
 * many steps have already fired since the press. The press itself fires step
 * 1 immediately, so `stepsFired` is always >= 1 when this is asked:
 * after the first step comes the initial delay, then repeats that start at
 * `HOLD_START_INTERVAL_MS` and shorten by `HOLD_ACCELERATION_MS` each time,
 * floored at `HOLD_MIN_INTERVAL_MS`.
 */
export function holdRepeatDelayMs(stepsFired: number): number {
  if (stepsFired <= 1) return HOLD_INITIAL_DELAY_MS;
  const repeatIndex = stepsFired - 2; // 0 for the first repeat
  return Math.max(HOLD_MIN_INTERVAL_MS, HOLD_START_INTERVAL_MS - HOLD_ACCELERATION_MS * repeatIndex);
}

/** Pointer travel (px) before a press on the BPM value counts as a drag rather than a click. */
export const SCRUB_THRESHOLD_PX = 3;
/** Pointer travel (px) per 1 BPM of scrub. */
export const SCRUB_PX_PER_BPM = 4;

export type ScrubAxis = "vertical" | "horizontal";

export interface ScrubResult {
  /** False until the pointer has moved past `SCRUB_THRESHOLD_PX` — a plain click must not change the value. */
  isDragging: boolean;
  /** Which axis is driving the scrub: whichever has moved further since drag start. */
  axis: ScrubAxis;
  /** The BPM the scrub resolves to, clamped. Equal to `startBpm` while not dragging. */
  bpm: number;
}

/**
 * Resolves a drag on the BPM value to a new tempo. `dx`/`dy` are screen-space
 * deltas since the drag began (positive dx = right, positive dy = down, as
 * pointer events report them). Up and right both mean faster; the axis is
 * re-chosen on every move by whichever has travelled further, so a drag that
 * starts sideways and turns vertical follows the pointer naturally.
 */
export function resolveBpmScrub(startBpm: number, dx: number, dy: number): ScrubResult {
  const up = -dy;
  const axis: ScrubAxis = Math.abs(up) > Math.abs(dx) ? "vertical" : "horizontal";
  const travel = axis === "vertical" ? up : dx;
  const isDragging = Math.max(Math.abs(dx), Math.abs(dy)) > SCRUB_THRESHOLD_PX;
  if (!isDragging) return { isDragging, axis, bpm: startBpm };
  return { isDragging, axis, bpm: clampBpm(startBpm + Math.round(travel / SCRUB_PX_PER_BPM), startBpm) };
}

/** Parses typed BPM text. Returns null for anything that isn't a number, so the caller can keep the old value. */
export function parseBpmInput(text: string): number | null {
  const trimmed = text.trim();
  if (trimmed === "") return null;
  const parsed = Number(trimmed);
  return Number.isFinite(parsed) ? clampBpm(parsed) : null;
}
