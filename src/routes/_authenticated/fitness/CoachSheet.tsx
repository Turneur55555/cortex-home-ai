// Sensei^IA — dialogue de génération d'une séance de Musculation (questions, résumé, génération).

import { useMemo, useState } from "react";
import { toast } from "sonner";
import { useMutation } from "@tanstack/react-query";
import { ChevronLeft, Loader2 } from "lucide-react";
import { Sheet } from "@/components/shared/FormComponents";
import { DisciplineIcon } from "@/components/fitness/session/DisciplineIcon";
import type { MuscleId } from "@/lib/fitness/muscleMapping";
import type { MuscleRecovery } from "@/lib/fitness/recovery";
import { ENGINE_REGISTRY } from "@/lib/fitness/engines/registry";
import {
  STRENGTH_QUESTIONS,
  generateStrengthSession,
  type GeneratedSession,
} from "@/lib/fitness/engines/strengthEngine";
import type { SenseiAnswers } from "@/lib/fitness/engines/types";
import {
  QuestionRenderer,
  formatAnswerForSummary,
  isAnswerValid,
} from "@/components/fitness/sensei/QuestionRenderer";
import { buildMuscuSenseiContext } from "@/components/fitness/sensei/MuscleQuestionField";
import { useWorkouts } from "@/hooks/use-fitness";
import { useSenseiTrainingHistory } from "@/hooks/useSenseiTrainingHistory";
import { computePRs } from "@/utils/fitness/exercise-stats";
import { buildSenseiBriefing, type SenseiBriefing } from "@/lib/fitness/engines/senseiBriefing";

const DEFAULT_ANSWERS: SenseiAnswers = Object.fromEntries(
  STRENGTH_QUESTIONS.filter((q) => q.defaultValue !== undefined).map((q) => [q.id, q.defaultValue]),
);

const {
  label: MUSCU_LABEL,
  icon: MUSCU_ICON,
  accentClassName: MUSCU_ACCENT,
} = ENGINE_REGISTRY.muscu;

type Step = "intro" | "question" | "summary";

