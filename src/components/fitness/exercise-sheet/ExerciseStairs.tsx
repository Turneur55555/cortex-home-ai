import { useLayoutEffect, useRef, type CSSProperties } from "react";
import { motion } from "framer-motion";
import { Plus } from "lucide-react";
import { formatWeight, whenLabel } from "@/lib/fitness/pilot";
import { stairAmount, type StairKind, type Stairs } from "@/lib/fitness/stairs";
import { formatClock } from "@/lib/fitness/timedSets";
import { cn } from "@/lib/utils";

/** Plus étroite, une marche ne dit plus sa date. */
const NARROWEST = 76;
const WIDEST = 132;
/** Un cran de l'escalier, et la plus basse marche : le chiffre et ses deux lignes. */
const RISE = 56;
const LOWEST = 84;

const figure = (kind: StairKind, value: number) =>
  kind === "time" ? formatClock(value) : formatWeight(value);

/** « lundi », « 19 oct. ». */
const shortDate = (date: string, today: string) =>
  whenLabel(date, today, "short").replace(/^Le /, "").toLowerCase();

/**
 * L'escalier : une marche par charge gagnée, le geste posé sur celle où l'on se tient, la suivante en pointillés.
 * Au-delà de quatre marches, il défile et s'ouvre sur la dernière.
 */
export function ExerciseStairs({
  stairs,
  image,
  today,
  justClimbed,
  className,
}: {
  stairs: Stairs;
  /** Le geste, en or sur fond transparent ; `null` : rien à poser. */
  image: string | null;
  today: string;
  /** Ce qui a été fait sur une marche toute neuve : « 3 × 10 ». */
  justClimbed: string;
  className?: string;
}) {
  const { kind, steps, current, next } = stairs;
  const isOnTop = current === steps.length - 1;
  const columns = steps.length + (isOnTop ? 1 : 0);
  const heightOf = (index: number) => {
    const share = steps.length === 1 ? 0.7 : index / (steps.length - 1);
    return `calc(${LOWEST}px + (58% - ${LOWEST}px) * ${share})`;
  };

  // La marche où l'on se tient, et la suivante, se voient sans toucher.
  const scrollRef = useRef<HTMLDivElement>(null);
  useLayoutEffect(() => {
    const box = scrollRef.current;
    if (box) box.scrollLeft = (box.scrollWidth / columns) * (current + 2) - box.clientWidth;
  }, [columns, current]);

  return (
    <div className={cn("relative overflow-hidden [container-type:size]", className)}>
      <div
        aria-hidden
        className="absolute inset-x-0 bottom-0 h-4/5 bg-[radial-gradient(60%_60%_at_64%_70%,#f4c43033,transparent)]"
      />
      <div
        ref={scrollRef}
        data-scrolls-x
        className="absolute inset-0 overflow-x-auto overflow-y-hidden [scrollbar-width:none]"
      >
        <ol
          aria-label="Marche par marche"
          className="relative mx-auto flex h-full items-end px-2"
          style={{ minWidth: columns * NARROWEST, maxWidth: Math.max(columns, 3) * WIDEST }}
        >
          {steps.map(({ value, date, sessions }, index) => {
            const isCurrent = index === current;
            return (
              <motion.li
                key={value}
                initial={{ y: "100%" }}
                animate={{ y: 0 }}
                transition={{ duration: 0.5, delay: index * 0.06, ease: [0.16, 1, 0.3, 1] }}
                data-state={isCurrent ? "current" : index > current ? "left" : undefined}
                aria-current={isCurrent ? "step" : undefined}
                className="stair min-w-0 flex-1 rounded-t-[10px] text-center"
                style={
                  {
                    height: heightOf(index),
                    "--rise": steps.length > 1 ? (index / (steps.length - 1)) * 100 : 60,
                  } as CSSProperties
                }
              >
                <p
                  className={cn(
                    "pt-2.5 font-card text-[33px] font-extrabold leading-none",
                    isCurrent && "text-[#1b1404]",
                  )}
                >
                  <span aria-hidden>{figure(kind, value)}</span>
                  <span className="sr-only">{stairAmount(kind, value)}</span>
                </p>
                <p
                  className={cn(
                    "mt-1 text-[11.5px] font-semibold leading-[1.25]",
                    isCurrent ? "text-[#33260a]" : "text-[#e1d9c4]",
                  )}
                >
                  {shortDate(date, today)}
                  <br />
                  {isCurrent && sessions === 1
                    ? justClimbed
                    : `${sessions} séance${sessions > 1 ? "s" : ""}`}
                </p>
              </motion.li>
            );
          })}
          {isOnTop && (
            <li
              className="min-w-0 flex-1 rounded-t-[10px] border-2 border-b-0 border-dashed border-primary-glow/55 bg-primary-glow/[0.05] text-center"
              style={{ height: `calc(${heightOf(current)} + ${RISE}px)` }}
            >
              <div className="flex h-full flex-col items-center justify-center pb-6 text-[11.5px] font-semibold leading-tight text-[#e1d9c4]">
                {next === null ? (
                  <Plus aria-hidden className="mb-1 h-7 w-7 text-primary-glow" strokeWidth={2.6} />
                ) : (
                  <span className="mb-1 font-card text-[33px] font-extrabold leading-none text-primary-glow">
                    {figure(kind, next)}
                  </span>
                )}
                la suivante
              </div>
            </li>
          )}
          {image && (
            <li
              aria-hidden
              className="pointer-events-none absolute w-[min(166px,42cqh)]"
              style={
                {
                  "--size": "min(166px, 42cqh)",
                  bottom: `calc(${heightOf(current)} - 9px)`,
                  // Au milieu de sa marche, sans jamais sortir de l'escalier ni cacher la marche d'après.
                  left: `clamp(4px, calc(100% / ${columns} * ${isOnTop ? current + 0.5 : current + 1} - var(--size) ${isOnTop ? "/ 2" : "+ 8px"}), calc(100% - var(--size) - 4px))`,
                } as CSSProperties
              }
            >
              <motion.img
                src={image}
                alt=""
                draggable={false}
                initial={{ opacity: 0, y: -26 }}
                animate={{ opacity: 1, y: 0 }}
                transition={{
                  duration: 0.45,
                  delay: 0.15 + current * 0.06,
                  ease: [0.16, 1, 0.3, 1],
                }}
                className="aspect-square w-full object-contain drop-shadow-[0_10px_10px_#000c]"
              />
            </li>
          )}
        </ol>
      </div>
    </div>
  );
}
