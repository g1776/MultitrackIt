import { useEffect } from "react";
import { TriangleAlert, X } from "lucide-react";

const AUTO_DISMISS_MS = 8000;

/**
 * Failure-only notice. Routine success is silent by design (ADR 0007) — e.g.
 * the Metronome regenerating after a tempo change says nothing — so this only
 * ever carries something that went wrong.
 */
export function Toast({ message, onDismiss }: { message: string | null; onDismiss: () => void }) {
  useEffect(() => {
    if (!message) return;
    const timer = setTimeout(onDismiss, AUTO_DISMISS_MS);
    return () => clearTimeout(timer);
  }, [message, onDismiss]);

  if (!message) return null;

  return (
    <div className="toast" role="alert">
      <TriangleAlert size={16} aria-hidden />
      <span>{message}</span>
      <button type="button" onClick={onDismiss} aria-label="Dismiss">
        <X size={14} aria-hidden />
      </button>
    </div>
  );
}
