/**
 * The ruler's beat grid, as pure functions so snapping and tick density can
 * be tested without a DOM. Timeline zero is beat 1 of bar 1: the Guide's
 * first beat sits at t=0 (CONTEXT.md, Project timeline), so beats fall at
 * whole multiples of one beat from there.
 */

/** Length of one beat, in ms, at `bpm`. */
export function beatMs(bpm: number): number {
  return 60000 / bpm;
}

/**
 * Snaps a timeline position to the nearest beat (which includes every bar
 * start), never past `maxMs`: a beat beyond the end of the timeline is one
 * the ruler can't show, so it falls back to the last beat inside it.
 */
export function snapToBeat(ms: number, bpm: number, maxMs: number): number {
  const beat = beatMs(bpm);
  const beats = Math.max(0, Math.round(ms / beat));
  const lastBeat = Math.max(0, Math.floor(maxMs / beat));
  return Math.min(beats, lastBeat) * beat;
}

/** Narrowest a bar label may be before the ruler skips bars to make room. */
export const MIN_LABEL_PX = 36;
/** Closest two ticks may be before the ruler stops drawing them. */
export const MIN_TICK_PX = 6;

export interface RulerDensity {
  /** Label every Nth bar so labels never crowd. */
  labelStride: number;
  showBarTicks: boolean;
  showBeatTicks: boolean;
}

/** How much of the ruler's detail fits in `widthPx` for a `timelineMs`-long timeline. */
export function rulerDensity(
  widthPx: number,
  timelineMs: number,
  bpm: number,
  beatsPerBar: number
): RulerDensity {
  const pxPerMs = widthPx > 0 && timelineMs > 0 ? widthPx / timelineMs : 0;
  const beatPx = beatMs(bpm) * pxPerMs;
  const barPx = beatPx * beatsPerBar;
  return {
    labelStride: barPx > 0 ? Math.max(1, Math.ceil(MIN_LABEL_PX / barPx)) : 1,
    showBarTicks: barPx >= MIN_TICK_PX,
    showBeatTicks: beatPx >= MIN_TICK_PX,
  };
}

/** A position on the timeline as musicians say it: 1-based bar and beat. */
export interface BarBeat {
  bar: number;
  beat: number;
}

/** Which bar and beat a timeline position falls in. Zero is bar 1, beat 1. */
export function toBarBeat(ms: number, bpm: number, beatsPerBar: number): BarBeat {
  // The epsilon keeps a position computed as an exact beat multiple (which
  // can land a hair under it in floating point) on that beat, not the last.
  const wholeBeats = Math.max(0, Math.floor(ms / beatMs(bpm) + 1e-6));
  return { bar: Math.floor(wholeBeats / beatsPerBar) + 1, beat: (wholeBeats % beatsPerBar) + 1 };
}

/** The timeline position (ms) at the start of a 1-based bar and beat. */
export function fromBarBeat(bar: number, beat: number, bpm: number, beatsPerBar: number): number {
  return ((bar - 1) * beatsPerBar + (beat - 1)) * beatMs(bpm);
}

/**
 * Reads a typed position: either bar and beat ("3.2", "3 2", "3|2", or just
 * "3" for the bar's first beat) or a time ("1:23.4", "0:07"). Returns the
 * timeline position in ms, or null if the text isn't a position — including
 * a beat the bar doesn't have (beat 5 in 4/4), so a typo is refused rather
 * than silently landing somewhere else.
 */
export function parsePosition(text: string, bpm: number, beatsPerBar: number): number | null {
  const s = text.trim();

  const time = /^(\d+):(\d{1,2})(?:\.(\d+))?$/.exec(s);
  if (time) {
    const seconds = Number(time[2]);
    if (seconds >= 60) return null;
    return (Number(time[1]) * 60 + seconds + Number(`0.${time[3] ?? "0"}`)) * 1000;
  }

  const barBeat = /^(\d+)(?:\s*[\s.|,·]\s*(\d+))?$/.exec(s);
  if (barBeat) {
    const bar = Number(barBeat[1]);
    const beat = barBeat[2] === undefined ? 1 : Number(barBeat[2]);
    if (bar < 1 || beat < 1 || beat > beatsPerBar) return null;
    return fromBarBeat(bar, beat, bpm, beatsPerBar);
  }

  return null;
}
