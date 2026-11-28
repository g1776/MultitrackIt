import { Metronome } from "lucide-react";
import { isMetronomeGuide, useProjectStore } from "../store/useProjectStore";
import { useTransportStore } from "../store/useTransportStore";

/**
 * Metronome on/off. The Metronome is still a generated Guide underneath
 * (ADR 0006) — the toggle just generates or removes it. Locked while a
 * lead-in, recording, or playback is running.
 */
export function MetronomeToggle() {
  const metronomeOn = useProjectStore((s) => isMetronomeGuide(s.project));
  const setMetronomeEnabled = useProjectStore((s) => s.setMetronomeEnabled);
  const locked = useTransportStore((s) => s.isRecording || s.isPlaying || s.leadInPhase !== null);

  return (
    <button
      type="button"
      className="btn--quiet btn--sm btn--toggle"
      aria-pressed={metronomeOn}
      aria-label="Metronome"
      title={locked ? "Locked while recording or playing" : metronomeOn ? "Metronome on" : "Metronome off"}
      disabled={locked}
      onClick={() => setMetronomeEnabled(!metronomeOn)}
    >
      <Metronome size={14} aria-hidden /> Metronome
    </button>
  );
}
