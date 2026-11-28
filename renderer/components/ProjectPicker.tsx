import { useState } from "react";
import { FolderOpen, Plus, Stethoscope } from "lucide-react";
import { useProjectStore } from "../store/useProjectStore";
import { DEFAULT_BEATS_PER_BAR, DEFAULT_TEMPO_BPM } from "../../src/engine/RecordingEngine";
import { MAX_BPM, MIN_BPM } from "../../src/ui/tempoControls";

/**
 * The home screen: start a new Project or open a saved one, plus the only
 * door into Diagnostics (ADR 0007, #36) — kept deliberately low-key, since
 * it's a power-user/debugging tool rather than part of recording.
 */
export function ProjectPicker({ onOpenDiagnostics }: { onOpenDiagnostics: () => void }) {
  const [projectName, setProjectName] = useState("");
  // Kept as a string draft so the field can be cleared mid-retype. Tempo can
  // still be changed later from the Tempo & Metronome pill.
  const [bpm, setBpm] = useState(String(DEFAULT_TEMPO_BPM));
  const [beatsPerBar, setBeatsPerBar] = useState(DEFAULT_BEATS_PER_BAR);
  const savedProjects = useProjectStore((s) => s.savedProjects);
  const createProject = useProjectStore((s) => s.createProject);
  const loadProject = useProjectStore((s) => s.loadProject);

  return (
    <div className="picker">
      <section className="card picker__new" aria-labelledby="new-project-title">
        <h3 className="section-title" id="new-project-title">
          New Project
        </h3>
        <form
          className="picker__form"
          onSubmit={(e) => {
            e.preventDefault();
            createProject(projectName, { bpm: Number(bpm), beatsPerBar });
          }}
        >
          <input
            className="input-name"
            placeholder="Project name"
            aria-label="Project name"
            value={projectName}
            onChange={(e) => setProjectName(e.target.value)}
          />
          <div className="picker__row">
            <label>
              Tempo
              <input
                type="number"
                min={MIN_BPM}
                max={MAX_BPM}
                value={bpm}
                onChange={(e) => setBpm(e.target.value)}
                aria-label="Project tempo in BPM"
                className="input-numeric"
              />
              BPM
            </label>
            <label>
              Meter
              <select
                value={beatsPerBar}
                onChange={(e) => setBeatsPerBar(Number(e.target.value))}
                aria-label="Project beats per bar"
              >
                {[2, 3, 4, 5, 6, 7].map((n) => (
                  <option key={n} value={n}>
                    {n}/4
                  </option>
                ))}
              </select>
            </label>
          </div>
          <button type="submit" className="btn--primary" disabled={!projectName.trim()}>
            <Plus size={16} aria-hidden /> Create Project
          </button>
        </form>
      </section>

      {savedProjects.length > 0 && (
        <section className="card picker__saved" aria-labelledby="saved-projects-title">
          <h3 className="section-title" id="saved-projects-title">
            Saved Projects
          </h3>
          <ul className="project-list">
            {savedProjects.map((p) => (
              <li key={p.id}>
                {p.name}
                <button type="button" className="btn--sm" onClick={() => void loadProject(p.id)}>
                  <FolderOpen size={14} aria-hidden /> Open
                </button>
              </li>
            ))}
          </ul>
        </section>
      )}

      <div className="picker__footer">
        <button type="button" className="btn--quiet btn--sm" onClick={onOpenDiagnostics}>
          <Stethoscope size={14} aria-hidden /> Diagnostics
        </button>
      </div>
    </div>
  );
}
