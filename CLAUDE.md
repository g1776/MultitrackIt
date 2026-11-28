## Agent skills

### Issue tracker

Issues are tracked in GitHub Issues (g1776/MultitrackIt) via the `gh` CLI. See `docs/agents/issue-tracker.md`.

### Triage labels

Default label vocabulary: needs-triage, needs-info, ready-for-agent, ready-for-human, wontfix. See `docs/agents/triage-labels.md`.

### Domain docs

Single-context layout — root `CONTEXT.md` + `docs/adr/`. See `docs/agents/domain.md`.

## Running the app

- `npm run dev:electron` — the normal way to run the app while developing: starts the whole thing in dev mode (renderer dev server plus Electron).
- `npm start` — builds, then launches the production build.
- `npm run dev` — renderer only, in a browser; Electron-only features (project saving, native dialogs, menus) don't work there.
