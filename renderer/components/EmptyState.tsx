import { Video } from "lucide-react";

/** Shown on the stage while a Project has no Tracks yet (#37), in place of a blank grid. */
export function EmptyState() {
  return (
    <div className="empty-state">
      <div className="empty-state__icon">
        <Video size={28} aria-hidden />
      </div>
      <h2>No tracks yet</h2>
      <p>Hit “Record new Track” to lay down your first take. Each part you record shows up here, side by side.</p>
    </div>
  );
}
