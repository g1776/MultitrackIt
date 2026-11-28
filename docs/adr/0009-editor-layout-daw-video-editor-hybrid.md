# 0009. Editor layout: thin top bar, video stage, DAW-style track lanes

## Status

Accepted. Supersedes the "Layout shell unchanged" and "Tracks: cards, not rows"
decisions in ADR 0007; the rest of that ADR (visual identity, Metronome toggle,
consolidated Monitor Mix, demoted Diagnostics) stands.

## Context

The left controls rail stacked the Project toolbar, tempo, Monitor Mix, Guide
and every Track card in one scrolling column, squeezing the video grid into
the remaining space. The app is closer to a DAW crossed with a video editor
than a form of controls beside a picture.

## Decision

Three horizontal bands, all sized to the viewport:

- **Top bar** (thin): back, Project title (double-click to rename), Save /
  Save As, the Tempo & Metronome pill, Mix and Backing popovers, then Arm,
  Record and Play all. The Count-in status shows here too.
- **Stage**: the video grid, unchanged, filling the middle.
- **Track lanes** along the bottom (scrolls when there are many Tracks). Each
  lane: thumbnail, name (double-click to rename), M/S, a red record dot (new
  Take on this Track), the active Take as a badge (`T1`, `T2`…; click to
  switch), a gear holding the advanced Offset, and the selected Take's
  waveform filling the rest of the row.

Monitor Mix and the imported-Guide controls move into popovers from the top
bar; their components are unchanged. All lane waveforms share one time scale
(the latest-ending selected Take) and are shifted by the Take's Offset, so
latency correction is visible.

## Consequences

- Take chips are replaced by the badge + popover; comping is one extra click.
- Waveforms are decoded in the renderer from each Take's media (cached per
  media ref), reusing the diagnostics `downsamplePeaks` reduction.
- Not done: a playhead, click-to-seek, per-lane Monitor Mix level.
