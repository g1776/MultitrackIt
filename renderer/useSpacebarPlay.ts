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
 * Space plays/stops "Play all" from the cursor, as in any DAW or video
 * editor. Without this it falls through to the browser's default and scrolls
 * the page, which is what happened after clicking the ruler to seek. Leaves
 * Space alone wherever it already has a job (text fields, a focused button,
 * faders), and does nothing while recording or in the lead-in, where
 * starting playback isn't allowed.
 */
export function useSpacebarPlay() {
  useEffect(() => {
    function onKeyDown(e: KeyboardEvent) {
      if (e.code !== "Space" || e.repeat || e.ctrlKey || e.metaKey || e.altKey) return;
      if (claimsSpace(e.target)) return;

      // Only inside an open Project: the home screen is a normal page.
      const project = useProjectStore.getState().project;
      if (!project) return;

      // Keep the page/lanes from scrolling, whether or not there's anything to play.
      e.preventDefault();
      if (!project.tracks.some((t) => t.selectedTakeId)) return;
      const { isRecording, leadInPhase, playToggle } = useTransportStore.getState();
      if (isRecording || leadInPhase !== null) return;
      void playToggle();
    }
    window.addEventListener("keydown", onKeyDown);
    return () => window.removeEventListener("keydown", onKeyDown);
  }, []);
}
