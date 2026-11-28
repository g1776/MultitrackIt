# 0010. Dark neutral theme and tight geometry

## Status

Accepted. Supersedes the cream/paper palette and "warm" direction in ADR 0007;
that ADR's accent-plus-reserved-recording-red rule, Metronome toggle,
consolidated Monitor Mix and demoted Diagnostics all stand.

## Context

With the editor laid out like a DAW/video editor (ADR 0009), the warm cream
palette, large radii, shadows and 34px controls still read as a toy next to
pro tools. Footage and waveforms should carry the colour, not the chrome.

## Decision

- Dark, cool-neutral surface scale (app, raised, sunken, hover) with hairline
  borders; shadows only on floating layers (popovers, video tiles).
- One teal accent for primary actions and active state; recording-red stays
  reserved for armed/recording state.
- Tight geometry: 28px controls (24px small), 4/6/8px radii, 13px base UI
  text, tabular numerals.
- `color-scheme: dark` so native inputs, selects and scrollbars match.
- Token names keep their `paper`/`ink` spelling (read as surface/text) to
  avoid a repo-wide rename; values changed, rules did not.

## Consequences

- Almost entirely a token swap in `renderer/global.css`; no component changes.
- Not yet done: a timeline ruler/playhead, icon-first transport, video tile
  labels, a stage/lanes splitter.
