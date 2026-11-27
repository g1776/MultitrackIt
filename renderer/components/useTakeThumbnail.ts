import { useEffect, useState } from "react";

const THUMB_WIDTH = 192; // 2x the card's 96px slot, for crisp HiDPI rendering
const THUMB_HEIGHT = 108;
/**
 * Seek target for the still. Slightly past 0 rather than exactly 0, since
 * many encoders' very first decoded frame is black or not yet painted.
 */
const THUMB_SEEK_S = 0.1;

// Stills are cached per mediaRef for the renderer's lifetime: a Take's media
// never changes once recorded, so re-capturing it on every card re-render
// (or every Take switch back and forth) would just repeat the same work.
const cache = new Map<string, Promise<string | null>>();

function captureStill(mediaRef: string): Promise<string | null> {
  return new Promise((resolve) => {
    const video = document.createElement("video");
    video.muted = true;
    video.playsInline = true;
    video.preload = "auto";
    let settled = false;

    const finish = (result: string | null) => {
      if (settled) return;
      settled = true;
      clearTimeout(timeout);
      video.removeAttribute("src");
      video.load();
      resolve(result);
    };

    // A media file that never loads shouldn't leave a card waiting forever.
    const timeout = setTimeout(() => finish(null), 8000);

    video.addEventListener("error", () => finish(null));
    video.addEventListener("loadeddata", () => {
      const target = Number.isFinite(video.duration) ? Math.min(THUMB_SEEK_S, video.duration / 2) : THUMB_SEEK_S;
      video.currentTime = target;
    });
    video.addEventListener("seeked", () => {
      try {
        const canvas = document.createElement("canvas");
        canvas.width = THUMB_WIDTH;
        canvas.height = THUMB_HEIGHT;
        const ctx = canvas.getContext("2d");
        if (!ctx || !video.videoWidth) return finish(null);
        // Cover-crop into 16:9, matching how the video grid shows the Take.
        const scale = Math.max(THUMB_WIDTH / video.videoWidth, THUMB_HEIGHT / video.videoHeight);
        const w = video.videoWidth * scale;
        const h = video.videoHeight * scale;
        ctx.drawImage(video, (THUMB_WIDTH - w) / 2, (THUMB_HEIGHT - h) / 2, w, h);
        finish(canvas.toDataURL("image/jpeg", 0.8));
      } catch {
        finish(null);
      }
    });

    video.src = mediaRef;
  });
}

/**
 * A still frame of a Take's video for its Track card (#35): the video is
 * seeked near its start on an offscreen element and drawn to a canvas, rather
 * than relying on a `<video>` poster, which can render black depending on the
 * codec. Returns null until the still is ready, or if it can't be captured.
 */
export function useTakeThumbnail(mediaRef: string | undefined): string | null {
  const [still, setStill] = useState<string | null>(null);

  useEffect(() => {
    setStill(null);
    if (!mediaRef) return;
    let cancelled = false;
    let pending = cache.get(mediaRef);
    if (!pending) {
      pending = captureStill(mediaRef);
      cache.set(mediaRef, pending);
    }
    void pending.then((result) => {
      if (!cancelled) setStill(result);
    });
    return () => {
      cancelled = true;
    };
  }, [mediaRef]);

  return still;
}
