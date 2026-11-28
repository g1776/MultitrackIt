import { useEffect, useRef, useState } from "react";
import { useProjectStore } from "../store/useProjectStore";

/**
 * Save As: names a copy of the open Project, saves it, and carries on in the
 * copy. A native <dialog> (modal, Escape to cancel) since Electron has no
 * native text-entry prompt. Opened from the toolbar or File > Save As.
 */
export function SaveAsDialog() {
  const isOpen = useProjectStore((s) => s.isSaveAsOpen);
  const setOpen = useProjectStore((s) => s.setSaveAsOpen);
  const projectName = useProjectStore((s) => s.project?.name ?? "");
  const isSaving = useProjectStore((s) => s.isSaving);
  const saveProjectAs = useProjectStore((s) => s.saveProjectAs);
  const dialogRef = useRef<HTMLDialogElement>(null);
  const inputRef = useRef<HTMLInputElement>(null);
  const [name, setName] = useState("");

  useEffect(() => {
    const dialog = dialogRef.current;
    if (!dialog) return;
    if (isOpen && !dialog.open) {
      setName(`${projectName} copy`);
      dialog.showModal();
      // After the name lands in the field, so the whole default is selected
      // and typing replaces it.
      requestAnimationFrame(() => inputRef.current?.select());
    } else if (!isOpen && dialog.open) {
      dialog.close();
    }
    // projectName deliberately omitted: the default is taken once, on open.
  }, [isOpen]);

  async function submit() {
    if (await saveProjectAs(name)) setOpen(false);
  }

  return (
    <dialog
      ref={dialogRef}
      className="dialog"
      aria-labelledby="save-as-title"
      // Escape closes the native dialog itself; keep the store in step.
      onClose={() => setOpen(false)}
    >
      <form
        method="dialog"
        className="dialog__form"
        onSubmit={(e) => {
          e.preventDefault();
          void submit();
        }}
      >
        <h3 className="section-title" id="save-as-title">
          Save As
        </h3>
        <p className="hint">
          Saves a copy and switches to it. "{projectName}" stays as it was last saved.
        </p>
        <input
          ref={inputRef}
          className="input-name"
          aria-label="New Project name"
          value={name}
          onChange={(e) => setName(e.target.value)}
        />
        <div className="dialog__actions">
          <button type="button" onClick={() => setOpen(false)}>
            Cancel
          </button>
          <button type="submit" className="btn--primary" disabled={!name.trim() || isSaving}>
            {isSaving ? "Saving…" : "Save"}
          </button>
        </div>
      </form>
    </dialog>
  );
}
