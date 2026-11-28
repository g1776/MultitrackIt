import { useEffect, useRef, type ComponentProps } from "react";
import { holdRepeatDelayMs } from "../../../src/ui/tempoControls";

/**
 * A button that steps once on press and, if held, keeps stepping — after an
 * initial pause, then faster the longer it's held (timing in
 * `holdRepeatDelayMs`). Keyboard activation (Enter/Space) still steps once
 * per press via the native click, which pointer presses suppress so a mouse
 * press doesn't step twice.
 */
export function HoldRepeatButton({
  onStep,
  disabled,
  ...props
}: { onStep: () => void } & Omit<ComponentProps<"button">, "onClick">) {
  // Each repeat must call the latest onStep (it closes over the current
  // value), not the one captured when the hold began.
  const onStepRef = useRef(onStep);
  onStepRef.current = onStep;
  const timer = useRef<ReturnType<typeof setTimeout>>();
  const pointerStepped = useRef(false);

  function stop() {
    clearTimeout(timer.current);
    timer.current = undefined;
  }

  function scheduleNext(stepsFired: number) {
    timer.current = setTimeout(() => {
      onStepRef.current();
      scheduleNext(stepsFired + 1);
    }, holdRepeatDelayMs(stepsFired));
  }

  useEffect(() => stop, []);
  useEffect(() => {
    if (disabled) stop();
  }, [disabled]);

  return (
    <button
      type="button"
      {...props}
      disabled={disabled}
      onPointerDown={(e) => {
        if (e.button !== 0) return;
        e.preventDefault();
        pointerStepped.current = true;
        onStepRef.current();
        scheduleNext(1);
      }}
      onPointerUp={stop}
      onPointerLeave={stop}
      onPointerCancel={stop}
      onClick={() => {
        if (pointerStepped.current) {
          pointerStepped.current = false;
          return;
        }
        onStepRef.current();
      }}
    />
  );
}
