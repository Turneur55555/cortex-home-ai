import { useEffect, useRef, type MouseEvent, type PointerEvent } from "react";

const HOLD_MS = 420;
const SLOP_PX = 9;

/** Garder le doigt posé ; un défilement l'annule, et le clic qui suit est avalé. */
export function useHold(onHold: () => void) {
  const timer = useRef<number | undefined>(undefined);
  const start = useRef({ x: 0, y: 0 });
  const held = useRef(false);
  const cancel = () => window.clearTimeout(timer.current);
  useEffect(() => cancel, []);

  const fire = () => {
    cancel();
    held.current = true;
    onHold();
  };
  return {
    onPointerDown: (e: PointerEvent) => {
      if (e.button !== 0) return;
      held.current = false;
      start.current = { x: e.clientX, y: e.clientY };
      cancel();
      timer.current = window.setTimeout(fire, HOLD_MS);
    },
    onPointerMove: (e: PointerEvent) => {
      if (Math.hypot(e.clientX - start.current.x, e.clientY - start.current.y) > SLOP_PX) cancel();
    },
    onPointerUp: cancel,
    onPointerCancel: cancel,
    // Le clic droit et la touche « menu » du clavier font pareil.
    onContextMenu: (e: MouseEvent) => {
      e.preventDefault();
      if (!held.current) fire();
    },
    onClickCapture: (e: MouseEvent) => {
      if (!held.current) return;
      held.current = false;
      e.preventDefault();
      e.stopPropagation();
    },
  };
}
