import { useEffect, useRef } from "react";
import { Loader2 } from "lucide-react";
import { Sheet } from "@/components/shared/FormComponents";
import { SOFT_BUTTON, SOFT_TEXT } from "@/components/shared/noteStyles";
import { useNutritionHealthInsight } from "@/hooks/useNutritionHealthInsight";
import type { SanteFacts } from "@/hooks/useSanteFacts";
import { cn } from "@/lib/utils";

const DOT = {
  good: "bg-emerald-400",
  attention: "bg-warning",
  insufficient_data: "bg-[#8f8f9e]",
} as const;

/** L'avis de l'IA sur les chiffres du moment, demandé en ouvrant la feuille. Elle ne change rien. */
export function InsightSheet({ facts, onClose }: { facts: SanteFacts; onClose: () => void }) {
  const { data, isError, error, isPending, mutate } = useNutritionHealthInsight();
  const analyze = () => mutate(facts.analysisContext());
  const asked = useRef(false);
  useEffect(() => {
    if (asked.current) return;
    asked.current = true;
    analyze();
    // eslint-disable-next-line react-hooks/exhaustive-deps -- une demande par ouverture
  }, []);

  return (
    <Sheet title="Ta situation" onClose={onClose}>
      {isError ? (
        <p role="alert" className={SOFT_TEXT}>
          {error instanceof Error ? error.message : "L'avis n'a pas pu être rédigé."}
        </p>
      ) : isPending || !data ? (
        <p className={`flex items-center gap-2.5 py-6 ${SOFT_TEXT}`}>
          <Loader2 aria-hidden className="h-4 w-4 animate-spin" />
          L'IA lit tes chiffres, une dizaine de secondes.
        </p>
      ) : (
        <>
          <p className="flex items-center gap-2 text-[17px] font-extrabold">
            <span aria-hidden className={cn("h-2 w-2 shrink-0 rounded-full", DOT[data.status])} />
            {data.headline}
          </p>
          <p className="mt-2 text-[14px] leading-[1.5] text-[#c3c3cf]">{data.summary}</p>
          <ul>
            {data.insights.map((insight, index) => (
              <li key={index} className="mt-3 border-t border-white/[0.07] pt-3">
                <p
                  className={cn(
                    "text-[14px] font-bold",
                    insight.severity === "attention" && "text-warning",
                  )}
                >
                  {insight.title}
                </p>
                <p className={`mt-0.5 ${SOFT_TEXT}`}>{insight.explanation}</p>
              </li>
            ))}
          </ul>
          {data.nextSteps.length > 0 && (
            <div className="mt-3 border-t border-white/[0.07] pt-3">
              <p className="text-[14px] font-bold">Des pistes</p>
              <ul className="mt-1 list-disc pl-4">
                {data.nextSteps.map((step, index) => (
                  <li key={index} className={`mt-1 ${SOFT_TEXT}`}>
                    {step}
                  </li>
                ))}
              </ul>
            </div>
          )}
        </>
      )}
      <button
        type="button"
        onClick={analyze}
        disabled={isPending}
        className={`${SOFT_BUTTON} mt-4 w-full`}
      >
        {isError ? "Réessayer" : "Redemander"}
      </button>
    </Sheet>
  );
}
