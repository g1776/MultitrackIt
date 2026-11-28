import type { ReactNode } from "react";
import { Headphones, Metronome, Music, Volume2, VolumeX } from "lucide-react";
import { DEFAULT_MONITOR_LEVEL, MASTER_MONITOR_TARGET } from "../../src/engine/monitorMix";
import { isMetronomeGuide, useProjectStore } from "../store/useProjectStore";
import { Fader } from "./controls/Fader";

/**
 * The consolidated Monitor Mix (ADR 0007, #34): every Track's fader in Track
 * order, a divider, then the Guide and Master together. What you hear in your
 * headphones is one task, so it's one panel rather than a slider per row.
 *
 * A Track strip's mute is the Track's own mute (the same state as the Track
 * card's M button). The Guide's is "include in Monitor Mix". Master scales
 * every other level and is stored alongside them in the Project's Monitor
 * Mix, so it saves and loads with the Project.
 */
export function MonitorMixPanel() {
  const tracks = useProjectStore((s) => s.project?.tracks ?? []);
  const guide = useProjectStore((s) => s.project?.guide ?? null);
  const guideIsMetronome = useProjectStore((s) => isMetronomeGuide(s.project));
  const levels = useProjectStore((s) => s.monitorMixLevels);
  const setMonitorMixLevel = useProjectStore((s) => s.setMonitorMixLevel);
  const setTrackMuteSolo = useProjectStore((s) => s.setTrackMuteSolo);
  const setGuideIncludeInMonitorMix = useProjectStore((s) => s.setGuideIncludeInMonitorMix);

  const levelOf = (id: string) => levels[id] ?? DEFAULT_MONITOR_LEVEL;

  return (
    <section className="card" aria-labelledby="monitor-mix-title">
      <h3 className="section-title" id="monitor-mix-title">
        <Headphones size={14} aria-hidden /> Monitor Mix
      </h3>
      <div className="mixer">
        {/* Tracks scroll on their own; Guide and Master stay pinned in view
            however many Tracks there are or however narrow the rail is. */}
        <div className="mixer__tracks">
          {tracks.length === 0 && <span className="mixer__empty">Tracks appear here as you record them.</span>}
          {tracks.map((track) => (
            <Strip
              key={track.id}
              name={<span>{track.name}</span>}
              title={track.name}
              level={levelOf(track.id)}
              muted={track.mute}
              onLevel={(level) => setMonitorMixLevel(track.id, level)}
              onMute={() => setTrackMuteSolo(track.id, { mute: !track.mute })}
              label={track.name}
            />
          ))}
        </div>

        <div className="mixer__divider" aria-hidden />

        <div className="mixer__fixed">
          {guide && (
            <Strip
              variant="guide"
              name={
                <>
                  {guideIsMetronome ? <Metronome size={12} aria-hidden /> : <Music size={12} aria-hidden />}
                  <span>Guide</span>
                </>
              }
              title={guideIsMetronome ? "Guide · Metronome" : "Guide · imported audio"}
              label="Guide"
              level={levelOf("guide")}
              muted={!guide.includeInMonitorMix}
              onLevel={(level) => setMonitorMixLevel("guide", level)}
              onMute={() => setGuideIncludeInMonitorMix(!guide.includeInMonitorMix)}
            />
          )}

          <Strip
            variant="master"
            name={<span>Master</span>}
            title="Master — scales every level in the mix"
            label="Master"
            level={levelOf(MASTER_MONITOR_TARGET)}
            onLevel={(level) => setMonitorMixLevel(MASTER_MONITOR_TARGET, level)}
          />
        </div>
      </div>
    </section>
  );
}

function Strip({
  name,
  title,
  label,
  level,
  muted = false,
  onLevel,
  onMute,
  variant = "track",
}: {
  name: ReactNode;
  title: string;
  label: string;
  level: number;
  muted?: boolean;
  onLevel: (level: number) => void;
  onMute?: () => void;
  variant?: "track" | "guide" | "master";
}) {
  return (
    <div className="strip">
      <span className="strip__name">
        <span className="strip__name-text" title={title}>
          {name}
        </span>
      </span>
      <Fader label={label} level={level} onChange={onLevel} variant={variant} muted={muted} />
      <span className="strip__level">{Math.round(level * 100)}%</span>
      {onMute ? (
        <button
          type="button"
          className="strip__mute"
          aria-pressed={muted}
          aria-label={`Mute ${label} in Monitor Mix`}
          title={muted ? "Unmute" : "Mute"}
          onClick={onMute}
        >
          {muted ? <VolumeX size={13} aria-hidden /> : <Volume2 size={13} aria-hidden />}
          {muted ? "Off" : "On"}
        </button>
      ) : (
        // Keeps Master's fader aligned with the others, which all have a button here.
        <span className="strip__mute" aria-hidden style={{ visibility: "hidden" }} />
      )}
    </div>
  );
}
