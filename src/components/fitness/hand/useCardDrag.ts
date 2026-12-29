import {
  useCallback,
  useEffect,
  useRef,
  useState,
  type PointerEvent as ReactPointerEvent,
} from "react";
import type { IsoDay } from "@/lib/fitness/weeklyPlan";

/** Le temps de garder le doigt posé : en dessous, c'est un appui ou un défilement. */
export const HOLD_MS = 260;
/** Au-delà de ce déplacement avant la prise, le doigt fait défiler la page. */
const SLOP_PX = 9;
/** Un jour se vise un peu au-dessus et en dessous de sa case. */
const REACH_PX = 14;

export interface CardFlight {
  id: string;
  x: number;
  y: number;
  /** Le jour sous le doigt. */
  over: IsoDay | null;
}

function dayUnder(x: number, y: number): IsoDay | null {
  for (const slot of document.querySelectorAll<HTMLElement>("[data-plan-day]")) {
    const box = slot.getBoundingClientRect();
    if (
      x >= box.left - 3 &&
      x <= box.right + 3 &&
      y >= box.top - REACH_PX &&
      y <= box.bottom + REACH_PX
    ) {
      return Number(slot.dataset.planDay) as IsoDay;
    }
  }
  return null;
}

/**
 * Garder le doigt sur une carte la soulève ; la lâcher sur un jour l'y pose. Avant la prise, la page
 * défile normalement ; après, plus rien ne défile (`touchmove` non passif, le seul moyen sur iPhone).
 */
export function useCardDrag(onDrop: (id: string, day: IsoDay) => void) {
  const [flight, setFlight] = useState<CardFlight | null>(null);
  const drop = useRef(onDrop);
  drop.current = onDrop;
  const release = useRef<(() => void) | null>(null);
  /** L'appui qui a soulevé une carte se termine par un clic : il ne doit pas lancer la séance. */
  const swallowClick = useRef(false);

  useEffect(() => () => release.current?.(), []);

  const lift = useCallback((event: ReactPointerEvent, id: string) => {
    if (event.button !== 0) return;
    release.current?.();
    swallowClick.current = false;
    const { pointerId, clientX, clientY } = event;
    let last: CardFlight | null = null;

    const show = (x: number, y: number) => {
      last = { id, x, y, over: dayUnder(x, y) };
      setFlight(last);
    };
    const timer = window.setTimeout(() => {
      swallowClick.current = true;
      show(clientX, clientY);
    }, HOLD_MS);
    const move = (e: PointerEvent) => {
      if (e.pointerId !== pointerId) return;
      if (last) show(e.clientX, e.clientY);
      else if (Math.hypot(e.clientX - clientX, e.clientY - clientY) > SLOP_PX) stop();
    };
    const holdPage = (e: TouchEvent) => {
      if (last) e.preventDefault();
    };
    const up = (e: PointerEvent) => {
      if (e.pointerId !== pointerId) return;
      const landed = last;
      stop();
      if (landed && landed.over !== null) drop.current(landed.id, landed.over);
    };
    const stop = () => {
      window.clearTimeout(timer);
      window.removeEventListener("pointermove", move);
      window.removeEventListener("pointerup", up);
      window.removeEventListener("pointercancel", stop);
      window.removeEventListener("touchmove", holdPage);
      release.current = null;
      setFlight(null);
    };
    release.current = stop;
    window.addEventListener("pointermove", move);
    window.addEventListener("pointerup", up);
    window.addEventListener("pointercancel", stop);
    window.addEventListener("touchmove", holdPage, { passive: false });
  }, []);

  /** Ce qu'une carte pose sur son bouton. */
  const dragProps = (id: string, onTap: () => void) => ({
    onPointerDown: (event: ReactPointerEvent) => lift(event, id),
    onContextMenu: (event: { preventDefault: () => void }) => event.preventDefault(),
    onClick: () => {
      if (swallowClick.current) swallowClick.current = false;
      else onTap();
    },
  });
  return { flight, dragProps };
}
