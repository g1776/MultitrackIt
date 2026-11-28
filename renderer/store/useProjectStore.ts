import { create } from "zustand";
import type { Project } from "../../src/engine/types";
import type { ProjectSummary } from "../../src/persistence/types";
import { createBlobUrlMediaRef, fetchBlobUrlMedia } from "../../src/adapters/mediaCodec";
import { prepareSnapshotForSave, rehydrateSnapshot } from "../../src/persistence/projectPersistence";
import { projectFingerprint } from "../../src/persistence/unsavedChanges";
import { clampMonitorLevel } from "../../src/engine/monitorMix";
import { clampBpm } from "../../src/ui/tempoControls";
import { newProjectId } from "../../src/engine/RecordingEngine";
import type { ProjectSnapshot } from "../../src/persistence/types";
import { engine, storage } from "./engine";
import { useTransportStore } from "./useTransportStore";

interface ProjectState {
  project: Project | null;
  savedProjects: ProjectSummary[];
  monitorMixLevels: Record<string, number>;
  isSaving: boolean;
  error: string | null;
  /**
   * The open Project's fingerprint as of its last save, load, or creation —
   * what "no unsaved changes" means. Null when no Project is open.
   */
  savedFingerprint: string | null;
  /** True when the open Project differs from what was last saved (or loaded). Derived; never set directly. */
  isDirty: boolean;

  refreshProject: () => void;
  refreshSavedProjects: () => Promise<void>;
  createProject: (name: string, tempo: { bpm?: number; beatsPerBar?: number }) => void;
  saveProject: () => Promise<void>;
  /**
   * Saves a copy of the open Project under a new name and id, and carries on
   * in the copy — the original stays as it was last saved. Resolves true on
   * success.
   */
  saveProjectAs: (name: string) => Promise<boolean>;
  /** Renames the open Project. Like any other change, it's written on the next save. */
  renameProject: (name: string) => void;
  /** Renames a saved Project on disk (from the home screen, where none is open). */
  renameSavedProject: (id: string, name: string) => Promise<void>;
  /** Moves a saved Project to the Recycle Bin / Trash. Callers confirm first. */
  deleteSavedProject: (id: string) => Promise<void>;
  /** Whether the Save As dialog is showing — state here so the File menu can open it. */
  isSaveAsOpen: boolean;
  setSaveAsOpen: (open: boolean) => void;
  loadProject: (id: string) => Promise<void>;
  renameTrack: (trackId: string, name: string) => void;
  selectTake: (trackId: string, takeId: string) => void;
  importGuide: (mediaRef: string) => void;
  /** Removes an imported Guide. (The Metronome is removed with `setMetronomeEnabled(false)`.) */
  removeGuide: () => void;
  /** Changes tempo/time signature; while the Metronome is on, it silently follows (debounced). */
  setTempo: (changes: { bpm?: number; beatsPerBar?: number }) => void;
  /** The Metronome toggle: on generates a Metronome Guide at the Project's tempo, off removes it. */
  setMetronomeEnabled: (enabled: boolean) => void;
  setGuideIncludeInMonitorMix: (include: boolean) => void;
  setGuideIncludeInMixdown: (include: boolean) => void;
  setMonitorMixLevel: (targetId: string, level: number) => void;
  setTrackMuteSolo: (trackId: string, changes: { mute?: boolean; solo?: boolean }) => void;
  setTakeOffset: (takeId: string, offsetMs: number) => Promise<void>;
  clearError: () => void;
  /** Leaves the open Project for the home screen. Unsaved changes are discarded — callers confirm first. */
  closeProject: () => Promise<void>;
}

// Fixed rather than user-configurable: long enough to cover most songs, and
// simpler than asking the user to guess a duration before they've recorded
// anything to measure against.
const METRONOME_GUIDE_DURATION_MS = 5 * 60 * 1000;

// Tempo changes arrive in bursts (a held stepper, a drag-scrub), and each
// Metronome regeneration renders minutes of audio — so a burst regenerates
// once, after it settles, rather than once per BPM it passes through.
const METRONOME_REGENERATE_DEBOUNCE_MS = 250;
let pendingMetronomeRegenerate: ReturnType<typeof setTimeout> | undefined;

/** True when the Project's Guide is a generated Metronome rather than imported audio (ADR 0006). */
export function isMetronomeGuide(project: Project | null): boolean {
  return Boolean(project?.guide?.metronomeSchedule);
}

/**
 * Regenerates the Metronome Guide at the Project's current tempo, keeping the
 * old Guide's Monitor Mix / Mixdown flags (a fresh Guide would otherwise reset
 * them) and releasing the old Guide's audio. Success is deliberately silent
 * (ADR 0007): only a failure surfaces, through `error`.
 */
