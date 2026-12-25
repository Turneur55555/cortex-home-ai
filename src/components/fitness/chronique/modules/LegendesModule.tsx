// ============================================================
// LES CHRONIQUES — Module « Les Légendes ».
//
// Mission unique : montrer, d'un coup d'œil, où est allé le travail du joueur, groupe musculaire par
// groupe musculaire. Hero = ClassCard (Classe principale). Le détail d'une famille (exercices et
// records) vit dans FamilyDetailSheet. Le NIVEAU, lui, se lit sur la carte joueur et nulle part ailleurs.
// ============================================================

import { useMemo, useState } from "react";
import { Crown } from "lucide-react";
import type { WorkoutRow } from "@/components/fitness/WorkoutCard";
import type { ExerciseStats } from "@/utils/fitness/exercise-stats";
import { SectionReveal } from "@/components/fitness/SectionReveal";
import { ClassCard } from "@/components/profile/ClassCard";
import { computeLegendFamilies, type WorkoutLike } from "@/lib/fitness/chronicles";
import { formatTonnage } from "@/lib/fitness/strength";
import { ModuleSectionTitle, PopIn, ShareGauge } from "../livreParts";
import { FamilyDetailSheet } from "./FamilyDetailSheet";

interface Props {
  workouts: WorkoutRow[];
  stats: ExerciseStats;
}

export function LegendesModule({ workouts, stats }: Props) {
  const families = useMemo(() => computeLegendFamilies(workouts as WorkoutLike[]), [workouts]);
  const [openFamilyId, setOpenFamilyId] = useState<string | null>(null);
  const openFamily = families.find((f) => f.id === openFamilyId) ?? null;
  const top = families[0]?.volume ?? 0;

  return (
    <div className="flex flex-col gap-6">
      <SectionReveal>
        <ClassCard workouts={workouts} />
      </SectionReveal>

      <SectionReveal delay={0.05}>
        <ModuleSectionTitle
          icon={<Crown className="h-4 w-4" />}
          hint="Tout ce que tu as soulevé, par groupe. Touche un groupe pour voir ses exercices."
        >
          Ton travail par groupe musculaire
        </ModuleSectionTitle>
        <div className="grid grid-cols-2 gap-3">
          {families.map((f, i) => (
            <PopIn key={f.id} delay={i * 0.05}>
              <button
                type="button"
                onClick={() => setOpenFamilyId(f.id)}
                className="flex h-full w-full flex-col rounded-2xl border border-white/[0.07] bg-white/[0.03] p-3.5 text-left transition-transform active:scale-[0.98]"
              >
                <span className="text-[13px] font-semibold leading-snug text-white/80">
                  {f.title}
                </span>
                {f.volume > 0 ? (
                  <>
                    <span className="mt-2 text-[26px] font-extrabold leading-none tracking-tight tabular-nums text-primary-glow">
                      {formatTonnage(f.volume)}
                    </span>
                    <span className="mb-2.5 mt-1 text-[12px] text-muted-foreground">
                      {f.sets.toLocaleString("fr-FR")} séries
                    </span>
                    <span className="mt-auto block">
                      <ShareGauge percent={(f.volume / top) * 100} />
                    </span>
                  </>
                ) : (
                  <span className="mt-2 text-[12px] text-muted-foreground">
                    Pas encore entraîné
                  </span>
                )}
              </button>
            </PopIn>
          ))}
        </div>
      </SectionReveal>

      {openFamily && (
        <FamilyDetailSheet
          family={openFamily}
          workouts={workouts}
          stats={stats}
          onClose={() => setOpenFamilyId(null)}
        />
      )}
    </div>
  );
}
