import { useState } from "react";
import { Loader2, Sparkles, Star } from "lucide-react";
import { DragSheet } from "@/components/shared/DragSheet";
import { PLAIN_CARD, SOFT_BUTTON, SOFT_TEXT } from "@/components/shared/noteStyles";
import { useDeepExerciseAI } from "@/hooks/useDeepExerciseAI";
import { useTrainingObjective } from "@/hooks/useTrainingObjective";
import {
  OBJECTIVE_LABELS,
  RELEVANCE_LABELS,
  type ExerciseAnalysis,
  type TrainingObjective,
} from "@/lib/fitness/analysis";
import { cn } from "@/lib/utils";

const OBJECTIVES = Object.keys(OBJECTIVE_LABELS) as TrainingObjective[];
const STARS = [1, 2, 3, 4, 5];

/** « L'avis du coach » : ce que vaut l'exercice pour ton objectif, quoi faire la prochaine fois, ce qui penche. */
export function AdviceSheet({
  open,
  analysis,
  onClose,
}: {
  open: boolean;
  analysis: ExerciseAnalysis;
  onClose: () => void;
}) {
  const deep = useDeepExerciseAI(analysis);
  const { objective: chosen, setObjective } = useTrainingObjective();
  const [isChoosing, setIsChoosing] = useState(false);
  const { relevance, objective, recommendations, imbalances, narrative } = analysis;

  const choices: Array<{ value: TrainingObjective | null; label: string }> = [
    { value: null, label: "Choix de l'app" },
    ...OBJECTIVES.map((value) => ({ value, label: OBJECTIVE_LABELS[value] })),
  ];

  return (
    <DragSheet above open={open} title="L'avis du coach" onClose={onClose}>
      <div className="flex flex-col gap-3 pb-4">
        <section aria-label="Pour ton objectif" className={PLAIN_CARD}>
          <div className="flex items-center justify-between gap-3">
            <p className="font-card text-[27px] font-extrabold leading-none">
              {RELEVANCE_LABELS[relevance.label]}
            </p>
            <p
              role="img"
              aria-label={`${relevance.stars} étoiles sur 5`}
              className="flex shrink-0 gap-0.5"
            >
              {STARS.map((star) => (
                <Star
                  key={star}
                  aria-hidden
                  className={cn(
                    "h-[18px] w-[18px]",
                    star <= relevance.stars
                      ? "fill-primary-glow text-primary-glow"
                      : "text-white/25",
                  )}
                />
              ))}
            </p>
          </div>
          <button
            type="button"
            aria-expanded={isChoosing}
            onClick={() => setIsChoosing(!isChoosing)}
            className="mt-1 flex min-h-[44px] w-full items-center justify-between gap-3 text-left text-[14px] leading-snug"
          >
            <span>
              Ton objectif : <b>{OBJECTIVE_LABELS[objective]}</b>
              {!chosen && (
                <span className="block text-[12.5px] text-[#a9a9b8]">choisi par l'app</span>
              )}
            </span>
            <span className="shrink-0 font-bold text-primary-bright">
              {isChoosing ? "Fermer" : "Changer"}
            </span>
          </button>
          {isChoosing && (
            <div className="flex flex-wrap gap-2 pb-1">
              {choices.map(({ value, label }) => {
                const isChosen = value === (chosen ?? null);
                return (
                  <button
                    key={label}
                    type="button"
                    aria-pressed={isChosen}
                    onClick={() => setObjective(value)}
                    className={cn(
                      "min-h-[44px] rounded-full px-4 text-[14px] font-semibold",
                      isChosen ? "bg-foreground text-background" : "bg-white/[0.09]",
                    )}
                  >
                    {label}
                  </button>
                );
              })}
            </div>
          )}
        </section>

        <section aria-label="En deux mots" className={PLAIN_CARD}>
          <p className="text-[15px] leading-[1.5]">{deep.text ?? narrative}</p>
          {deep.error && <p className="mt-2 text-[13px] text-destructive">{deep.error}</p>}
          {!deep.text && (
            <button
              type="button"
              disabled={deep.isLoading}
              onClick={deep.run}
              className={cn(SOFT_BUTTON, "mt-3 w-full gap-2")}
            >
              {deep.isLoading ? (
                <Loader2 aria-hidden className="h-4 w-4 animate-spin" />
              ) : (
                <Sparkles aria-hidden className="h-4 w-4" />
              )}
              {deep.isLoading ? "Il réfléchit…" : "Un avis plus complet"}
            </button>
          )}
        </section>

        <Advice title="La prochaine fois">
          {recommendations.map(({ text, rationale }) => (
            <Line key={text} text={text} detail={rationale} />
          ))}
        </Advice>
        <Advice title="Ton équilibre">
          {imbalances.length === 0 ? (
            <li className={cn(SOFT_TEXT, "pt-1.5")}>Rien ne penche dans tes dernières séances.</li>
          ) : (
            imbalances.map(({ text, recommendation }) => (
              <Line key={text} text={text} detail={recommendation} />
            ))
          )}
        </Advice>
      </div>
    </DragSheet>
  );
}

function Advice({ title, children }: { title: string; children: React.ReactNode }) {
  return (
    <section aria-label={title} className={PLAIN_CARD}>
      <h3 className="text-[15px] font-bold">{title}</h3>
      <ul className="divide-y divide-white/[0.07]">{children}</ul>
    </section>
  );
}

function Line({ text, detail }: { text: string; detail: string }) {
  return (
    <li className="py-2.5 last:pb-0">
      <p className="text-[15px] font-semibold leading-snug">{text}</p>
      <p className={cn(SOFT_TEXT, "mt-0.5")}>{detail}</p>
    </li>
  );
}
