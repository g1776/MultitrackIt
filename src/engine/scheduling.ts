import type {
  AudioGraphSchedule,
  PlaybackMixUpdate,
  PlaybackSchedule,
  PlaybackScheduleEntry,
} from "./adapters";
import type { Guide, Track, TrackId } from "./types";

/**
 * A Take reduced to just what's needed to schedule it for playback, before
 * offsets are normalized into a concrete `startAtMs`.
 */
export interface ScheduleInput {
  takeId: string;
  mediaRef: string;
  /** The Take's stored Offset (ms), signed, relative to the Project timeline. */
  offsetMs: number;
  volume: number;
  muted: boolean;
}

/**
 * Pure sync/offset computation: given a set of Takes with signed Offsets,
 * compute the schedule of when each should start relative to playback
 * start (`startAtMs`), which must never be negative (a schedule can't start
 * a Take before playback begins). A Take's Offset is used directly as its
 * `startAtMs` whenever every Offset in the set is already >= 0. If any
 * Offset is negative, the whole set is shifted forward by just enough to
 * bring the earliest Take to 0, preserving every Take's timing relative to
 * the others so sync is unaffected.
 *
 * Decoupled from Electron/DOM APIs so it can be unit-tested as pure logic
 * per the spec (assert the computed schedule, not real wall-clock audio).
 */
export function computePlaybackSchedule(inputs: ScheduleInput[]): PlaybackSchedule {
  if (inputs.length === 0) return { entries: [] };

  const shiftMs = offsetShiftMs(inputs.map((i) => i.offsetMs));
  const entries: PlaybackScheduleEntry[] = inputs.map((input) => ({
    takeId: input.takeId,
    mediaRef: input.mediaRef,
    startAtMs: input.offsetMs + shiftMs,
    volume: input.volume,
    muted: input.muted,
  }));

  return { entries };
}

/**
 * How far forward a set of signed Offsets must be shifted so the earliest
 * lands at 0, preserving relative timing. Shared by `computePlaybackSchedule`
 * and `computeGridLayout` so the visible grid and the audio it accompanies
 * are always normalized against the same zero point.
 */
export function offsetShiftMs(offsetsMs: number[]): number {
  if (offsetsMs.length === 0) return 0;
  const earliestOffsetMs = Math.min(...offsetsMs);
  return earliestOffsetMs < 0 ? -earliestOffsetMs : 0;
}

/**
 * Re-bases a schedule so playback begins `fromMs` into it: an entry that
 * hasn't started by then keeps its place, `fromMs` sooner; one already
 * under way starts immediately, that far into its media. Relative timing
 * between entries is untouched, so sync is unaffected. Pure, like the rest
 * of this file: the adapter just plays what it is given.
 */
export function seekSchedule(schedule: PlaybackSchedule, fromMs: number): PlaybackSchedule {
  if (!(fromMs > 0)) return schedule;
  return {
    entries: schedule.entries.map((entry) => {
      const intoEntryMs = fromMs - entry.startAtMs;
      return intoEntryMs > 0
        ? { ...entry, startAtMs: 0, mediaStartMs: (entry.mediaStartMs ?? 0) + intoEntryMs }
        : { ...entry, startAtMs: -intoEntryMs };
    }),
  };
}

/**
 * Which Tracks should be audible during playback, honoring solo (soloed
 * Tracks exclusively audible when any exist) and mute, and excluding Tracks
 * with no selected Take (nothing to play).
 */
export function selectAudibleTracks(tracks: Track[]): Track[] {
  const soloedTracks = tracks.filter((t) => t.solo);
  const candidates = soloedTracks.length > 0 ? soloedTracks : tracks;
  return candidates.filter((t) => !t.mute && t.selectedTakeId);
}

function scheduleInputsForTracks(
  tracks: Track[],
  levels: Map<TrackId, number>
): ScheduleInput[] {
  return selectAudibleTracks(tracks).map((track) => {
    const take = track.takes.find((t) => t.id === track.selectedTakeId)!;
    return {
      takeId: take.id,
      mediaRef: take.mediaRef,
      offsetMs: take.offsetMs,
      volume: levels.get(track.id) ?? 1,
      muted: false,
    };
  });
}

/** Whether a Track should be heard, honoring solo (exclusive when any Track is soloed) and mute. */
function isTrackAudible(tracks: Track[], track: Track): boolean {
  const anySoloed = tracks.some((t) => t.solo);
  return anySoloed ? track.solo : !track.mute;
}

