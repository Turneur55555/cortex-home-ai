import { useState } from "react";
import { Check, Hourglass, Play } from "lucide-react";
import { SOFT_BUTTON } from "@/components/shared/noteStyles";
import { describeLength, formatNumber } from "@/lib/books/kinds";
import { describeRelease, type PathStep } from "@/lib/books/sagas";
import type { SagaKind } from "@/lib/books/types";
import { cn } from "@/lib/utils";

const ROW = 126;
/** Le centre d'un rond, sur la gauche ou la droite d'un chemin large de 100. */
const LEFT = 17;
const RIGHT = 83;
const BEFORE = 1;
const AFTER = 6;

const NODE: Record<PathStep["state"], string> = {
  done: "bg-[linear-gradient(150deg,var(--primary-glow),var(--primary))] text-[#191204] shadow-[0_0_34px_-8px_var(--primary-glow)]",
  current: "border-[3px] border-primary-glow bg-[#4a3a10] text-primary-glow",
  next: "border-[3px] border-primary-glow bg-[#2a210b] text-primary-glow",
  later: "border-2 border-white/15 bg-[#17161d] text-[#a3a3b3]",
  upcoming: "border-2 border-dashed border-white/20 bg-background text-[#8f8f9e]",
};

/** Le chemin d'une saga : ce qui est fait en or, la suite cerclée, le reste qui attend. */
export function SagaPath({
  kind,
  path,
  onStep,
}: {
  kind: SagaKind;
  path: readonly PathStep[];
  onStep: (step: PathStep) => void;
}) {
  const turn = path.findIndex(({ state }) => state === "current" || state === "next");
  const here = turn >= 0 ? turn : Math.max(0, path.length - AFTER);
  // Une longue saga s'ouvre là où l'on en est.
  const [from, setFrom] = useState(() => (path.length > 9 ? Math.max(0, here - BEFORE) : 0));
  const [to, setTo] = useState(() => (path.length > 9 ? here + AFTER : path.length));
  const shown = path.slice(from, to);
  const x = (index: number) => ((from + index) % 2 === 0 ? LEFT : RIGHT);
  const y = (index: number) => index * ROW + 54;

  return (
    <>
      {from > 0 && (
        <button type="button" onClick={() => setFrom(0)} className={cn(SOFT_BUTTON, "mt-5 w-full")}>
          {from === 1 ? "Voir le premier" : `Voir les ${from} premiers`}
        </button>
      )}
      <ol className="relative mt-4">
        <svg
          aria-hidden
          viewBox={`0 0 100 ${shown.length * ROW}`}
          preserveAspectRatio="none"
          className="absolute inset-0 h-full w-full"
        >
          {shown.slice(1).map((step, index) => {
            const middle = (y(index) + y(index + 1)) / 2;
            return (
              <path
                key={step.key}
                d={`M${x(index)},${y(index)} C${x(index)},${middle} ${x(index + 1)},${middle} ${x(index + 1)},${y(index + 1)}`}
                fill="none"
                vectorEffect="non-scaling-stroke"
                strokeWidth={6}
                strokeLinecap="round"
                strokeDasharray="1 14"
                className={
                  shown[index].state === "done" ? "stroke-primary-glow" : "stroke-white/15"
                }
              />
            );
          })}
        </svg>
        {shown.map((step, index) => {
          const isLeft = x(index) === LEFT;
          const facts = [
            describeLength(kind, step.length),
            step.released && describeRelease(step.released, step.state === "upcoming"),
          ].filter(Boolean);
          return (
            <li key={step.key} style={{ height: ROW }}>
              <button
                type="button"
                onClick={() => onStep(step)}
                className={cn(
                  "relative flex w-full items-center gap-3.5 active:opacity-80",
                  isLeft
                    ? "pl-[calc(17%-46px)] text-left"
                    : "flex-row-reverse pr-[calc(17%-46px)] text-right",
                )}
              >
                <span
                  className={cn(
                    "mt-2 flex h-[92px] w-[92px] shrink-0 items-center justify-center rounded-full",
                    NODE[step.state],
                  )}
                >
                  {step.state === "done" ? (
                    <Check aria-label="Fait" className="h-9 w-9" strokeWidth={3.4} />
                  ) : step.state === "current" ? (
                    <Play aria-label="En cours" className="ml-1 h-9 w-9 fill-current" />
                  ) : step.state === "upcoming" ? (
                    <Hourglass aria-label="Pas encore sorti" className="h-7 w-7" />
                  ) : (
                    <span className="font-card text-[44px] font-extrabold leading-none">
                      {formatNumber(step.number)}
                    </span>
                  )}
                </span>
                <span className="mt-2 min-w-0 flex-1">
                  <span
                    className={cn(
                      "line-clamp-2 font-card font-extrabold",
                      step.name.length > 22 ? "text-[21px]" : "text-[26px]",
                      "leading-[1.02]",
                    )}
                  >
                    {step.name}
                  </span>
                  {facts.length > 0 && (
                    <span className="mt-1 block text-[13px] leading-tight text-[#a3a3b3]">
                      {facts.join(", ")}
                    </span>
                  )}
                </span>
              </button>
            </li>
          );
        })}
      </ol>
      {to < path.length && (
        <button
          type="button"
          onClick={() => setTo(path.length)}
          className={cn(SOFT_BUTTON, "mt-3 w-full")}
        >
          {path.length - to === 1 ? "Voir le dernier" : `Voir les ${path.length - to} suivants`}
        </button>
      )}
    </>
  );
}
