import { useProjectStore } from "../store/useProjectStore";

/**
 * The song's tempo and meter, read-only: they are fixed when the Project is
 * created, so they read as an attribute of the song beside its title rather
 * than as controls.
 */
export function ProjectTempo() {
  const tempoBpm = useProjectStore((s) => s.project?.tempoBpm);
  const beatsPerBar = useProjectStore((s) => s.project?.beatsPerBar);
  if (tempoBpm === undefined || beatsPerBar === undefined) return null;

  return (
    <span className="project-tempo" title="Tempo and time signature, set when the song was created">
      <span>{tempoBpm} BPM</span>
      <span className="project-tempo__sep" aria-hidden>
        ·
      </span>
      <span>{beatsPerBar}/4</span>
    </span>
  );
}
