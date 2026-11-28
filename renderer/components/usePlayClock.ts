import { useEffect, useRef } from "react";
import { currentPositionMs, useTransportStore } from "../store/useTransportStore";

/**
 * The position readout shared by the playhead and the timecode: where the
 * current run began plus the playback AudioContext's clock since (see
 * `currentPositionMs`). The run's start lives in the transport store, set at
 * the moment the transport flips, so every readout agrees and none depends
 * on mounting first.
 */

/**
 * While the user drags across the ruler during playback, the readouts follow
 * the pointer instead of the clock; playback itself only restarts from the
 * drop point (restarting on every pointer move would stutter). Null when not
 * scrubbing.
 */
let scrubMs: number | null = null;
export function setScrubMs(ms: number | null) {
  scrubMs = ms;
}

/**
 * Calls `onFrame(positionMs, running)` every animation frame while playing
 * or recording, where `positionMs` is the position on the Project timeline
 * (a seek's start included). Idle, it calls once with the cursor and
 * `running` false. Callers write to the DOM directly rather than
 * re-rendering 60 times a second.
 */
export function usePlayClock(onFrame: (positionMs: number, running: boolean) => void) {
  const active = useTransportStore((s) => s.isPlaying || s.isRecording);
  const cursorMs = useTransportStore((s) => s.cursorMs);
  const frameRef = useRef(onFrame);
  frameRef.current = onFrame;

  useEffect(() => {
    if (!active) {
      frameRef.current(cursorMs, false);
      return;
    }
    let raf = 0;
    const tick = () => {
      frameRef.current(scrubMs ?? currentPositionMs(useTransportStore.getState()), true);
      raf = requestAnimationFrame(tick);
    };
    tick();
    return () => cancelAnimationFrame(raf);
  }, [active, cursorMs]);
}