export function CoachSheet({
  onClose,
  onResult,
  recoveryMap,
}: {
  onClose: () => void;
  onResult: (session: GeneratedSession) => void;
  recoveryMap: Map<MuscleId, MuscleRecovery>;
}) {
  // Historique long, réservé au profil d'entraînement transmis à la génération.
  const { data: senseiHistory } = useSenseiTrainingHistory();
  const [step, setStep] = useState<Step>("question");
  const [answers, setAnswers] = useState<SenseiAnswers>(DEFAULT_ANSWERS);
  const [questionIndex, setQuestionIndex] = useState(0);
  const question = STRENGTH_QUESTIONS[questionIndex];
  const isLastQuestion = questionIndex === STRENGTH_QUESTIONS.length - 1;

  const restart = () => {
    setAnswers(DEFAULT_ANSWERS);
    setQuestionIndex(0);
    setStep("question");
  };

  const goNext = () => (isLastQuestion ? setStep("summary") : setQuestionIndex(questionIndex + 1));

  const goBack = () => {
    if (step === "summary") setStep("question");
    else if (questionIndex > 0) setQuestionIndex(questionIndex - 1);
    else setStep("intro");
  };

  const generate = useMutation({
    mutationFn: () =>
      generateStrengthSession(
        answers,
        buildMuscuSenseiContext(
          Array.isArray(answers.muscles) ? answers.muscles : [],
          recoveryMap,
          senseiHistory,
        ),
      ),
    onSuccess: (session) => {
      toast.success("Séance générée — ajuste-la avant d'enregistrer", {
        description: session.template.explanation?.length
          ? session.template.explanation.join(" · ")
          : undefined,
      });
      onResult(session);
    },
    onError: (e: Error) => toast.error(e.message),
  });

  const title = {
    intro: "Sensei — Quel entraînement aujourd'hui ?",
    question: `Sensei — ${question.prompt}`,
    summary: "Sensei — Résumé",
  }[step];

  return (
    <Sheet title={title} onClose={onClose}>
      <div className="space-y-4">
        {step === "intro" ? (
          <>
            <SenseiBriefingPanel recoveryMap={recoveryMap} />
            <div className="grid grid-cols-2 gap-2">
              <button
                type="button"
                onClick={restart}
                className={`flex flex-col items-center gap-2 rounded-xl border px-3 py-4 text-sm font-semibold transition-colors border-border bg-card text-foreground hover:border-primary/40 ${MUSCU_ACCENT}`}
              >
                <DisciplineIcon icon={MUSCU_ICON} className="h-5 w-5" />
                {MUSCU_LABEL}
              </button>
            </div>
          </>
        ) : (
          <button
            type="button"
            onClick={goBack}
            className="flex items-center gap-1 text-xs font-semibold text-muted-foreground hover:text-foreground"
          >
            <ChevronLeft className="h-3.5 w-3.5" />
            Précédent
          </button>
        )}

        {step === "question" && (
          <div className="space-y-4">
            <QuestionRenderer
              question={question}
              value={answers[question.id]}
              onChange={(value) => setAnswers((prev) => ({ ...prev, [question.id]: value }))}
              recoveryMap={recoveryMap}
            />
            <button
              type="button"
              onClick={goNext}
              disabled={!isAnswerValid(question, answers[question.id])}
              className="inline-flex h-12 w-full items-center justify-center rounded-xl bg-gradient-primary text-sm font-semibold text-primary-foreground shadow-glow disabled:opacity-50"
            >
              {isLastQuestion ? "Voir le résumé" : "Suivant"}
            </button>
          </div>
        )}

        {step === "summary" && (
          <div className="space-y-4">
            <div className="space-y-2 rounded-xl border border-border bg-surface p-3">
              {STRENGTH_QUESTIONS.map((q) => (
                <div key={q.id} className="flex items-baseline justify-between gap-3 text-xs">
                  <span className="text-muted-foreground">{q.prompt}</span>
                  <span className="font-semibold text-foreground">
                    {formatAnswerForSummary(q, answers[q.id])}
                  </span>
                </div>
              ))}
            </div>
            <button
              type="button"
              onClick={() => generate.mutate()}
              disabled={generate.isPending}
              className="inline-flex h-13 w-full items-center justify-center gap-2 rounded-xl bg-gradient-primary text-sm font-semibold text-primary-foreground shadow-glow disabled:opacity-50"
            >
              {generate.isPending && <Loader2 className="h-4 w-4 animate-spin" />}
              {generate.isPending ? "Génération…" : "⚔️ Forger mon épreuve"}
            </button>
          </div>
        )}
      </div>
    </Sheet>
  );
}

/** Repères en lecture seule : dernières disciplines, record, récupération. */
function SenseiBriefingPanel({ recoveryMap }: { recoveryMap: Map<MuscleId, MuscleRecovery> }) {
  const { data: workouts } = useWorkouts();
  const briefing: SenseiBriefing = useMemo(() => {
    const { prByName, nameByKey } = computePRs(workouts ?? []);
    const best = [...prByName].reduce<[string, number] | null>(
      (top, pr) => (pr[1] > (top?.[1] ?? 0) ? pr : top),
      null,
    );
    return buildSenseiBriefing({
      workouts: workouts ?? [],
      bestPR: best && { name: nameByKey.get(best[0]) ?? best[0], weight: best[1] },
      recoveryMap,
    });
  }, [workouts, recoveryMap]);
  const { recentDisciplines, bestPR, recovery } = briefing;
  if (recentDisciplines.length === 0 && !bestPR && recovery.fatiguedCount === 0) return null;

  return (
    <div className="space-y-1.5 rounded-xl border border-border bg-surface/60 p-3 text-[11px] text-muted-foreground">
      {recentDisciplines.length > 0 && (
        <p>
          <span className="font-semibold text-foreground/80">Dernièrement : </span>
          {recentDisciplines.map((d) => ENGINE_REGISTRY[d].label).join(", ")}
          {` · ${briefing.totalSessions} séances (${briefing.weeklySessions} cette semaine)`}
        </p>
      )}
      {bestPR && (
        <p>
          <span className="font-semibold text-foreground/80">Record : </span>
          {bestPR.name} {bestPR.weight} kg
        </p>
      )}
      {recovery.fatiguedCount > 0 && (
        <p>
          <span className="font-semibold text-foreground/80">Récupération : </span>
          {recovery.readyCount} groupe(s) prêt(s)
          {recovery.mostFatigued.length > 0 &&
            ` · encore en repos : ${recovery.mostFatigued.join(", ")}`}
        </p>
      )}
    </div>
  );
}
