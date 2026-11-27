/**
 * Monitor Mix level helpers shared by the engine and the Monitor Mix panel
 * (ADR 0007, #34).
 */

/** Silence. */
export const MIN_MONITOR_LEVEL = 0;
/** Unity gain — faders never boost above what was recorded. */
export const MAX_MONITOR_LEVEL = 1;
/** Level a target plays at when it has never been set. */
export const DEFAULT_MONITOR_LEVEL = 1;

/**
 * Reserved Monitor Mix target id for the Master level: an overall gain
 * applied on top of every Track's and the Guide's own level. Stored in the
 * same per-target map as those levels so it persists with the Project's
 * snapshot without a new field; Track ids are always engine-generated
 * (`track-N`), so they can never collide with it.
 */
export const MASTER_MONITOR_TARGET = "master";

/** Clamps a fader/requested level into [MIN_MONITOR_LEVEL, MAX_MONITOR_LEVEL]. Non-finite input is treated as silence. */
export function clampMonitorLevel(level: number): number {
  if (!Number.isFinite(level)) return MIN_MONITOR_LEVEL;
  return Math.min(MAX_MONITOR_LEVEL, Math.max(MIN_MONITOR_LEVEL, level));
}

/**
 * The per-target levels as they should actually be played: each Track's
 * and the Guide's own level multiplied by the Master level. The Master entry
 * itself is dropped, since it isn't a playable target. Targets that were
 * never set are left absent, so the schedulers' own defaulting still
 * applies — but then Master can't reach them, so a non-unity Master writes
 * an explicit entry for each id in `targetIds` that lacks one.
 */
export function applyMasterLevel<K extends string>(
  levels: ReadonlyMap<K | typeof MASTER_MONITOR_TARGET, number>,
  targetIds: readonly K[]
): Map<K, number> {
  const master = levels.get(MASTER_MONITOR_TARGET) ?? DEFAULT_MONITOR_LEVEL;
  const effective = new Map<K, number>();
  for (const [id, level] of levels) {
    if (id === MASTER_MONITOR_TARGET) continue;
    effective.set(id as K, level * master);
  }
  if (master !== DEFAULT_MONITOR_LEVEL) {
    for (const id of targetIds) {
      if (!effective.has(id)) effective.set(id, DEFAULT_MONITOR_LEVEL * master);
    }
  }
  return effective;
}
