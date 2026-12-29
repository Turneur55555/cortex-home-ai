import type { ButtonHTMLAttributes, ReactNode } from "react";
import { Loader2 } from "lucide-react";
import { BodyShotView } from "@/components/fitness/hand/BodyShotView";
import type { HandCard } from "@/lib/fitness/sessionHand";
import { cn } from "@/lib/utils";

const NO_CALLOUT = "select-none [-webkit-touch-callout:none]";

/** Une séance de la main : toucher la lance, garder le doigt dessus la fait glisser. */
export function SessionCard({
  card,
  menu,
  busy,
  lifted,
  buttonProps,
}: {
  card: HandCard;
  menu: ReactNode;
  busy: boolean;
  /** Elle est en train de voyager vers un jour. */
  lifted: boolean;
  buttonProps: ButtonHTMLAttributes<HTMLButtonElement>;
}) {
  const { template, isCourse, isNext, figure } = card;
  return (
    <li className={cn("relative transition-opacity", lifted && "opacity-30")}>
      <button
        type="button"
        data-tone={isCourse ? "violet" : isNext ? "bright" : undefined}
        className={cn("cut-card block h-[262px] w-full active:scale-[0.98]", NO_CALLOUT)}
        {...buttonProps}
      >
        <span className="cut-card-face relative flex h-full flex-col items-center">
          {figure && (
            <span className="absolute left-3.5 top-3.5 z-10 text-left">
              <span
                className={cn(
                  "block font-card text-[40px] font-extrabold leading-[0.86]",
                  isNext && "text-primary-glow",
                )}
              >
                {figure.value}
              </span>
              <span className="text-[12px] font-bold text-[#c3c3cf]">{figure.unit}</span>
            </span>
          )}
          <BodyShotView
            body={card.body}
            tone={isCourse ? "violet" : "gold"}
            className="mt-10 h-[158px] w-[140px] [mask-image:linear-gradient(#000_72%,transparent)]"
          />
          <span className="relative -mt-3 line-clamp-2 px-3 text-center font-card text-[21px] font-extrabold leading-none">
            {template.name}
          </span>
          <span
            className={cn(
              "mt-1 text-[12px] font-semibold",
              isCourse ? "text-violet-300" : "text-primary-bright",
            )}
          >
            {busy ? (
              <Loader2 aria-label="Un instant" className="h-4 w-4 animate-spin" />
            ) : (
              card.detail
            )}
          </span>
        </span>
      </button>
      {card.when && (
        <span
          className={cn(
            "pointer-events-none absolute right-[42px] top-[18px] text-[12px] font-bold",
            isNext ? "text-primary-glow" : "text-[#c3c3cf]",
          )}
        >
          {card.when}
        </span>
      )}
      <div className="absolute right-2 top-1">{menu}</div>
    </li>
  );
}

/** Une séance jamais lancée. */
export function GhostSession({
  card,
  menu,
  lifted,
  buttonProps,
}: {
  card: HandCard;
  menu: ReactNode;
  lifted: boolean;
  buttonProps: ButtonHTMLAttributes<HTMLButtonElement>;
}) {
  return (
    <li className={cn("relative min-w-0 transition-opacity", lifted && "opacity-30")}>
      <button
        type="button"
        className={cn("block w-full text-left active:opacity-70", NO_CALLOUT)}
        {...buttonProps}
      >
        <span className="flex h-[104px] items-end justify-center overflow-hidden rounded-[18px] border border-dashed border-white/[0.15] bg-[#0c0b11]">
          <BodyShotView body={card.body} tone="ghost" className="h-[92px] w-[84px]" />
        </span>
        <span className="mt-2 line-clamp-2 text-[12.5px] font-bold leading-[1.25] text-[#c3c3cf]">
          {card.template.name}
        </span>
        {card.figure && (
          <span className="block text-[12px] text-[#a3a3b3]">
            {card.figure.value} {card.figure.unit}
          </span>
        )}
      </button>
      <div className="absolute right-0 top-0">{menu}</div>
    </li>
  );
}
