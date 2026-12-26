import { useState } from "react";
import { WorkedMuscles } from "@/components/fitness/BodyMap";
import { exerciseToMuscles } from "@/lib/fitness/muscleMapping";
import { cn } from "@/lib/utils";

/** L'image d'un exercice : `drawing` pour l'animation de la bibliothèque, sur fond blanc. */
export interface ExercisePicture {
  url: string;
  drawing: boolean;
}

/**
 * Le mouvement, en grand. Sans image (ou si elle ne charge pas, hors connexion), les muscles
 * travaillés prennent sa place ; sans rien à montrer, la place est laissée aux chiffres.
 */
export function ExerciseStage({
  name,
  picture,
  onOpen,
  className,
}: {
  name: string;
  picture: ExercisePicture | null;
  onOpen: () => void;
  className?: string;
}) {
  const [brokenUrl, setBrokenUrl] = useState<string | null>(null);
  const muscles = exerciseToMuscles(name);
  const shown = picture && picture.url !== brokenUrl ? picture : null;
  if (!shown && muscles.length === 0) return <div className={className} />;

  return (
    <button
      type="button"
      onClick={onOpen}
      aria-label={`Fiche de l'exercice ${name}`}
      className={cn(
        "relative flex items-center justify-center overflow-hidden rounded-[30px]",
        shown?.drawing ? "bg-white" : "bg-white/[0.05]",
        className,
      )}
    >
      {shown ? (
        <>
          {/* Une photo a son propre cadre : elle se prolonge en flou, sans bandes vides. */}
          {!shown.drawing && (
            <img
              src={shown.url}
              alt=""
              className="absolute inset-0 h-full w-full scale-110 object-cover opacity-60 blur-2xl"
            />
          )}
          <img
            key={shown.url}
            src={shown.url}
            alt={name}
            // Lisible par le Service Worker, qui la garde pour la salle (scripts/generate-sw.mjs).
            crossOrigin={shown.drawing ? "anonymous" : undefined}
            onError={() => setBrokenUrl(shown.url)}
            className={cn(
              "relative h-full w-full object-contain",
              // Le contraste rend blanc le fond légèrement gris de certaines animations.
              shown.drawing && "p-2.5 brightness-105 contrast-[1.12]",
            )}
          />
        </>
      ) : (
        <WorkedMuscles muscles={muscles} />
      )}
    </button>
  );
}
