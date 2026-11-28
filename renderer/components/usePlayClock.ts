import { useEffect, useRef } from "react";
import { playbackAdapter } from "../store/engine";
import { useTransportStore } from "../store/useTransportStore";

/**
 * The elapsed-time readout shared by the playhead and the timecode: seconds
 * on the playback AudioContext's clock since play/record began. A UI readout
 * of that clock from the moment the transport flips, not something anything
 * is scheduled from.
 *
 * The start is captured by a module-level subscription, not per consumer, so
 * every readout agrees and none depends on mounting before the transport
 * flips.
 */
let startedAt = 0;
/** Where on the Project timeline playback began: the cursor for "Play all", 0 for a recording. */
let startedFromMs = 0;
useTransportStore.subscribe((state, prev) => {
  const active = state.isPlaying || state.isRecording;
  const wasActive = prev.isPlaying || prev.isRecording;
  if (active && !wasActive) {
    startedAt = playbackAdapter.getAudioContext().currentTime;
    startedFromMs = state.isPlaying ? state.cursorMs : 0;
  }
});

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
    const ctx = playbackAdapter.getAudioContext();
    let raf = 0;
    const tick = () => {
      frameRef.current(startedFromMs + Math.max(0, (ctx.currentTime - startedAt) * 1000), true);
      raf = requestAnimationFrame(tick);
    };
    tick();
    return () => cancelAnimationFrame(raf);
  }, [active, cursorMs]);
}
