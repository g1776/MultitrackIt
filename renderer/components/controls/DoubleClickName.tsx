import { useEffect, useRef, useState } from "react";

/**
 * A name shown as plain text; double-click turns it into an input. Enter or
 * blur commits, Escape cancels.
 */
export function DoubleClickName({
  name,
  onRename,
  className = "",
}: {
  name: string;
  onRename: (name: string) => void;
  className?: string;
}) {
  const [editing, setEditing] = useState(false);
  const [draft, setDraft] = useState(name);
  const inputRef = useRef<HTMLInputElement>(null);

  useEffect(() => setDraft(name), [name]);
  useEffect(() => {
    if (editing) inputRef.current?.select();
  }, [editing]);

  function commit() {
    setEditing(false);
    if (draft.trim() && draft.trim() !== name) onRename(draft.trim());
    else setDraft(name);
  }

  if (editing) {
    return (
      <input
        ref={inputRef}
        className={`dc-name dc-name--editing ${className}`}
        value={draft}
        autoFocus
        aria-label={`Rename ${name}`}
        onChange={(e) => setDraft(e.target.value)}
        onBlur={commit}
        onKeyDown={(e) => {
          if (e.key === "Enter") e.currentTarget.blur();
          if (e.key === "Escape") {
            setDraft(name);
            setEditing(false);
          }
        }}
      />
    );
  }

  return (
    <span
      className={`dc-name ${className}`}
      title="Double-click to rename"
      onDoubleClick={() => setEditing(true)}
    >
      {name}
    </span>
  );
}
