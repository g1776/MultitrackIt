import { Metronome, Minus, Plus } from "lucide-react";
import { isMetronomeGuide, useProjectStore } from "../store/useProjectStore";
import { useTransportStore } from "../store/useTransportStore";
import { HoldRepeatButton } from "./controls/HoldRepeatButton";
import { ScrubbableBpm } from "./controls/ScrubbableBpm";

const BEATS_PER_BAR_OPTIONS = [2, 3, 4, 5, 6, 7];

/**
 * The Tempo & Metronome cluster (ADR 0007, #33): one pill holding the
 * Metronome on/off toggle, the BPM, and the meter. The Metronome is still a
 * generated Guide underneath (ADR 0006) — the toggle just generates it, and
 * tempo/meter changes while it's on silently regenerate it. Locked while a
 * lead-in, recording, or playback is running, since those were planned
 * against the current tempo.
 */
export function TempoMetronome() {
  const tempoBpm = useProjectStore((s) => s.project?.tempoBpm);
  const beatsPerBar = useProjectStore((s) => s.project?.beatsPerBar);
  const metronomeOn = useProjectStore((s) => isMetronomeGuide(s.project));
  const setTempo = useProjectStore((s) => s.setTempo);
  const setMetronomeEnabled = useProjectStore((s) => s.setMetronomeEnabled);

  const isRecording = useTransportStore((s) => s.isRecording);
  const isPlaying = useTransportStore((s) => s.isPlaying);
  const leadInPhase = useTransportStore((s) => s.leadInPhase);
  const locked = isRecording || isPlaying || leadInPhase !== null;

  if (tempoBpm === undefined || beatsPerBar === undefined) return null;

  return (
    <div
      className={`tempo-pill${metronomeOn ? " tempo-pill--on" : ""}`}
      title={locked ? "Tempo is locked while recording or playing" : undefined}
    >
      <button
        type="button"
        className="tempo-pill__toggle"
        aria-pressed={metronomeOn}
        aria-label="Metronome"
        disabled={locked}
        onClick={() => setMetronomeEnabled(!metronomeOn)}
      >
        <Metronome size={18} aria-hidden />
        {metronomeOn ? "On" : "Off"}
      </button>

      <div className="tempo-pill__bpm">
        <HoldRepeatButton
          className="stepper-btn"
          aria-label="Decrease tempo (hold to keep going)"
          disabled={locked}
          onStep={() => setTempo({ bpm: (useProjectStore.getState().project?.tempoBpm ?? tempoBpm) - 1 })}
        >
          <Minus size={14} aria-hidden />
        </HoldRepeatButton>
        <ScrubbableBpm bpm={tempoBpm} disabled={locked} onChange={(bpm) => setTempo({ bpm })} />
        <HoldRepeatButton
          className="stepper-btn"
          aria-label="Increase tempo (hold to keep going)"
          disabled={locked}
          onStep={() => setTempo({ bpm: (useProjectStore.getState().project?.tempoBpm ?? tempoBpm) + 1 })}
        >
          <Plus size={14} aria-hidden />
        </HoldRepeatButton>
      </div>

      <select
        className="tempo-pill__meter"
        value={beatsPerBar}
        disabled={locked}
        aria-label="Beats per bar"
        onChange={(e) => setTempo({ beatsPerBar: Number(e.target.value) })}
      >
        {BEATS_PER_BAR_OPTIONS.map((n) => (
          <option key={n} value={n}>
            {n}/4
          </option>
        ))}
      </select>
    </div>
  );
}
