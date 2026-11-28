import { useEffect, useRef, useState, type CSSProperties, type ReactNode } from "react";

/**
 * A button that opens a floating panel. The panel is `position: fixed` and
 * placed from the button's rect when it opens, so it escapes scrolling
 * containers (the track strip) instead of being clipped by them. Closes on
 * outside click or Escape.
 */
export function Popover({
  trigger,
  children,
  label,
  title,
  className = "btn--quiet btn--sm",
  side = "down",
  align = "start",
  disabled,
  width,
}: {
  trigger: ReactNode;
  children: ReactNode;
  label: string;
  title?: string;
  className?: string;
  side?: "down" | "up";
  align?: "start" | "end";
  disabled?: boolean;
  width?: number;
}) {
  const [pos, setPos] = useState<CSSProperties | null>(null);
  const rootRef = useRef<HTMLSpanElement>(null);
  const open = pos !== null;

  useEffect(() => {
    if (!open) return;
    const close = () => setPos(null);
    const onDown = (e: MouseEvent) => {
      if (!rootRef.current?.contains(e.target as Node)) close();
    };
    const onKey = (e: KeyboardEvent) => e.key === "Escape" && close();
    document.addEventListener("mousedown", onDown);
    document.addEventListener("keydown", onKey);
    window.addEventListener("resize", close);
    return () => {
      document.removeEventListener("mousedown", onDown);
      document.removeEventListener("keydown", onKey);
      window.removeEventListener("resize", close);
    };
  }, [open]);

  function toggle(button: HTMLButtonElement) {
    if (open) return setPos(null);
    const r = button.getBoundingClientRect();
    const style: CSSProperties = {};
    if (side === "down") style.top = r.bottom + 6;
    else style.bottom = window.innerHeight - r.top + 6;
    // Kept wholly on screen: a panel anchored near an edge slides inward.
    const w = Math.min(width ?? 240, window.innerWidth - 16);
    if (align === "start") style.left = Math.max(8, Math.min(r.left, window.innerWidth - w - 8));
    else style.right = Math.max(8, Math.min(window.innerWidth - r.right, window.innerWidth - w - 8));
    setPos(style);
  }

  return (
    <span className="popover" ref={rootRef}>
      <button
        type="button"
        className={className}
        aria-label={label}
        title={title ?? label}
        aria-expanded={open}
        disabled={disabled}
        onClick={(e) => toggle(e.currentTarget)}
      >
        {trigger}
      </button>
      {open && (
        <div className="popover__panel" style={{ ...pos, width }} role="dialog" aria-label={label}>
          {children}
        </div>
      )}
    </span>
  );
}
