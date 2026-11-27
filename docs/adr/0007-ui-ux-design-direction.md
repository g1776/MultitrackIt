# 0007. UI/UX design direction: warm, DAW-informed, not DAW-dense

## Status

Accepted

Does not reopen any prior ADR. In particular, ADR 0006's Metronome-as-Guide
model stands unchanged — this ADR only changes how that model is presented
in the UI (see Decision).

## Context

The recording/playback engine reached a stable MVP (multi-Take support,
Monitor Mix latency-aware offsets, a real diagnostics suite) while the UI
was built incrementally alongside it. Its only styling is the issue #14
legibility pass (`renderer/global.css`): a type scale, a spacing scale and
control sizing, deliberately with no color system, theming or stated
aesthetic, and explicitly written to be replaced by a later design pass.
Three concrete pain points surfaced once the
engine stopped being the bottleneck:

- **Metronome friction.** Per ADR 0006, a Metronome is a tool-generated
  Guide — correct and deliberate at the domain/engine level, but the *UI*
  exposes this as a literal "Generate Metronome Guide at N BPM" button that
  renders a fixed 5-minute file. A user experiences this as "I have to
  generate a thing" rather than "I flip a switch."
- **Scattered Monitor Mix.** Monitor Mix volume is a single mental task
  ("what do I hear in my headphones while recording") but is currently
  implemented as N+1 disconnected sliders — one per `TrackRow`, one in
  `GuideSection` — with no shared view of the whole mix.
- **No visual identity.** Beyond the #14 type and spacing scales, the app
  uses near-default HTML controls with no color system and no stated
  aesthetic direction. Combined with
  a dense, single-line `TrackRow` (name, take count, mute/solo, take
  selector, offset, record button, mix slider all in one row), the overall
  effect reads as unfinished and DAW-dense — at odds with this app's
  founding goal of being a simple grid+video multitrack tool *without* the
  complexity, or even the feeling of complexity, of learning a DAW.

This ADR was reached via a grilling session (`/grill-with-docs`) covering
visual identity, layout, and per-screen treatment, working from a survey of
the current renderer (`renderer/`, React 18 + TypeScript + Zustand, no
existing CSS framework or icon library).

## Decision

**Visual identity.** Warm neutral (cream/paper) base with a single
confident accent color — deep teal/forest green — reserved for primary
actions and active states. Recording-red stays reserved exclusively for
armed/recording state and is not reused elsewhere, so it stays unambiguous
against the accent. Per-track color coding is explicitly deferred as a
future optional layer, not part of this system. Typography is humanist
sans-serif, system-first (e.g. `Inter` with `system-ui` fallback) — no
display/brand face. Iconography adopts `lucide-react` as a new dependency
for transport and action icons (icon + label, not icon-only).

**Layout shell unchanged.** The existing two-pane shell (left controls
rail, right video stage) is retained. Redesign effort targets what lives
inside each pane, not the macro structure — the video grid stays the
dominant, stable visual surface since it's the emotional center of "this is
a recording of a performance." Video tiles are restyled (corners, shadow,
recording-state glow); grid *arrangement* logic is untouched.

**Metronome: UI fix, not a domain/engine change.** The Metronome remains a
tool-generated Guide exactly as ADR 0006 defines it — this ADR does not
reopen that model. The UI changes to a toggle: switching it on transparently
generates the underlying Guide, and changing tempo/meter while it's on
transparently regenerates it. The toggle is merged into one **Tempo &
Metronome** control cluster in the left rail, replacing the current split
between `TempoDisplay` and a metronome-generation button living inside
`GuideSection`. `GuideSection` narrows to imported Guides only.

**Monitor Mix: consolidated panel.** Per-`TrackRow`/`GuideSection` sliders
are replaced by a single dedicated Monitor Mix panel listing every Track and
the Guide together as fader-style controls — matching the single mental
task a user actually performs. Click-through from a video tile or track
card to its corresponding mixer entry is noted as a desirable future
interaction, not built now.

**Tracks: cards, not rows.** `TrackRow` is replaced by a card-based track
component (name, video thumbnail, actions) instead of a single dense
DAW-style line. Takes are shown as a visible take strip (chips) on each
card rather than hidden behind a dropdown, since comping between takes is a
core, frequent workflow and deserves to stay visible.

**Diagnostics demoted, not redesigned.** The Diagnostics entry point is
removed from the main recording screen's `Toolbar` entirely. The existing
button on the ProjectPicker/home screen becomes the only entry point, styled
as a low-hierarchy (secondary) action. `DiagnosticsPanel`
itself receives no bespoke redesign — it inherits the new color/type tokens
for consistency but stays a functional/power-user surface, matching its
role as a debugging tool (ADR 0004/0006) rather than part of the core
record-and-play experience.

**ProjectPicker: styled but minimal.** The home/project-picker screen picks
up the new visual system (color, type, spacing) and hosts the demoted
Diagnostics button, but is not treated as a design centerpiece — it's a
transient screen, not where users spend their time.

**Small polish items.** Recording/armed state gets a subtle animated pulse
on red (not static, not alarm-like). A new Project with zero tracks gets a
light-touch empty state (centered prompt + call-to-action) instead of a
blank grid.

## Consequences

- New dependency: `lucide-react`.
- `renderer/global.css` is replaced by the new token-based system, as its
  own header anticipates. The #14 type and spacing scales can carry over as
  the starting point for the new type and spacing tokens. Color tokens are
  new.
- `MonitorMixVolumeSlider` moves out of `TrackRow` and `GuideSection` and
  into the new Monitor Mix panel. It may be restyled as a fader, but its
  store wiring is reused rather than rewritten.
- `GuideSection`, `TrackRow`, `TrackList`, `TempoDisplay`, `Toolbar`,
  `DiagnosticsPanel`'s entry point, and `ProjectPicker` all get restructured
  or relocated; `App.tsx`'s two-pane shell and `VideoGrid`'s arrangement
  logic do not.
- No change to `CONTEXT.md` domain terms — Metronome, Guide, Monitor Mix,
  Track, Take all keep their existing definitions. This ADR is UI/visual
  scope only.
- A new Monitor Mix panel component and a Tempo & Metronome cluster
  component are new surface area the store (`useProjectStore`) needs to
  support cleanly, but no new store *concepts* are introduced — both read
  and write state (`monitorMixLevels`, tempo/guide fields) that already
  exists.
- Explicitly out of scope for this pass: `DiagnosticsPanel` internal
  redesign, video grid arrangement/resizing logic, per-track color coding,
  and click-through navigation from video/track to mixer entry. Any of
  these becoming real work later is new scope, not something this ADR left
  half-done.
