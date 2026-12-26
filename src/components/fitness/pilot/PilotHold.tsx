import { useEffect, useRef, useState } from "react";
import { GoldClock } from "@/components/fitness/pilot/GoldClock";
import { CornerButtons, PilotPanel } from "@/components/fitness/pilot/PilotPanel";
import { restTimer } from "@/hooks/useRestTimer";
import { describeSeconds } from "@/lib/fitness/timedSets";
import { vibrate } from "@/lib/haptics";
import { playRestChime, playStartBeep } from "@/lib/pwa/restChime";

/** Le temps de poser le téléphone et de prendre la charge. */
const LEAD_IN_SECONDS = 10;

const signal = (play: () => void, pattern: number | number[]) => {
  vibrate(pattern);
  if (restTimer.getSettings().soundEnabled) play();
};

/**
 * Le chrono d'une série au temps. Les mains sont prises : après le départ, plus rien à toucher. Le
 * temps prévu écoulé, ça sonne, la série est validée et le repos commence. Lâcher avant se dit d'un
 * toucher ; tenir plus longtemps, pendant le repos (« Combien, en vrai ? »).
 *
 * Sans temps prévu (première fois), le chrono compte vers le haut, jusqu'à ce qu'on lâche.
 */
export function PilotHold({
  name,
  load,
  target,
  onDone,
  onCancel,
}: {
  name: string;
  load: string | null;
  target: number | null;
  onDone: (seconds: number) => void;
  onCancel: () => void;
}) {
  const [startAt, setStartAt] = useState(() => Date.now() + LEAD_IN_SECONDS * 1000);
  const [now, setNow] = useState(Date.now);
  useEffect(() => {
    // L'heure, pas un compte de battements : un écran figé quelques secondes ne fausse rien.
    const id = setInterval(() => setNow(Date.now()), 200);
    return () => clearInterval(id);
  }, []);

  const elapsed = (now - startAt) / 1000;
  const started = elapsed >= 0;
  const isOver = target !== null && elapsed >= target;
  const finish = useRef(onDone);
  finish.current = onDone;
  useEffect(() => {
    if (started) signal(playStartBeep, 100);
  }, [started]);
  useEffect(() => {
    if (!isOver) return;
    signal(playRestChime, [200, 100, 200, 100, 400]);
    finish.current(target);
  }, [isOver, target]);

  const seconds = !started
    ? Math.ceil(-elapsed)
    : target === null
      ? Math.floor(elapsed)
      : Math.max(0, Math.ceil(target - elapsed));
  return (
    <div className="flex h-full flex-col">
      <GoldClock
        headline={started ? "Tiens bon" : "Mets-toi en place"}
        seconds={seconds}
        label={`${describeSeconds(seconds)} ${started ? "de série" : "avant le départ"}`}
        level={!started ? 0 : target === null ? 1 : Math.max(0, 1 - elapsed / target)}
        moving={started}
      >
        <CornerButtons onUndo={onCancel} />
      </GoldClock>

      <PilotPanel>
        <div className="flex items-center justify-between gap-3 px-1.5">
          <div className="min-w-0">
            <p className="text-[14px] text-muted-foreground">
              {target === null
                ? "Le plus longtemps possible"
                : `Objectif ${describeSeconds(target)}`}
            </p>
            <p className="mt-0.5 line-clamp-2 text-[17px] font-semibold leading-[21px]">{name}</p>
          </div>
          {load && (
            <p className="shrink-0 font-card text-[40px] font-extrabold leading-none">{load}</p>
          )}
        </div>
        <button
          type="button"
          onClick={() =>
            started ? onDone(Math.max(1, Math.floor(elapsed))) : setStartAt(Date.now())
          }
          className="h-[clamp(76px,12dvh,104px)] rounded-3xl bg-foreground font-card text-[34px] font-extrabold text-background active:scale-[0.98]"
        >
          {started ? "J'ai lâché" : "Je suis prêt"}
        </button>
      </PilotPanel>
    </div>
  );
}