function regenerateMetronome(set: (partial: Partial<ProjectState>) => void): void {
  clearTimeout(pendingMetronomeRegenerate);
  pendingMetronomeRegenerate = undefined;
  const previous = engine.getActiveProject()?.guide ?? null;
  set({ error: null });
  try {
    const guide = engine.generateMetronomeGuide({ durationMs: METRONOME_GUIDE_DURATION_MS });
    if (previous) {
      guide.includeInMonitorMix = previous.includeInMonitorMix;
      guide.includeInMixdown = previous.includeInMixdown;
    }
  } catch (e) {
    set({ error: `Couldn't update the Metronome: ${(e as Error).message}` });
    return;
  }
  if (previous?.metronomeSchedule && previous.mediaRef.startsWith("blob:")) {
    URL.revokeObjectURL(previous.mediaRef);
  }
  set({ project: snapshotProject(engine.getActiveProject()) });
}

/**
 * Runs a debounced Metronome regeneration now, if one is waiting. Called
 * before anything starts a recording or playback, so a tempo change made
 * just beforehand is never played against a stale click.
 */
export function flushPendingMetronomeRegenerate(): void {
  if (pendingMetronomeRegenerate === undefined) return;
  regenerateMetronome(useProjectStore.setState);
}

// The engine mutates its Project (and Track array) in place, so a shallow
// `{ ...project }` copy still carries over the *same* `tracks` array
// reference across refreshes. Anything keyed off that reference for
// reactivity (e.g. the video grid's `useMemo(..., [tracks])`) would then
// never recompute after the first render. Cloning `tracks` (and each
// Track's own `takes`) gives every refresh a fresh reference to key off.
function snapshotProject(project: Project | null): Project | null {
  if (!project) return null;
  return { ...project, tracks: project.tracks.map((t) => ({ ...t, takes: [...t.takes] })) };
}

// Wraps every RecordingEngine mutation with the same refresh-project /
// surface-error pattern the renderer previously repeated by hand in App.tsx.
function guarded(set: (partial: Partial<ProjectState>) => void, fn: () => void): void {
  set({ error: null });
  try {
    fn();
  } catch (e) {
    set({ error: (e as Error).message });
    return;
  }
  set({ project: snapshotProject(engine.getActiveProject()) });
}

