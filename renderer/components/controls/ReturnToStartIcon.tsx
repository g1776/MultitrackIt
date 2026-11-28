/**
 * Two left-pointing triangles against a vertical bar — "return to start".
 * lucide has the single-triangle skip-back and the bar-less rewind, but not
 * this one, so it is drawn here to match lucide's sizing and `currentColor`.
 */
export function ReturnToStartIcon({ size = 14 }: { size?: number }) {
  return (
    <svg width={size} height={size} viewBox="0 0 16 16" fill="currentColor" aria-hidden>
      <rect x="1" y="3" width="1.8" height="10" rx="0.4" />
      <path d="M9.4 3.2v9.6L3.9 8z" />
      <path d="M15.2 3.2v9.6L9.7 8z" />
    </svg>
  );
}
