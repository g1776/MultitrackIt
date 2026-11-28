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
- Update: lanes are now flush rows under a bar ruler (from the Project tempo
  and meter) with bar lines and a playhead. The playhead is a UI readout of
  the playback clock from the moment play/record starts, not something
  scheduling reads from.
- Update: the top bar's transport is a grouped, icon-only control (arm,
  record, play/stop; labels are tooltips) beside a monospace timecode, and
  each video tile carries its Track's name (a red dot while live). The
  playhead and timecode share one clock readout (`usePlayClock`).
- Update: a divider between the stage and the lanes resizes the lanes panel
  (drag, arrow keys, double-click to reset); the height is remembered in
  `localStorage`. Until dragged, the panel sizes to its lanes, capped at 38vh.
- Update: clicking the ruler moves a cursor (the timecode and playhead show
  it at rest) and "Play all" starts from there; clicking while playing
  restarts from the new spot. Seeking is engine-level, not UI-only:
  `play(fromMs)` re-bases the composite schedule (`seekSchedule`), so Takes
  already under way start immediately that far into their media, and the
  video grid is re-based the same way. A position is Project-timeline time;
  the engine converts it for the schedule's normalizing shift (negative
  Offsets). Seeking is ignored while recording or in the lead-in, and
  recording still starts at the timeline's zero.
- Transport keys work anywhere in an open Project (`useTransportShortcuts`):
  Space plays from the cursor or pauses where it is (and stops a recording in
  progress), Enter stops, Home returns to the start. Space is left alone
  where it already has a job (text fields, focused buttons, faders); Enter
  and Home act only when nothing is focused. Without Space handled, it
  scrolled the page.
- Play/Pause and Stop are separate. Pause has no engine support and needs
  none: it stops and keeps the cursor where playback was, and resuming is a
  seeked play from there. Stop returns the cursor to where the current run
  began (`runStartMs`, which moves with the cursor when it is placed by
  hand, and restarts at each resume). The Stop button is enabled while
  playing, or while paused away from that point.
- A "return to start" button (two triangles and a bar) sits beside play: it
  moves the cursor to 0, and while playing restarts from there.
- The ruler snaps: a click or drag lands on the nearest beat (bar starts are
  beats; hold Alt for free placement). It draws bar ticks and shorter beat
  ticks, dropping them when they would sit closer than a few pixels, and
  skips bar labels so they never crowd (`src/ui/timelineGrid.ts`). Dragging
  while playing moves the readouts with the pointer and restarts playback
  once, on release. The ruler's numbers are not selectable or clickable.
- The readout beside the transport shows bar | beat and time together,
  stepping through beats as it plays. Double-click it to type a position
  ("3.2" for bar 3 beat 2, or "1:23.4") and Enter jumps there; a beat the
  bar doesn't have is refused. Parsing/formatting lives in
  `src/ui/timelineGrid.ts` and is unit-tested.
- Known limit: a `<video>` element seeks to the nearest keyframe it can, so a
  seek can leave the grid's picture a fraction of a second off the audio; the
  audio, which is sample-scheduled, is exact.
- Not done: per-lane Monitor Mix level.
