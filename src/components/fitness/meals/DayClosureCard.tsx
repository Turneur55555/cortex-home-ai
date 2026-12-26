import { AlertTriangle, Check, Loader2, Moon } from "lucide-react";
import { PLAIN_CARD, SOFT_BUTTON, SOFT_TEXT } from "@/components/shared/noteStyles";
import { isCompleteDay, type DayCompletion } from "@/lib/nutrition/dayCompletion";
import { cn } from "@/lib/utils";

function wording(completion: Exclude<DayCompletion, "empty">, isToday: boolean) {
  if (completion === "closed") return ["Journée bouclée", "Elle compte dans tes moyennes."];
  if (completion === "meals")
    return ["Journée complète", "Déjeuner et dîner notés : elle compte dans tes moyennes."];
  if (isToday)
    return ["Tu as fini de manger ?", "Boucle ta journée pour qu'elle compte dans tes moyennes."];
  return [
    "Journée incomplète",
    "Il manque le déjeuner ou le dîner : elle est exclue de tes moyennes. Tu as sauté ce repas ? Boucle-la.",
  ];
}

/**
 * Rituel de fin de journée : « j'ai fini pour aujourd'hui ». Seules les journées complètes (bouclées,
 * ou déjeuner et dîner notés) entrent dans les moyennes et le TDEE observé —
 * `lib/nutrition/dayCompletion.ts`.
 */
export function DayClosureCard({
  completion,
  isToday,
  pending,
  onSetClosed,
}: {
  completion: Exclude<DayCompletion, "empty">;
  isToday: boolean;
  pending: boolean;
  onSetClosed: (closed: boolean) => void;
}) {
  const done = isCompleteDay(completion);
  const Icon = done ? Check : isToday ? Moon : AlertTriangle;
  const [title, text] = wording(completion, isToday);
  return (
    <section
      aria-label="Ta journée"
      className={`${PLAIN_CARD} mt-2.5 flex items-center gap-3 py-3.5`}
    >
      <span
        className={cn(
          "flex h-11 w-11 shrink-0 items-center justify-center rounded-lg",
          done ? "bg-primary-bright/[0.16] text-primary-bright" : "bg-white/[0.07] text-[#c3c3cf]",
        )}
      >
        <Icon aria-hidden className="h-5 w-5" strokeWidth={done ? 3 : 2} />
      </span>
      <div className="min-w-0 flex-1">
        <h2 className="text-[15px] font-bold leading-5">{title}</h2>
        <p className={SOFT_TEXT}>{text}</p>
      </div>
      {completion !== "meals" && (
        <button
          type="button"
          disabled={pending}
          onClick={() => onSetClosed(completion === "open")}
          className={`${SOFT_BUTTON} shrink-0 gap-1.5`}
        >
          {pending && <Loader2 aria-hidden className="h-4 w-4 animate-spin" />}
          {completion === "open" ? "Boucler" : "Rouvrir"}
        </button>
      )}
    </section>
  );
}
