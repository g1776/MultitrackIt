import { create } from "zustand";
import type { MetronomeClick } from "../../src/engine/metronome";
import { engine, playbackAdapter } from "./engine";
import { flushPendingMetronomeRegenerate, useProjectStore } from "./useProjectStore";

/**
 * Which phase of the recording lead-in is in progress, or null when none is:
 * "arming" (acquiring the capture device and waiting for it to be ready,
 * ADR 0005), the silent Count-in Padding ("getting-ready"), and the audible
 * Count-in are distinct states to the performer, so the UI can say which one
 * it is in. Arming is dead time ahead of the lead-in, not part of it, but is
 * surfaced through the same phase so one readout covers all of it.
 */
export type LeadInPhase = "arming" | "getting-ready" | "counting-in";

interface TransportState {
  isRecording: boolean;
  isPlaying: boolean;
  /**
   * Whether the capture device is currently held open (ADR 0005). Mirrored
   * from the engine's own armed state — see `onArmedChange` below — so an
   * "Arm"/"Disarm" control reflects what the device is actually doing, not
   * a UI-only preference.
   */
  isArmed: boolean;
  leadInPhase: LeadInPhase | null;
  /**
   * The beats of the Count-in now sounding, empty outside one. Captured from
   * the engine's own plan as the Count-in begins, so the UI displays the same
   * beats the engine sounds rather than a duration recomputed from tempo.
   */
  countInClicks: MetronomeClick[];
  recordingTrackId: string | undefined;
  livePreviewTrackId: string | undefined;
  /**
   * Where on the Project timeline "Play all" starts, in ms: set by clicking
   * the ruler, 0 otherwise. Stays put after playback stops, as in a DAW.
   */
  cursorMs: number;
  /**
   * Where the current (or last) run began on the Project timeline, in ms:
   * what Stop returns the cursor to. Moves with the cursor whenever it is
   * placed by hand, so Stop always means "back to where I last started from".
   */
  runStartMs: number;
  /** The playback AudioContext's clock (seconds) when the current run began; see `currentPositionMs`. */
  runStartedAtCtxSec: number;

  /**
   * Moves the cursor to `ms`. Idle, that only repositions where the next
   * play starts; while playing it restarts playback from there. Ignored
   * while recording or in the lead-in, which run against the timeline's
   * start.
   */
  seek: (ms: number) => Promise<void>;
  /** Plays from the cursor, or pauses where it is if already playing. */
  playToggle: () => Promise<void>;
  /**
   * Stops playback and puts the cursor back where the run began. When already
   * stopped or paused away from that point, just returns the cursor to it.
   */
  stop: () => Promise<void>;
  /** Arms the capture device if unarmed, or releases it if armed — an explicit act, not a preference (ADR 0005). */
  armToggle: () => Promise<void>;
  recordToggle: (trackId?: string) => Promise<void>;
  reset: () => void;
}

/**
 * Position on the Project timeline of a run in progress: where it began plus
 * the playback clock since. A readout of the AudioContext clock, not
 * something anything is scheduled from.
 */
export function currentPositionMs(state: Pick<TransportState, "runStartMs" | "runStartedAtCtxSec">): number {
  const elapsedMs = (playbackAdapter.getAudioContext().currentTime - state.runStartedAtCtxSec) * 1000;
  return state.runStartMs + Math.max(0, elapsedMs);
}

const ctxNowSec = () => playbackAdapter.getAudioContext().currentTime;

