import { useCallback, useEffect, useRef, useState } from "react";
import { Mic, Volume2 } from "lucide-react";
import { getSelectedDevice, setSelectedDevice, type DeviceKind } from "../../src/adapters/deviceSelection";
import { openMicStream } from "../../src/adapters/micCaptureAdapter";
import { engine, playbackAdapter } from "../store/engine";
import { useProjectStore } from "../store/useProjectStore";
import { useTransportStore } from "../store/useTransportStore";

interface Devices {
  mics: MediaDeviceInfo[];
  cameras: MediaDeviceInfo[];
  speakers: MediaDeviceInfo[];
}

async function listDevices(): Promise<Devices> {
  const all = await navigator.mediaDevices.enumerateDevices();
  return {
    mics: all.filter((d) => d.kind === "audioinput"),
    cameras: all.filter((d) => d.kind === "videoinput"),
    speakers: all.filter((d) => d.kind === "audiooutput"),
  };
}

/**
 * Applies a choice straight away. The speaker moves with playback in
 * progress; a mic or camera switch re-opens the armed device (it can't be
 * swapped under a take being recorded, so those are disabled then).
 */
async function chooseDevice(kind: DeviceKind, id: string | undefined) {
  setSelectedDevice(kind, id);
  if (kind === "speaker") return playbackAdapter.setOutputDevice(id);
  if (engine.isArmed()) {
    await engine.disarm();
    await engine.arm();
  }
}

/** RMS level 0..1 of an analyser's latest frame. */
function readLevel(analyser: AnalyserNode, buf: Float32Array<ArrayBuffer>): number {
  analyser.getFloatTimeDomainData(buf);
  let sum = 0;
  for (const v of buf) sum += v * v;
  return Math.sqrt(sum / buf.length);
}

/** A level bar written straight to the DOM; `level` is RMS, shown in dBFS. */
function useMeter() {
  const fill = useRef<HTMLDivElement>(null) as React.RefObject<HTMLDivElement>;
  const peak = useRef(0);
  const set = useCallback((level: number) => {
    // -60 dBFS (empty) to 0 dBFS (full scale).
    const shown = Math.min(1, Math.max(0, (20 * Math.log10(Math.max(level, 1e-4)) + 60) / 60));
    peak.current = Math.max(shown, peak.current - 0.01);
    const el = fill.current;
    if (!el) return;
    el.style.width = `${shown * 100}%`;
    el.dataset.hot = shown > 0.92 ? "true" : "false";
    el.style.setProperty("--peak", `${peak.current * 100}%`);
  }, []);
  return { fill, set };
}

function Meter({ fill, label }: { fill: React.RefObject<HTMLDivElement>; label: string }) {
  return (
    <div className="meter" role="meter" aria-label={label}>
      <div className="meter__fill" ref={fill} />
    </div>
  );
}

function DeviceSelect({
  label,
  kind,
  devices,
  disabled,
  onChange,
}: {
  label: string;
  kind: DeviceKind;
  devices: MediaDeviceInfo[];
  disabled?: boolean;
  onChange: (kind: DeviceKind, id: string | undefined) => void;
}) {
  const saved = getSelectedDevice(kind);
  // A saved device that's been unplugged reads as the default.
  const value = saved && devices.some((d) => d.deviceId === saved) ? saved : "";
  return (
    <label className="devices__row">
      <span className="devices__label">{label}</span>
      <select value={value} disabled={disabled} onChange={(e) => onChange(kind, e.target.value || undefined)}>
        <option value="">System default</option>
        {devices
          .filter((d) => d.deviceId !== "default" && d.deviceId !== "communications")
          .map((d, i) => (
            <option key={d.deviceId || i} value={d.deviceId}>
              {d.label || `${label} ${i + 1}`}
            </option>
          ))}
      </select>
    </label>
  );
}

/**
 * Pick the microphone, camera and speaker, with a live mic meter and a
 * speaker test tone. Choices apply immediately and are remembered.
 */
