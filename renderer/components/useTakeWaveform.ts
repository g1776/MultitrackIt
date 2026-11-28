import { useEffect, useState } from "react";
import { downsamplePeaks } from "../../src/diagnostics/waveformReduction";
import { decodeMediaRef } from "../../src/adapters/audioDecode";

const BUCKETS = 600;

export interface TakeWaveform {
  peaks: number[];
  durationMs: number;
}

// Decoded once per mediaRef for the renderer's lifetime — a Take's media
// never changes once recorded. One shared AudioContext does all the decoding
// (browsers cap how many can exist).
const cache = new Map<string, Promise<TakeWaveform | null>>();
let decodeContext: AudioContext | null = null;

function load(mediaRef: string): Promise<TakeWaveform | null> {
  decodeContext ??= new AudioContext();
  return decodeMediaRef(mediaRef, decodeContext)
    .then(({ samples, sampleRate }) => ({
      peaks: downsamplePeaks(samples, BUCKETS),
      durationMs: (samples.length / sampleRate) * 1000,
    }))
    .catch(() => null);
}

export function loadTakeWaveform(mediaRef: string): Promise<TakeWaveform | null> {
  let pending = cache.get(mediaRef);
  if (!pending) {
    pending = load(mediaRef);
    cache.set(mediaRef, pending);
  }
  return pending;
}

/** Peak envelope and length of a Take's audio, or null until decoded / if it can't be. */
export function useTakeWaveform(mediaRef: string | undefined): TakeWaveform | null {
  const [waveform, setWaveform] = useState<TakeWaveform | null>(null);

  useEffect(() => {
    setWaveform(null);
    if (!mediaRef) return;
    let cancelled = false;
    void loadTakeWaveform(mediaRef).then((result) => {
      if (!cancelled) setWaveform(result);
    });
    return () => {
      cancelled = true;
    };
  }, [mediaRef]);

  return waveform;
}