export const useProjectStore = create<ProjectState>((set, get) => ({
  project: null,
  savedProjects: [],
  monitorMixLevels: {},
  isSaving: false,
  error: null,
  savedFingerprint: null,
  isDirty: false,
  isSaveAsOpen: false,

  refreshProject: () => {
    set({ project: snapshotProject(engine.getActiveProject()) });
  },

  refreshSavedProjects: async () => {
    try {
      set({ savedProjects: await storage.listProjects() });
    } catch (e) {
      set({ error: (e as Error).message });
    }
  },

  createProject: (name, tempo) => {
    if (!name.trim()) return;
    set({ error: null });
    try {
      engine.createProject(name.trim(), tempo);
    } catch (e) {
      set({ error: (e as Error).message });
      return;
    }
    set({ monitorMixLevels: {}, savedFingerprint: currentFingerprint() });
    get().refreshProject();
  },

  saveProject: async () => {
    set({ error: null, isSaving: true });
    try {
      // A tempo change still waiting to regenerate the Metronome would
      // otherwise be saved against the stale click.
      flushPendingMetronomeRegenerate();
      const snapshot = engine.exportSnapshot();
      await writeSnapshot(snapshot);
      // Taken from what was actually written, so a change made while the
      // save was in flight still reads as unsaved afterwards.
      set({ savedFingerprint: projectFingerprint(snapshot) });
      await get().refreshSavedProjects();
    } catch (e) {
      set({ error: (e as Error).message });
    } finally {
      set({ isSaving: false });
    }
  },

  saveProjectAs: async (name) => {
    if (!name.trim()) return false;
    set({ error: null, isSaving: true });
    try {
      flushPendingMetronomeRegenerate();
      const identity = { id: newProjectId(), name: name.trim(), createdAt: Date.now() };
      const snapshot = { ...engine.exportSnapshot(), ...identity };
      // Written first, and the open Project only becomes the copy once that
      // succeeded — a failed Save As leaves you where you were.
      await writeSnapshot(snapshot);
      engine.adoptProjectIdentity(identity);
      set({ savedFingerprint: projectFingerprint(snapshot) });
      get().refreshProject();
      await get().refreshSavedProjects();
      return true;
    } catch (e) {
      set({ error: (e as Error).message });
      return false;
    } finally {
      set({ isSaving: false });
    }
  },

  renameProject: (name) => {
    if (!name.trim()) return;
    guarded(set, () => engine.renameProject(name));
  },

  renameSavedProject: async (id, name) => {
    if (!name.trim()) return;
    set({ error: null });
    try {
      await storage.renameProject(id, name.trim());
    } catch (e) {
      set({ error: `Couldn't rename the Project: ${(e as Error).message}` });
    }
    await get().refreshSavedProjects();
  },

  deleteSavedProject: async (id) => {
    set({ error: null });
    try {
      await storage.deleteProject(id);
    } catch (e) {
      set({ error: `Couldn't delete the Project: ${(e as Error).message}` });
    }
    await get().refreshSavedProjects();
  },

  setSaveAsOpen: (open) => set({ isSaveAsOpen: open }),

  loadProject: async (id) => {
    set({ error: null });
    try {
      if (engine.getStatus() !== "idle") await engine.stop();
      const saved = await storage.loadProject(id);
      if (!saved) throw new Error(`Project ${id} not found`);
      const snapshot = rehydrateSnapshot(saved, createBlobUrlMediaRef);
      engine.loadSnapshot(snapshot);
      set({
        monitorMixLevels: Object.fromEntries(snapshot.monitorMix.map((m) => [m.targetId, m.level])),
        savedFingerprint: currentFingerprint(),
      });
      useTransportStore.getState().reset();
      get().refreshProject();
    } catch (e) {
      set({ error: (e as Error).message });
    }
  },

  renameTrack: (trackId, name) => {
    if (!name.trim()) return;
    guarded(set, () => engine.renameTrack(trackId, name.trim()));
  },

  selectTake: (trackId, takeId) => guarded(set, () => engine.selectTake(trackId, takeId)),

  importGuide: (mediaRef) => {
    clearTimeout(pendingMetronomeRegenerate);
    pendingMetronomeRegenerate = undefined;
    guarded(set, () => engine.importGuide(mediaRef));
  },

  removeGuide: () => guarded(set, () => engine.clearGuide()),

  setTempo: (changes) => {
    const project = get().project;
    if (!project) return;
    const next = {
      bpm: changes.bpm === undefined ? undefined : clampBpm(changes.bpm, project.tempoBpm),
      beatsPerBar: changes.beatsPerBar,
    };
    if (next.bpm === project.tempoBpm) next.bpm = undefined;
    if (next.beatsPerBar === project.beatsPerBar) next.beatsPerBar = undefined;
    if (next.bpm === undefined && next.beatsPerBar === undefined) return;

    guarded(set, () => engine.setTempo(next));
    if (!isMetronomeGuide(engine.getActiveProject())) return;
    clearTimeout(pendingMetronomeRegenerate);
    pendingMetronomeRegenerate = setTimeout(
      () => regenerateMetronome(set),
      METRONOME_REGENERATE_DEBOUNCE_MS
    );
  },

  setMetronomeEnabled: (enabled) => {
    if (enabled) {
      regenerateMetronome(set);
      return;
    }
    clearTimeout(pendingMetronomeRegenerate);
    pendingMetronomeRegenerate = undefined;
    const guide = engine.getActiveProject()?.guide;
    if (!guide?.metronomeSchedule) return;
    guarded(set, () => engine.clearGuide());
    if (guide.mediaRef.startsWith("blob:")) URL.revokeObjectURL(guide.mediaRef);
  },

  setGuideIncludeInMonitorMix: (include) =>
    guarded(set, () => engine.setGuideIncludeInMonitorMix(include)),

  setGuideIncludeInMixdown: (include) =>
    guarded(set, () => engine.setGuideIncludeInMixdown(include)),

  setMonitorMixLevel: (targetId, level) => {
    const clamped = clampMonitorLevel(level);
    engine.setMonitorMixLevel(targetId, clamped);
    set((state) => ({ monitorMixLevels: { ...state.monitorMixLevels, [targetId]: clamped } }));
  },

  setTrackMuteSolo: (trackId, changes) =>
    guarded(set, () => engine.setTrackMuteSolo(trackId, changes)),

  setTakeOffset: async (takeId, offsetMs) => {
    set({ error: null });
    try {
      await engine.setTakeOffset(takeId, offsetMs);
      get().refreshProject();
    } catch (e) {
      set({ error: (e as Error).message });
    }
  },

  clearError: () => set({ error: null }),

  closeProject: async () => {
    clearTimeout(pendingMetronomeRegenerate);
    pendingMetronomeRegenerate = undefined;
    try {
      if (engine.getStatus() !== "idle") await engine.stop();
    } catch {
      // Leaving anyway — a failed stop shouldn't trap the user in the Project.
    }
    useTransportStore.getState().reset();
    set({ project: null, monitorMixLevels: {}, error: null, savedFingerprint: null, isSaveAsOpen: false });
    await get().refreshSavedProjects();
  },
}));

/** Writes a snapshot of live media (blob: URLs) to storage, under the snapshot's own id. */
async function writeSnapshot(snapshot: ProjectSnapshot): Promise<void> {
  const prepared = await prepareSnapshotForSave(snapshot, fetchBlobUrlMedia);
  await storage.saveProject(prepared.snapshot, prepared.media);
}

function currentFingerprint(): string | null {
  return engine.getActiveProject() ? projectFingerprint(engine.exportSnapshot()) : null;
}

// Every change to the open Project reaches the store as a new `project` or
// `monitorMixLevels` (or a new saved baseline), so recomputing `isDirty` on
// exactly those keeps it in step without each action having to remember to.
// Comparing against the engine's own snapshot, rather than flagging each
// action as dirtying, means undoing a change reads as clean again.
useProjectStore.subscribe((state, previous) => {
  if (
    state.project === previous.project &&
    state.monitorMixLevels === previous.monitorMixLevels &&
    state.savedFingerprint === previous.savedFingerprint
  ) {
    return;
  }
  const isDirty = state.project !== null && currentFingerprint() !== state.savedFingerprint;
  if (isDirty !== state.isDirty) useProjectStore.setState({ isDirty });
});
