import { Music, Trash2, Upload } from "lucide-react";
import { isMetronomeGuide, useProjectStore } from "../store/useProjectStore";
import { useTransportStore } from "../store/useTransportStore";

/**
 * Imported Guides only (ADR 0007, #33): bring in a backing track or reference
 * audio. The Metronome — the other kind of Guide — is the toggle in the Tempo
 * & Metronome pill, and the Guide's Monitor Mix level and on/off live in the
 * Monitor Mix panel. A Project has one Guide, so importing replaces a
 * Metronome and vice versa.
 */
export function GuideSection() {
  const guide = useProjectStore((s) => s.project?.guide ?? null);
  const metronomeOn = useProjectStore((s) => isMetronomeGuide(s.project));
  const importGuide = useProjectStore((s) => s.importGuide);
  const removeGuide = useProjectStore((s) => s.removeGuide);
  const setGuideIncludeInMixdown = useProjectStore((s) => s.setGuideIncludeInMixdown);

  const isRecording = useTransportStore((s) => s.isRecording);
  const isPlaying = useTransportStore((s) => s.isPlaying);
  const leadInPhase = useTransportStore((s) => s.leadInPhase);
  const locked = isRecording || isPlaying || leadInPhase !== null;

  const importedGuide = guide && !metronomeOn ? guide : null;

  return (
    <section className="card" aria-labelledby="guide-title">
      <h3 className="section-title" id="guide-title">
        <Music size={14} aria-hidden /> Backing track
      </h3>
      <div className="guide__row">
        {importedGuide && <span className="value">Imported Guide</span>}
        <label className="file-button" aria-disabled={locked || undefined}>
          <Upload size={14} aria-hidden />
          {importedGuide ? "Replace…" : "Import audio…"}
          <input
            type="file"
            accept="audio/*"
            aria-label="Import Guide"
            disabled={locked}
            onChange={(e) => {
              const file = e.target.files?.[0];
              if (file) importGuide(URL.createObjectURL(file));
              e.target.value = "";
            }}
          />
        </label>
        {importedGuide && (
          <button type="button" className="btn--quiet btn--sm" onClick={removeGuide} disabled={locked}>
            <Trash2 size={14} aria-hidden /> Remove
          </button>
        )}
      </div>
      {importedGuide && (
        <label style={{ marginTop: "var(--space-3)" }}>
          <input
            type="checkbox"
            checked={importedGuide.includeInMixdown}
            onChange={(e) => setGuideIncludeInMixdown(e.target.checked)}
            aria-label="Include Guide in Mixdown"
          />
          Include in playback &amp; Mixdown
        </label>
      )}
      {metronomeOn && <p className="hint">Importing replaces the Metronome.</p>}
    </section>
  );
}