/**
 * Monitor Mix schedule played while recording a new Take: the selected
 * Takes of previously recorded Tracks, offset-corrected and sync'd, at
 * their Monitor Mix levels, plus the Guide (if any) at its own Monitor Mix
 * level, offset by `monitorLatencyMs` the same way a prior Take's own
 * capture latency offsets it (see below). The Track currently being
 * recorded onto (`recordingTrackId`) is excluded so the performer only
 * hears prior parts. The Guide is included here even though it's excluded
 * from composite playback, since Monitor Mix is recording-only.
 *
 * `leadInMs` places the Project timeline's zero point — where the Guide's
 * first beat and every prior Take with Offset 0 sit — at capture start
 * rather than at lead-in start (see Project timeline, `CONTEXT.md`, ADR
 * 0003). Playing that schedule from the beginning of the lead-in is
 * deliberate: it gives the shared playback clock the padding interval to
 * prime while nothing is yet audible.
 *
 * It is added to each Offset *before* normalization, not to the finished
 * schedule, and that ordering is the whole point: a Take latency-corrected
 * to a negative Offset simply starts slightly inside the lead-in, where
 * there is now room for it, instead of dragging the entire mix later and
 * pushing t=0 past capture start. Normalization still catches an Offset
 * negative enough to precede the lead-in itself (only reachable by a
 * user-entered one), for which no earlier start exists to give.
 *
 * `monitorLatencyMs`, when given, is applied to the Guide's Offset the same
 * way a Take's own capture latency is applied to its Offset (negated, so a
 * late-arriving signal starts earlier to compensate). Without this, the
 * Guide always sits at Offset 0 while every prior Take carries whatever
 * latency was estimated for it, so overdubbing against the Guide and
 * overdubbing against a prior Take are two different references that
 * disagree by that estimate — even when the estimate itself is accurate.
 * Passing the same estimate used for the Take about to be recorded (i.e. the
 * latency measured for the most recently stopped capture) keeps the Guide
 * and every prior Take at one shared reference within this Monitor Mix,
 * regardless of the estimate's absolute accuracy.
 */
export function buildMonitorMixSchedule(
  tracks: Track[],
  guide: Guide | null,
  monitorMixLevels: Map<TrackId | "guide", number>,
  recordingTrackId: TrackId | undefined,
  leadInMs = 0,
  monitorLatencyMs?: number
): PlaybackSchedule {
  const otherTracks = recordingTrackId
    ? tracks.filter((t) => t.id !== recordingTrackId)
    : tracks;
  const inputs = scheduleInputsForTracks(otherTracks, monitorMixLevels);
  if (guide && guide.includeInMonitorMix) {
    inputs.push({
      takeId: "guide",
      mediaRef: guide.mediaRef,
      offsetMs: monitorLatencyMs ? -monitorLatencyMs : 0,
      volume: monitorMixLevels.get("guide") ?? 1,
      muted: false,
    });
  }
  return computePlaybackSchedule(
    inputs.map((input) => ({ ...input, offsetMs: input.offsetMs + leadInMs }))
  );
}

/**
 * Composite playback schedule: every Track with a selected Take, offset-
 * corrected and sync'd, at the given per-Track volume levels. Tracks that
 * aren't currently audible (per mute/solo) are included as muted entries
 * rather than omitted, so a schedule built once still has every Take's
 * element in sync and ready — toggling mute/solo later only needs to flip
 * `muted`/`volume` on an already-playing entry via `buildMixUpdates`,
 * instead of restarting or re-syncing playback. The Guide, if present, is
 * included the same way — always present as an entry, muted unless
 * `guide.includeInMixdown` is set — so toggling it live works identically
 * to toggling a Track's mute.
 */
export function buildCompositeSchedule(
  tracks: Track[],
  guide: Guide | null,
  levels: Map<TrackId | "guide", number>
): PlaybackSchedule {
  const inputs: ScheduleInput[] = tracks
    .filter((track) => track.selectedTakeId)
    .map((track) => {
      const take = track.takes.find((t) => t.id === track.selectedTakeId)!;
      return {
        takeId: take.id,
        mediaRef: take.mediaRef,
        offsetMs: take.offsetMs,
        volume: levels.get(track.id) ?? 1,
        muted: !isTrackAudible(tracks, track),
      };
    });
  if (guide) {
    inputs.push({
      takeId: "guide",
      mediaRef: guide.mediaRef,
      offsetMs: 0,
      volume: levels.get("guide") ?? 1,
      muted: !guide.includeInMixdown,
    });
  }
  return computePlaybackSchedule(inputs);
}

