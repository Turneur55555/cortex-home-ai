// Porte d'entrée unique « Nouvelle séance » : séance libre, modèle enregistré ou Sensei.
// Cardio, HYROX, Course… s'ajoutent comme blocs dans une séance de Musculation (ActiveWorkoutView).

import { ChevronRight, ListChecks, Sparkles, Zap } from "lucide-react";
import { Sheet } from "@/components/shared/FormComponents";

export function NewSessionSheet({
  onClose,
  onChooseBlank,
  onChooseSaved,
  onChooseCoach,
}: {
  onClose: () => void;
  onChooseBlank: () => void;
  onChooseSaved: () => void;
  onChooseCoach: () => void;
}) {
  const modes = [
    {
      Icon: Zap,
      title: "Libre",
      description: "Choisis un nom et une salle, ajoute tes exercices au fil de la séance.",
      onChoose: onChooseBlank,
    },
    {
      Icon: ListChecks,
      title: "Modèle",
      description: "Repars d'une séance sauvegardée (Push, Jambes, HYROX Force...).",
      onChoose: onChooseSaved,
    },
    {
      Icon: Sparkles,
      title: "Coach IA",
      description: "Le Sensei te pose quelques questions et prépare la séance.",
      onChoose: onChooseCoach,
    },
  ];

  return (
    <Sheet title="Musculation" onClose={onClose}>
      <div className="space-y-3">
        {modes.map(({ Icon, title, description, onChoose }) => (
          <button
            key={title}
            type="button"
            onClick={() => {
              onClose();
              onChoose();
            }}
            className="flex w-full items-center gap-4 rounded-2xl border border-border bg-surface p-4 text-left transition-colors hover:border-primary/40 disabled:opacity-50"
          >
            <span className="flex h-12 w-12 shrink-0 items-center justify-center rounded-xl bg-primary/15 text-primary">
              <Icon className="h-5 w-5" />
            </span>
            <span className="min-w-0 flex-1">
              <span className="block text-sm font-semibold text-foreground">{title}</span>
              <span className="mt-0.5 block text-xs text-muted-foreground">{description}</span>
            </span>
            <ChevronRight className="h-4 w-4 shrink-0 text-muted-foreground" />
          </button>
        ))}
      </div>
    </Sheet>
  );
}
