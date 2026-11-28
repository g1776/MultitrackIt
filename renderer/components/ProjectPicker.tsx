import { useRef, useState } from "react";
import { FolderOpen, Pencil, Plus, Stethoscope, Trash2 } from "lucide-react";
import { useProjectStore } from "../store/useProjectStore";
import { confirmDeleteProject } from "../menu/appWindow";
import type { ProjectSummary } from "../../src/persistence/types";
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
              <SavedProjectRow key={p.id} project={p} onOpen={() => void loadProject(p.id)} />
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

const savedAtFormat = new Intl.DateTimeFormat(undefined, { dateStyle: "medium", timeStyle: "short" });

/**
 * One saved Project: open it, rename it in place, or delete it (to the
 * Recycle Bin / Trash, after a confirm). The date tells apart Projects that
 * share a name.
 */
function SavedProjectRow({ project, onOpen }: { project: ProjectSummary; onOpen: () => void }) {
  const renameSavedProject = useProjectStore((s) => s.renameSavedProject);
  const deleteSavedProject = useProjectStore((s) => s.deleteSavedProject);
  const [draft, setDraft] = useState<string | null>(null);
  // Escape removes the field, which can itself fire a blur — this keeps that
  // blur from committing the rename Escape just cancelled.
  const cancelled = useRef(false);

  function startRename() {
    cancelled.current = false;
    setDraft(project.name);
  }

  function commitRename() {
    if (!cancelled.current && draft !== null && draft.trim() && draft.trim() !== project.name) {
      void renameSavedProject(project.id, draft);
    }
    setDraft(null);
  }

  async function remove() {
    if (await confirmDeleteProject(project.name)) await deleteSavedProject(project.id);
  }

  return (
    <li>
      <div className="project-list__info">
        {draft === null ? (
          <span className="project-list__name" title={project.name}>
            {project.name}
          </span>
        ) : (
          <input
            className="input-name"
            aria-label={`New name for ${project.name}`}
            value={draft}
            autoFocus
            onFocus={(e) => e.currentTarget.select()}
            onChange={(e) => setDraft(e.target.value)}
            onBlur={commitRename}
            onKeyDown={(e) => {
              if (e.key === "Enter") e.currentTarget.blur();
              if (e.key === "Escape") {
                cancelled.current = true;
                setDraft(null);
              }
            }}
          />
        )}
        <span className="project-list__date">Saved {savedAtFormat.format(project.updatedAt)}</span>
      </div>
      <div className="project-list__actions">
        <button
          type="button"
          className="btn--quiet btn--sm"
          onClick={startRename}
          aria-label={`Rename ${project.name}`}
          title="Rename"
        >
          <Pencil size={14} aria-hidden />
        </button>
        <button
          type="button"
          className="btn--quiet btn--sm"
          onClick={() => void remove()}
          aria-label={`Delete ${project.name}`}
          title="Delete"
        >
          <Trash2 size={14} aria-hidden />
        </button>
        <button type="button" className="btn--sm" onClick={onOpen}>
          <FolderOpen size={14} aria-hidden /> Open
        </button>
      </div>
    </li>
  );
}