/**
 * Per-Take volume/muted values for all Tracks with a selected Take, plus the
 * Guide if present, reflecting current mute/solo, `includeInMixdown`, and
 * Monitor Mix levels — the live update to push to an already-playing
 * composite schedule via `PlaybackAdapter.updateMix`.
 */
export function buildMixUpdates(
  tracks: Track[],
  guide: Guide | null,
  levels: Map<TrackId | "guide", number>
): PlaybackMixUpdate[] {
  const updates: PlaybackMixUpdate[] = tracks
    .filter((track) => track.selectedTakeId)
    .map((track) => ({
      takeId: track.selectedTakeId!,
      volume: levels.get(track.id) ?? 1,
      muted: !isTrackAudible(tracks, track),
    }));
  if (guide) {
    updates.push({
      takeId: "guide",
      volume: levels.get("guide") ?? 1,
      muted: !guide.includeInMixdown,
    });
  }
  return updates;
}

/**
 * Translates a `PlaybackSchedule` (each entry's `startAtMs`, relative to
 * playback start) into `AudioContext` clock terms, relative to
 * `referenceTime` (an `AudioContext.currentTime` reading), so a real
 * `PlaybackAdapter` can schedule every Take/Guide off one shared graph
 * clock instead of independent element timers. `videoAnchorTime` is that
 * same `referenceTime` — the zero point a caller anchoring separate video
 * elements (e.g. the video grid) should start its own `startAtMs`-relative
 * timing from, so audio and video share one clock.
 *
 * Pure: no `AudioContext` is created or read here, only `referenceTime` is
 * taken as an input, so this stays unit-testable per the originating spec
 * without a real `AudioContext`.
 */
export function computeAudioGraphSchedule(
  schedule: PlaybackSchedule,
  referenceTime: number
): AudioGraphSchedule {
  const entries = schedule.entries.map((entry) => ({
    takeId: entry.takeId,
    mediaRef: entry.mediaRef,
    contextStartTime: referenceTime + entry.startAtMs / 1000,
    mediaStartTime: (entry.mediaStartMs ?? 0) / 1000,
    volume: entry.volume,
    muted: entry.muted,
  }));
  return { entries, videoAnchorTime: referenceTime };
}

/**
 * Near-square row/col dimensions for a grid holding `count` cells, filled
 * row-major. Shared by `computeGridLayout` and by callers (e.g. the
 * renderer) that need to size a grid extended with cells outside the
 * Track/Take model, such as a live in-progress recording's preview.
 */
export function computeGridDimensions(count: number): { rows: number; cols: number } {
  if (count === 0) return { rows: 0, cols: 0 };
  const cols = Math.ceil(Math.sqrt(count));
  const rows = Math.ceil(count / cols);
  return { rows, cols };
}

/** One Track's position within a simple static video grid Layout. */
export interface GridCell {
  trackId: TrackId;
  row: number;
  col: number;
  rows: number;
  cols: number;
  /** When this cell's video should start relative to playback start, offset-corrected and normalized the same way as the audio schedule (see `computePlaybackSchedule`). */
  startAtMs: number;
}

/**
 * Computes a simple static grid Layout: one cell per visible Track (audible
 * per solo/mute rules and having a selected Take), arranged into a
 * near-square grid, filled row-major. Each cell's `startAtMs` uses the same
 * offset normalization as `computePlaybackSchedule`, so a caller driving the
 * grid's video elements off it stays in sync with the audio.
 */
export function computeGridLayout(tracks: Track[]): GridCell[] {
  const visibleTracks = selectAudibleTracks(tracks);
  const count = visibleTracks.length;
  if (count === 0) return [];

  const { rows, cols } = computeGridDimensions(count);

  const offsetsMs = visibleTracks.map(
    (track) => track.takes.find((t) => t.id === track.selectedTakeId)?.offsetMs ?? 0
  );
  const shiftMs = offsetShiftMs(offsetsMs);

  return visibleTracks.map((track, index) => ({
    trackId: track.id,
    row: Math.floor(index / cols),
    col: index % cols,
    rows,
    cols,
    startAtMs: offsetsMs[index] + shiftMs,
  }));
}
