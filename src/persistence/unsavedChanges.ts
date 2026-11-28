import type { ProjectSnapshot } from "./types";

/**
 * A comparable fingerprint of everything a save would write for a Project.
 * The open Project has unsaved changes exactly when its current fingerprint
 * differs from the one taken when it was last saved, loaded, or created —
 * so a change that is later undone (a fader moved and moved back) reads as
 * clean again, rather than staying "dirty" once touched.
 *
 * Monitor Mix levels are sorted by target first: they live in a Map whose
 * insertion order says nothing about the Project, and two snapshots holding
 * the same levels must fingerprint the same.
 */
export function projectFingerprint(snapshot: ProjectSnapshot): string {
  const monitorMix = [...snapshot.monitorMix].sort((a, b) =>
    a.targetId < b.targetId ? -1 : a.targetId > b.targetId ? 1 : 0
  );
  return JSON.stringify({ ...snapshot, monitorMix });
}
