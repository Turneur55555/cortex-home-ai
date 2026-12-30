import type { ReactNode } from "react";
import { ExercisePicture } from "@/components/fitness/program/ExercisePicture";
import { DragSheet } from "@/components/shared/DragSheet";
import { MAIN_BUTTON, SOFT_TEXT } from "@/components/shared/noteStyles";
import { useExerciseImageUrls } from "@/hooks/use-fitness";
import { describeContents, type CoachCard } from "@/lib/fitness/coachCards";
import { exerciseThumbnail } from "@/lib/fitness/exerciseLibrary";
import { describeLoad, describeSets } from "@/lib/fitness/pilot";
import { cn } from "@/lib/utils";

const SHEET_MARGIN = "(0.75rem + env(safe-area-inset-bottom))";

/** Le bouton d'une longue feuille reste sous le pouce ; la liste s'éteint avant de passer dessous. */
export function SheetFooter({ children }: { children: ReactNode }) {
  return (
    <div
      className="sticky -mx-5 bg-[linear-gradient(transparent,#121118_20px)] px-5 pt-6"
      // La feuille garde une marge en bas : sans la couvrir, la liste repasse sous le bouton.
      style={{ bottom: `calc(-1 * ${SHEET_MARGIN})`, paddingBottom: `calc${SHEET_MARGIN}` }}
    >
      {children}
    </div>
  );
}

/** Ce que contient une carte, exercice par exercice, avant de la jouer. */
export function SessionList({
  open,
  card,
  busy,
  onPlay,
  onClose,
}: {
  open: boolean;
  card: CoachCard;
  busy: boolean;
  onPlay: () => void;
  onClose: () => void;
}) {
  const { data: photos } = useExerciseImageUrls(card.exercises.map((e) => e.image_path));
  return (
    <DragSheet
      open={open}
      title={card.name}
      subtitle={`${describeContents(card)}, environ ${card.minutes} min`}
      onClose={onClose}
    >
      <ul>
        {card.exercises.map(({ name, image_path, sets }) => (
          <li key={name} className="flex min-h-[60px] items-center gap-3">
            <ExercisePicture
              image={exerciseThumbnail(name, image_path && photos?.get(image_path))}
              className="h-12 w-12 rounded-[14px]"
            />
            <span className="min-w-0 flex-1">
              <span className="block text-[15px] font-bold leading-tight">{name}</span>
              <span className={SOFT_TEXT}>{describeSets(sets)}</span>
            </span>
            {describeLoad(sets) ? (
              <span className="shrink-0 font-card text-[21px] font-bold leading-none">
                {describeLoad(sets)}
              </span>
            ) : (
              <span className="shrink-0 text-[12.5px] text-[#a9a9b8]">charge à trouver</span>
            )}
          </li>
        ))}
      </ul>
      {card.notes && <p className={cn(SOFT_TEXT, "mt-2")}>{card.notes}</p>}
      <SheetFooter>
        <button
          type="button"
          disabled={busy}
          onClick={onPlay}
          className={cn(MAIN_BUTTON, "h-[56px] w-full text-[16px]")}
        >
          Je joue celle-là
        </button>
      </SheetFooter>
    </DragSheet>
  );
}
