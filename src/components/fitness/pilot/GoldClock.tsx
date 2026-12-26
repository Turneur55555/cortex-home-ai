import type { ComponentProps, ReactNode } from "react";
import { formatClock } from "@/lib/fitness/timedSets";
import { cn } from "@/lib/utils";

/**
 * Un temps qui se lit de l'autre bout de la salle, et un niveau d'or derrière lui. L'or monte
 * pendant le repos (`PilotRest`), et se vide pendant une série au temps (`PilotHold`).
 */
export function GoldClock({
  headline,
  seconds,
  label,
  level,
  moving,
  children,
}: {
  headline: string;
  seconds: number;
  /** Ce que le temps mesure, pour un lecteur d'écran. */
  label: string;
  /** Part de l'écran couverte d'or, de 0 à 1. */
  level: number;
  moving: boolean;
  children?: ReactNode;
}) {
  const face = { headline, seconds, label };
  return (
    <div className="relative min-h-0 flex-1 [container-type:size]">
      <Face {...face} className="text-primary-bright" />
      {/* La même face, encre sur or, découverte par le niveau. */}
      <Face
        {...face}
        aria-hidden
        className={cn(
          "bg-gradient-to-b from-primary-glow via-primary-bright via-40% to-primary-bright text-background",
          moving && "transition-[clip-path] duration-1000 ease-linear",
        )}
        style={{ clipPath: `inset(${(1 - level) * 100}% 0 0 0)` }}
      />
      {children}
    </div>
  );
}

function Face({
  headline,
  seconds,
  label,
  className,
  ...props
}: { headline: string; seconds: number; label: string } & ComponentProps<"div">) {
  const time = formatClock(seconds);
  return (
    <div
      {...props}
      className={cn("absolute inset-0 flex flex-col items-center pb-16", className)}
      style={{ ...props.style, paddingTop: "calc(max(1rem, env(safe-area-inset-top)) + 3.75rem)" }}
    >
      <p className="px-5 text-center text-[17px] font-semibold">{headline}</p>
      {/* `role="timer"` nomme le temps sans l'annoncer à chaque seconde. */}
      <p
        role="timer"
        aria-label={label}
        className="flex min-h-0 flex-1 items-center font-card font-extrabold leading-none"
        style={{ fontSize: `min(212px, ${time.length > 4 ? 42 : 52}cqw, 42cqh)` }}
      >
        {time.slice(0, -2)}
        {/* Les secondes ont chacune leur case : le temps ne tremble pas en défilant. */}
        {[...time.slice(-2)].map((char, index) => (
          <span key={index} className="w-[0.47em] text-center">
            {char}
          </span>
        ))}
      </p>
    </div>
  );
}
