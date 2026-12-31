import type { ReactNode } from "react";
import { Camera, Menu } from "lucide-react";
import { ExerciseStage, type ExercisePicture } from "@/components/fitness/pilot/ExerciseStage";
import { SetDials, type SetField } from "@/components/fitness/pilot/SetDials";
import type { PerformedSet } from "@/lib/fitness/performedSets";
import type { CoachLine } from "@/lib/fitness/pilot";
import { cn } from "@/lib/utils";

/** Une série : le mouvement, deux chiffres, un bouton. Tout le reste a disparu. */
export function PilotSet({
  position,
  name,
  subtitle,
  coach,
  draft,
  timed,
  isBodyweight,
  better,
  picture,
  profile,
  onChange,
  onEdit,
  onStart,
  onValidate,
  onOverview,
  onFinish,
  onOpenStats,
  onCamera,
}: {
  /** « Exercice 1 sur 10 » */
  position: string;
  name: string;
  subtitle: string;
  /** `null` tant que l'historique n'est pas lu. */
  coach: CoachLine | null;
  draft: PerformedSet;
  /** La série se compte en secondes (`lib/fitness/timedSets.ts`). */
  timed: boolean;
  /** L'exercice se fait au poids du corps : la charge est celle qu'on y ajoute. */
  isBodyweight: boolean;
  /** Ce qui dépasse la dernière fois se voit sur le chiffre. */
  better: { weight: boolean; effort: boolean };
  picture: ExercisePicture | null;
  profile: ReactNode;
  onChange: (draft: PerformedSet) => void;
  onEdit: (field: SetField) => void;
  /** Lance le chrono d'une série au temps. */
  onStart: () => void;
  onValidate: () => void;
  onOverview: () => void;
  onFinish: () => void;
  onOpenStats: () => void;
  /** Compter à la caméra ; `null` : elle ne sait pas compter cet exercice, rien ne la propose. */
  onCamera: (() => void) | null;
}) {
  return (
    <div
      className="flex h-full flex-col px-5"
      style={{
        paddingTop: "max(1rem, env(safe-area-inset-top))",
        paddingBottom: "max(1.375rem, env(safe-area-inset-bottom))",
      }}
    >
      <div className="flex shrink-0 items-center justify-between">
        <p className="text-[15px] font-semibold text-muted-foreground">{position}</p>
        <div className="flex gap-2">
          <button
            type="button"
            onClick={onOverview}
            aria-label="Voir toute la séance"
            className="flex h-11 w-12 items-center justify-center rounded-2xl bg-white/[0.07] active:bg-white/15"
          >
            <Menu aria-hidden className="h-5 w-5" />
          </button>
          <button
            type="button"
            onClick={onFinish}
            className="h-11 rounded-2xl bg-white/[0.07] px-4 text-[15px] font-semibold active:bg-white/15"
          >
            Finir
          </button>
        </div>
      </div>

      {profile}

      <div className="relative mt-3.5 max-h-[440px] min-h-0 flex-1 [@media(max-height:600px)]:invisible">
        <ExerciseStage
          name={name}
          picture={picture}
          onOpen={onOpenStats}
          className="h-full w-full"
        />
        {onCamera && (
          <button
            type="button"
            onClick={onCamera}
            aria-label="Compter avec la caméra"
            // En haut : en bas, il cachait les pieds pendant le mouvement.
            className="absolute right-3 top-3 flex h-11 w-11 items-center justify-center rounded-full bg-background ring-1 ring-inset ring-white/10 active:scale-95"
          >
            <Camera aria-hidden className="h-5 w-5 text-primary-glow" />
          </button>
        )}
      </div>

      <h1
        className={cn(
          // `mt-auto` : sur un très grand écran, le bouton reste sous le pouce.
          "mt-auto shrink-0 text-balance pt-4 font-card font-extrabold tracking-[-0.3px]",
          name.length <= 24 ? "text-[38px]" : "text-[30px]",
          "leading-[1.05]",
        )}
      >
        {name}
      </h1>
      <p className="mt-0.5 shrink-0 text-[16px] leading-[22px] text-muted-foreground">{subtitle}</p>

      <SetDials
        className="mt-4"
        draft={draft}
        timed={timed}
        isBodyweight={isBodyweight}
        better={better}
        onChange={onChange}
        onEdit={onEdit}
      />

      <p
        className={cn(
          "mt-3.5 min-h-5 shrink-0 text-center text-[15px] font-semibold leading-5",
          coach?.tone === "hint" ? "text-muted-foreground" : "text-primary-glow",
        )}
      >
        {coach?.text}
      </p>
      <div className="mt-3.5 flex h-[clamp(76px,12dvh,104px)] shrink-0 gap-2">
        <button
          type="button"
          onClick={timed ? onStart : onValidate}
          className="flex-1 rounded-[34px] bg-primary-bright font-card text-[40px] font-extrabold text-background active:scale-[0.98]"
        >
          {timed ? "Démarrer" : "Série faite"}
        </button>
        {timed && (
          <button
            type="button"
            onClick={onValidate}
            className="w-28 rounded-[34px] border border-white/15 bg-secondary px-2 text-[15px] font-semibold leading-[19px] active:scale-[0.98]"
          >
            Série faite
          </button>
        )}
      </div>
    </div>
  );
}
