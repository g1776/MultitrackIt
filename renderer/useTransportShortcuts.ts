import { useEffect } from "react";
import { useProjectStore } from "./store/useProjectStore";
import { useTransportStore } from "./store/useTransportStore";

/** Elements where Space already means something (typing, pressing, sliding). */
function claimsSpace(target: EventTarget | null): boolean {
  if (!(target instanceof HTMLElement)) return false;
  return (
    target.isContentEditable ||
    target.closest("input, textarea, select, button, a[href], [role='slider'], [role='button']") !== null
  );
}

/**
 * Keyboard transport, as in any DAW or video editor, inside an open Project:
 *
 * - Space: play from the cursor, or pause where it is. While recording it
 *   stops the recording instead — the key people reach for to end a take.
 * - Enter: stop, back to where the run began.
 * - Home: return to the start.
 *
 * Without Space handled here it falls through to the browser and scrolls the
 * page. Space is left alone wherever it already has a job (text fields, a
 * focused button, faders). Enter and Home act only when nothing is focused,
 * so they never steal them from a field or the position readout.
 */
export function useTransportShortcuts() {
  useEffect(() => {
    function onKeyDown(e: KeyboardEvent) {
      if (e.repeat || e.ctrlKey || e.metaKey || e.altKey) return;
      if (e.code !== "Space" && e.key !== "Enter" && e.key !== "Home") return;

      // Only inside an open Project: the home screen is a normal page.
      const project = useProjectStore.getState().project;
      if (!project) return;

      const transport = useTransportStore.getState();
      const idle = !transport.isRecording && transport.leadInPhase === null;

      if (e.code === "Space") {
        if (claimsSpace(e.target)) return;
        // Keep the page/lanes from scrolling, whether or not there's anything to do.
        e.preventDefault();
        if (transport.isRecording) return void transport.recordToggle();
        if (!idle) return; // arming / counting in: nothing to stop yet
        if (!project.tracks.some((t) => t.selectedTakeId)) return;
        return void transport.playToggle();
      }

      // Enter and Home: only when nothing has focus.
      if (e.target !== document.body || !idle) return;
      e.preventDefault();
      if (e.key === "Enter") void transport.stop();
      else void transport.seek(0);
    }
    window.addEventListener("keydown", onKeyDown);
    return () => window.removeEventListener("keydown", onKeyDown);
  }, []);
}
