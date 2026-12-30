import { ChevronRight } from "lucide-react";
import { ExercisePicture } from "@/components/fitness/program/ExercisePicture";
import { DragSheet } from "@/components/shared/DragSheet";
import { exerciseThumbnail } from "@/lib/fitness/exerciseLibrary";

/** Des exercices du même muscle principal : une proximité, pas une progression. */
export function SimilarSheet({
  open,
  exercises,
  onSelect,
  onClose,
}: {
  open: boolean;
  exercises: ReadonlyArray<{ name: string }>;
  onSelect?: (name: string) => void;
  onClose: () => void;
}) {
  return (
    <DragSheet
      above
      open={open}
      title="Exercices proches"
      subtitle="Le même muscle, autrement"
      onClose={onClose}
    >
      <ul className="pb-4">
        {exercises.map(({ name }) => (
          <li key={name}>
            <button
              type="button"
              disabled={!onSelect}
              onClick={() => onSelect?.(name)}
              className="flex min-h-[64px] w-full items-center gap-3 text-left active:opacity-70"
            >
              <ExercisePicture
                image={exerciseThumbnail(name)}
                className="h-[52px] w-[52px] rounded-[14px]"
              />
              <span className="min-w-0 flex-1 text-[15.5px] font-bold leading-tight">{name}</span>
              {onSelect && <ChevronRight aria-hidden className="h-4 w-4 text-[#a9a9b8]" />}
            </button>
          </li>
        ))}
      </ul>
    </DragSheet>
  );
}
