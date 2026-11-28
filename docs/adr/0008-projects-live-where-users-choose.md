# 0008. Projects live where users choose: a folder holding a `.mtproj` file

## Status

Accepted

## Context

Until now every Project was saved to a hidden, app-owned location —
`%APPDATA%/multitrackit/projects/<id>/` holding `project.json` and a
`media/` folder — and found again only through the app's own list. A
performer could not choose where their recordings went, back them up or move
them to another machine with ordinary file tools, keep them on an external
drive, or open a Project from anywhere but that list. For a desktop app
whose output is irreplaceable recorded Takes, that falls short of what users
expect: a document lives where its owner puts it.

## Decision

**A saved Project is a folder holding a project file and its media.**

```
Documents/MultitrackIt/        <- default location, any folder may be chosen
  Danny Boy/
    Danny Boy.mtproj           <- the project file: JSON, as project.json was
    media/
      manifest.json
      take-….webm
      guide.webm
```

- **The project file is the Project's identity on disk.** A saved Project is
  addressed by its project file's path, not by its id. The id still exists
  inside the file, but no longer says where the Project is stored. File >
  Open picks a `.mtproj` file — the familiar DAW shape (Ableton, Reaper), and
  one that leaves room for double-click-to-open later via a file association.
- **The folder is created for the user.** The Save dialog asks for a name and
  a location; saving `X/Danny Boy.mtproj` creates `X/Danny Boy/Danny Boy.mtproj`
  so a Project's media never spills loose into the chosen folder. If the user
  navigates into a folder already named after the Project, that folder is
  used as-is. A different, non-empty folder of that name is never written
  into — the user is asked to choose another name or location.
- **The Project's name is its file name.** Saving under a name in the dialog
  names the Project.
- **Location is chosen on first Save, not at creation.** Creating a Project
  stays instant; its first Save (and every Save As) opens a native Save
  dialog defaulting to `Documents/MultitrackIt`. Until then it is an unsaved
  document, like an "Untitled" one in any editor.
- **The home screen lists recent Projects, not a folder's contents.** Since
  Projects can be anywhere, the app knows them only through its recent list
  (stored by path in `userData/recent.json`). Projects whose files have gone
  missing drop out of the list.
- **Existing Projects stay where they are.** Projects saved under the old
  layout (`userData/projects/<id>/project.json`) are not moved: they keep
  appearing on the home screen and open, save and delete as before. A
  `project.json` is treated as a project file like any `.mtproj`, with its
  `media/` beside it. Save As is how a user moves one somewhere visible.
- **Deleting moves to the Recycle Bin / Trash.** When the Project's folder
  holds nothing but its project file and `media/`, the whole folder goes;
  otherwise only those two, so nothing a user put alongside is touched.
- **The main process only touches paths it handed out.** Renderer requests to
  load, save, rename or delete name a path; the main process acts only on
  paths it produced itself — from its own dialogs, the recent list, or the
  old layout — never on an arbitrary path from IPC.

## Consequences

- Recorded work is ordinary files the user can see, back up, copy and move.
- A Project moved or renamed outside the app drops out of the recent list
  until it is opened again with File > Open.
- Two copies of a Project folder (e.g. one duplicated in Explorer) carry the
  same id. Nothing depends on ids being unique across Projects on disk any
  more, so this is harmless.
- The old `userData/projects` location remains readable indefinitely. Moving
  old Projects into the new layout is left to the user (Save As), by choice:
  nothing moves anyone's recordings without asking.
