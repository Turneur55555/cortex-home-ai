import { motion } from "framer-motion";
import { BodyShotView } from "@/components/fitness/hand/BodyShotView";
import type { CoachCard } from "@/lib/fitness/coachCards";
import { cn } from "@/lib/utils";

const EASE = [0.16, 1, 0.3, 1] as const;

/** Un nom court prend toute la place ; un long rapetisse avant de passer sur deux lignes. */
const nameSize = (name: string, big: boolean) => {
  if (big) return name.length <= 12 ? "text-[38px]" : "text-[28px]";
  return name.length <= 10 ? "text-[24px]" : "text-[17px]";
};

/** Une séance proposée par le coach : la carte en avant, ou une des deux petites. Elle arrive en se retournant. */
export function CoachCardFace({
  card,
  big = false,
  delay = 0,
  label,
  onClick,
}: {
  card: CoachCard;
  big?: boolean;
  delay?: number;
  label: string;
  onClick: () => void;
}) {
  return (
    <motion.div
      initial={{ rotateY: 90, opacity: 0.3 }}
      animate={{ rotateY: 0, opacity: 1 }}
      transition={{ duration: 0.38, delay, ease: EASE }}
      style={{ transformPerspective: 900 }}
      className={cn("min-h-0", big && "row-span-2")}
    >
      <button
        type="button"
        aria-label={label}
        data-tone={big ? "bright" : undefined}
        onClick={onClick}
        className={cn(
          "cut-card block h-full w-full select-none active:scale-[0.98] [-webkit-touch-callout:none]",
          big && "[--cut:22px] [--point:30px]",
        )}
      >
        <span
          className={cn(
            "cut-card-face relative block h-full",
            big && "[--cut:22px] [--point:30px]",
          )}
        >
          <span
            className={cn("absolute z-10 text-left", big ? "left-4 top-[18px]" : "left-3 top-3.5")}
          >
            <span
              className={cn(
                "block font-card font-extrabold",
                big ? "text-[50px] text-primary-glow" : "text-[30px]",
                "leading-[0.86]",
              )}
            >
              {card.minutes}
            </span>
            <span
              className={cn(
                "mt-1 block font-bold text-[#c3c3cf]",
                big ? "text-[14px]" : "text-[12px]",
                "leading-none",
              )}
            >
              min
            </span>
          </span>
          <BodyShotView
            body={card.body}
            className={cn(
              "absolute left-1/2 -translate-x-1/2 [mask-image:linear-gradient(#000_70%,transparent)]",
              big ? "top-[19%] h-[56%] w-[90%]" : "top-[13%] h-[48%] w-[70%]",
            )}
          />
          <span
            className={cn(
              "absolute inset-x-0 px-2.5 text-center",
              big ? "bottom-[11%]" : "bottom-[17%]",
            )}
          >
            <span
              className={cn(
                // Le pied des « g » dépasse de la ligne : sans cette marge, `line-clamp` le coupe.
                "line-clamp-2 text-balance pb-[0.12em] font-card font-extrabold",
                nameSize(card.name, big),
                "leading-[0.95]",
              )}
            >
              {card.name}
            </span>
            <span
              className={cn(
                "block font-semibold leading-tight",
                big ? "text-[14.5px]" : "text-[12.5px]",
                card.isResting ? "text-warning" : "text-primary-bright",
              )}
            >
              {card.reason}
            </span>
          </span>
        </span>
      </button>
    </motion.div>
  );
}