export const useTransportStore = create<TransportState>((set, get) => ({
  isRecording: false,
  isPlaying: false,
  isArmed: false,
  leadInPhase: null,
  countInClicks: [],
  recordingTrackId: undefined,
  livePreviewTrackId: undefined,
  cursorMs: 0,
  runStartMs: 0,
  runStartedAtCtxSec: 0,

  seek: async (ms) => {
    const { isRecording, leadInPhase, isPlaying } = get();
    if (isRecording || leadInPhase !== null) return;
    const cursorMs = Math.max(0, ms);
    if (!isPlaying) {
      // Placed by hand while stopped or paused: this is the new "back to" point.
      set({ cursorMs, runStartMs: cursorMs });
      return;
    }
    set({ cursorMs });
    try {
      await stopPlayback(); // restart from the new cursor
      await startPlayback();
    } catch (e) {
      useProjectStore.setState({ error: (e as Error).message });
    }
  },

  armToggle: async () => {
    useProjectStore.setState({ error: null });
    try {
      if (engine.isArmed()) {
        await engine.disarm();
      } else {
        await engine.arm();
      }
    } catch (e) {
      useProjectStore.setState({ error: (e as Error).message });
    }
  },

  recordToggle: async (trackId) => {
    const projectStore = useProjectStore.getState();
    useProjectStore.setState({ error: null });
    try {
      if (get().isRecording) {
        await engine.stopRecording();
        set({ isRecording: false, recordingTrackId: undefined, livePreviewTrackId: undefined });
      } else {
        flushPendingMetronomeRegenerate();
        await engine.recordTake(trackId);
        // trackId is undefined for "record onto a new Track" — resolve to
        // the Track the engine just created so the live preview knows which
        // grid cell it belongs to.
        const livePreviewTrackId = trackId ?? engine.getActiveProject()!.tracks.at(-1)!.id;
        set({
          isRecording: true,
          recordingTrackId: trackId,
          livePreviewTrackId,
          runStartMs: 0,
          runStartedAtCtxSec: ctxNowSec(),
        });
      }
      projectStore.refreshProject();
    } catch (e) {
      useProjectStore.setState({ error: (e as Error).message });
    }
  },

  playToggle: async () => {
    useProjectStore.setState({ error: null });
    try {
      if (get().isPlaying) {
        // Pause: there is no engine-level pause, so stop and remember where we
        // were — resuming is a seeked play from there.
        const position = currentPositionMs(get());
        await stopPlayback();
        set({ cursorMs: position });
      } else {
        await startPlayback();
      }
    } catch (e) {
      useProjectStore.setState({ error: (e as Error).message });
    }
  },

  stop: async () => {
    useProjectStore.setState({ error: null });
    try {
      if (get().isPlaying) await stopPlayback();
      set({ cursorMs: get().runStartMs });
    } catch (e) {
      useProjectStore.setState({ error: (e as Error).message });
    }
  },

  reset: () =>
    set({
      isRecording: false,
      isPlaying: false,
      isArmed: engine.isArmed(),
      leadInPhase: null,
      countInClicks: [],
      recordingTrackId: undefined,
      livePreviewTrackId: undefined,
      cursorMs: 0,
      runStartMs: 0,
    }),
}));

async function startPlayback() {
  flushPendingMetronomeRegenerate();
  const from = useTransportStore.getState().cursorMs;
  await engine.play(from);
  useTransportStore.setState({ isPlaying: true, runStartMs: from, runStartedAtCtxSec: ctxNowSec() });
}

async function stopPlayback() {
  await engine.stop();
  useTransportStore.setState({ isPlaying: false });
}

// The lead-in's phases all happen inside a single awaited recordTake call,
// so they're mirrored from the engine's own status rather than guessed at
// from timers here — the engine owns when arming ends, getting ready ends,
// and counting in begins, and the UI only reports it.
engine.onStatusChange((status) => {
  const leadInPhase =
    status === "arming" || status === "getting-ready" || status === "counting-in"
      ? status
      : null;
  if (useTransportStore.getState().leadInPhase === leadInPhase) return;
  useTransportStore.setState({
    leadInPhase,
    countInClicks: status === "counting-in" ? engine.getCountInPlan().clicks : [],
  });
});

// Armed is a persistent device state, not a phase of one recordTake call, so
// it's mirrored separately from status.
engine.onArmedChange((armed) => {
  useTransportStore.setState({ isArmed: armed });
});
