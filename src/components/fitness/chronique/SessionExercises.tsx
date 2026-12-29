import { useState } from "react";
import { ChevronDown, Dumbbell } from "lucide-react";
import { exerciseThumbnail } from "@/lib/fitness/exerciseLibrary";
import { describeLoad, describeSets } from "@/lib/fitness/pilot";
import { describeEffort } from "@/lib/fitness/timedSets";
import type { ExerciseGroup } from "@/lib/fitness/workoutGrouping";
import { cn } from "@/lib/utils";

/** Les exercices d'une séance, dans l'ordre où ils ont été faits. Toucher en montre les séries. */
export function SessionExercises({
  groups,
  imageUrls,
  records,
  gymRecordOf,
  onOpenSheet,
  onRemove,
}: {
  groups: readonly ExerciseGroup[];
  imageUrls: ReadonlyMap<string, string> | undefined;
  /** Les exercices dont la charge a battu un record ici, et ceux faits pour la première fois. */
  records: ReadonlyMap<string, "record" | "nouveau">;
  /** « Record à Keep Cool : 65 kg », quand la salle est connue. */
  gymRecordOf: (group: ExerciseGroup) => string | null;
  onOpenSheet: (group: ExerciseGroup) => void;
  onRemove: (group: ExerciseGroup) => void;
}) {
  const [openKey, setOpenKey] = useState<string | null>(null);
  return (
    <ul>
      {groups.map((group) => {
        const image = exerciseThumbnail(
          group.name,
          group.imagePath ? imageUrls?.get(group.imagePath) : null,
        );
        const isOpen = openKey === group.key;
        const mark = records.get(group.key);
        const gymRecord = gymRecordOf(group);
        return (
          <li key={group.key} className="border-t border-white/[0.07]">
            <button
              type="button"
              aria-expanded={isOpen}
              onClick={() => setOpenKey(isOpen ? null : group.key)}
              className="flex min-h-[64px] w-full items-center gap-3 py-2 text-left active:opacity-80"
            >
              <Thumbnail image={image ?? null} />
              <span className="min-w-0 flex-1">
                <span className="line-clamp-2 text-[14.5px] font-semibold leading-[18px] first-letter:uppercase">
                  {group.name}
                </span>
                <span className="mt-0.5 block text-[12.5px] text-[#a3a3b3]">
                  {describeSets(group.series)}
                  {mark && (
                    <b className="ml-1.5 text-primary-glow">
                      {mark === "record" ? "Record" : "Première fois"}
                    </b>
                  )}
                </span>
              </span>
              <span className="shrink-0 whitespace-nowrap font-card text-[23px] font-extrabold leading-none">
                {describeLoad(group.series) ?? ""}
              </span>
              <ChevronDown
                aria-hidden
                className={cn(
                  "h-4 w-4 shrink-0 text-[#8f8f9e] transition-transform",
                  isOpen && "rotate-180",
                )}
              />
            </button>
            {isOpen && (
              <div className="pb-4">
                <ol className="flex flex-wrap gap-1.5">
                  {group.series.map((set) => (
                    <li
                      key={`${set.sourceId}-${set.index}`}
                      className="rounded-xl bg-white/[0.07] px-3 py-2 font-card text-[19px] font-bold leading-none"
                    >
                      {describeEffort(set) ?? "?"}
                      {set.weight !== null && set.weight > 0 && (
                        <span className="text-[#c3c3cf]">
                          {" × "}
                          {set.weight.toLocaleString("fr-FR", { maximumFractionDigits: 2 })} kg
                        </span>
                      )}
                    </li>
                  ))}
                </ol>
                {gymRecord && <p className="mt-2 text-[12.5px] text-[#a3a3b3]">{gymRecord}</p>}
                <div className="mt-3 flex gap-2">
                  <button
                    type="button"
                    onClick={() => onOpenSheet(group)}
                    className="h-11 flex-1 rounded-2xl bg-white/[0.09] text-[13.5px] font-bold active:scale-[0.98]"
                  >
                    Voir la fiche
                  </button>
                  <button
                    type="button"
                    onClick={() => onRemove(group)}
                    className="h-11 rounded-2xl bg-white/[0.05] px-4 text-[13.5px] font-bold text-destructive active:scale-[0.98]"
                  >
                    Retirer
                  </button>
                </div>
              </div>
            )}
          </li>
        );
      })}
    </ul>
  );
}

/** L'image de l'exercice ; une haltère quand il n'en a pas, ou qu'elle ne se charge pas. */
function Thumbnail({ image }: { image: string | null }) {
  const [broken, setBroken] = useState<string | null>(null);
  return (
    <span className="flex h-12 w-12 shrink-0 items-center justify-center overflow-hidden rounded-xl bg-white/[0.07] text-primary-bright">
      {image && image !== broken ? (
        <img
          src={image}
          alt=""
          loading="lazy"
          onError={() => setBroken(image)}
          className="h-full w-full object-cover"
        />
      ) : (
        <Dumbbell aria-hidden className="h-5 w-5" />
      )}
    </span>
  );
}