export function AudioDevicesPanel() {
  const [devices, setDevices] = useState<Devices>({ mics: [], cameras: [], speakers: [] });
  const [, bump] = useState(0);
  const [micTesting, setMicTesting] = useState(false);
  const [speakerTesting, setSpeakerTesting] = useState(false);
  const [micError, setMicError] = useState<string | null>(null);
  const micMeter = useMeter();
  const speakerMeter = useMeter();

  const isRecording = useTransportStore((s) => s.isRecording);
  const leadIn = useTransportStore((s) => s.leadInPhase !== null);
  const inputsLocked = isRecording || leadIn;
  const setError = (message: string | null) => useProjectStore.setState({ error: message });

  const refresh = useCallback(() => void listDevices().then(setDevices).catch(() => undefined), []);
  useEffect(() => {
    refresh();
    navigator.mediaDevices.addEventListener("devicechange", refresh);
    return () => navigator.mediaDevices.removeEventListener("devicechange", refresh);
  }, [refresh]);

  async function onChoose(kind: DeviceKind, id: string | undefined) {
    setError(null);
    try {
      await chooseDevice(kind, id);
    } catch (e) {
      setError((e as Error).message);
    }
    bump((n) => n + 1);
    if (kind === "mic") restartMicTest.current?.();
  }

  // ---- mic test: a private stream on the chosen mic into an analyser ----
  const micStop = useRef<(() => void) | null>(null);
  const restartMicTest = useRef<(() => void) | null>(null);
  const startMicTest = useCallback(async () => {
    micStop.current?.();
    setMicError(null);
    let stream: MediaStream;
    try {
      stream = await openMicStream();
    } catch (e) {
      setMicTesting(false);
      setMicError((e as Error).name === "NotAllowedError" ? "Microphone access was denied." : "Couldn't open that microphone.");
      return;
    }
    refresh(); // device names unlock once permission is granted
    const ctx = new AudioContext();
    const analyser = ctx.createAnalyser();
    analyser.fftSize = 1024;
    ctx.createMediaStreamSource(stream).connect(analyser);
    const buf = new Float32Array(analyser.fftSize);
    let raf = 0;
    const tick = () => {
      micMeter.set(readLevel(analyser, buf));
      raf = requestAnimationFrame(tick);
    };
    tick();
    micStop.current = () => {
      cancelAnimationFrame(raf);
      stream.getTracks().forEach((t) => t.stop());
      void ctx.close();
      micMeter.set(0);
      micStop.current = null;
    };
    setMicTesting(true);
  }, [micMeter, refresh]);
  restartMicTest.current = () => {
    if (micStop.current) void startMicTest();
  };
  const stopMicTest = useCallback(() => {
    micStop.current?.();
    setMicTesting(false);
  }, []);

  // ---- speaker test: a short tone through the playback context (so the chosen output is what's tested) ----
  const speakerStop = useRef<(() => void) | null>(null);
  async function toggleSpeakerTest() {
    if (speakerStop.current) return speakerStop.current();
    const ctx = playbackAdapter.getAudioContext();
    if (ctx.state === "suspended") await ctx.resume();
    const osc = ctx.createOscillator();
    osc.frequency.value = 440;
    const gain = ctx.createGain();
    const now = ctx.currentTime;
    gain.gain.setValueAtTime(0, now);
    gain.gain.linearRampToValueAtTime(0.2, now + 0.03);
    gain.gain.setValueAtTime(0.2, now + 1.0);
    gain.gain.linearRampToValueAtTime(0, now + 1.1);
    const analyser = ctx.createAnalyser();
    analyser.fftSize = 1024;
    osc.connect(gain);
    gain.connect(ctx.destination);
    gain.connect(analyser);
    const buf = new Float32Array(analyser.fftSize);
    let raf = 0;
    const tick = () => {
      speakerMeter.set(readLevel(analyser, buf));
      raf = requestAnimationFrame(tick);
    };
    const finish = () => {
      cancelAnimationFrame(raf);
      try {
        osc.stop();
      } catch {
        /* already stopped */
      }
      osc.disconnect();
      gain.disconnect();
      speakerMeter.set(0);
      speakerStop.current = null;
      setSpeakerTesting(false);
    };
    osc.onended = finish;
    speakerStop.current = finish;
    setSpeakerTesting(true);
    osc.start(now);
    osc.stop(now + 1.1);
    tick();
  }

  useEffect(
    () => () => {
      micStop.current?.();
      speakerStop.current?.();
    },
    []
  );

  return (
    <div className="devices">
      <DeviceSelect label="Microphone" kind="mic" devices={devices.mics} disabled={inputsLocked} onChange={onChoose} />
      <div className="devices__test">
        <button type="button" className="btn--sm" onClick={() => (micTesting ? stopMicTest() : void startMicTest())}>
          <Mic size={14} aria-hidden /> {micTesting ? "Stop" : "Test mic"}
        </button>
        <Meter fill={micMeter.fill} label="Microphone level" />
      </div>
      {micError && <p className="devices__error">{micError}</p>}

      <DeviceSelect label="Camera" kind="camera" devices={devices.cameras} disabled={inputsLocked} onChange={onChoose} />

      <DeviceSelect label="Speaker" kind="speaker" devices={devices.speakers} onChange={onChoose} />
      <div className="devices__test">
        <button type="button" className="btn--sm" onClick={() => void toggleSpeakerTest()}>
          <Volume2 size={14} aria-hidden /> {speakerTesting ? "Stop" : "Play test tone"}
        </button>
        <Meter fill={speakerMeter.fill} label="Speaker level" />
      </div>
      <p className="devices__hint">
        Turn your volume down before the test tone. Choices apply right away and are remembered.
      </p>
    </div>
  );
}
