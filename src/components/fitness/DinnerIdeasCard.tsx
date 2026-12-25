import { Plus } from "lucide-react";
import {
  KICKER,
  MAIN_BUTTON,
  NOTE_CARD,
  SOFT_BUTTON,
  SOFT_TEXT,
} from "@/components/shared/noteStyles";
import type { DinnerIdea } from "@/lib/nutrition/dinnerIdeas";

const kcal = (value: number) => Math.round(value).toLocaleString("fr-FR");

/** Le créneau Dîner vide, le soir : trois dîners déjà mangés qui rentrent, un toucher chacun. */
export function DinnerIdeasCard({
  ideas,
  eaten,
  remaining,
  pending,
  onAdd,
  onPhoto,
  onDictate,
  onSearch,
}: {
  ideas: DinnerIdea[];
  eaten: { calories: number; proteins: number };
  /** `null` sans objectif : on ne promet pas que « ça rentre ». */
  remaining: { calories: number; proteins: number | null } | null;
  pending: boolean;
  onAdd: (idea: DinnerIdea) => void;
  onPhoto: () => void;
  onDictate: () => void;
  onSearch: () => void;
}) {
  const missingProteins = remaining?.proteins != null && remaining.proteins > 0;
  const count = ["", "Un", "Deux", "Trois"][ideas.length];
  return (
    <section aria-label="Ton dîner" className={NOTE_CARD}>
      <p className={KICKER}>Ton dîner</p>
      <h3 className="mt-1.5 text-lg font-bold leading-snug">
        {remaining
          ? `Il te reste ${kcal(remaining.calories)} kcal${
              missingProteins ? ` et ${remaining.proteins} g de protéines` : ""
            }`
          : "Reprends un de tes dîners"}
      </h3>
      <p className={SOFT_TEXT}>
        {count} de tes dîners {remaining && (ideas.length > 1 ? "qui rentrent" : "qui rentre")}
      </p>
      <ul className="mt-3">
        {ideas.map((idea) => (
          <li
            key={idea.date}
            className="flex items-center justify-between gap-3 border-t border-white/[0.09] py-3"
          >
            <div className="min-w-0 flex-1">
              <p className="text-[14.5px] font-bold leading-snug">{idea.label}</p>
              <p className={SOFT_TEXT}>
                <b className="text-foreground">{kcal(idea.calories)} kcal</b> · {idea.proteins} g de
                protéines
              </p>
              <p className="text-[13px] leading-snug text-primary-bright">
                Journée : {kcal(eaten.calories + idea.calories)} kcal,{" "}
                {Math.round(eaten.proteins + idea.proteins)} g
              </p>
            </div>
            <button
              type="button"
              disabled={pending}
              aria-label={`Ajouter : ${idea.label}`}
              onClick={() => onAdd(idea)}
              className={`${MAIN_BUTTON} w-11 shrink-0 px-0`}
            >
              <Plus aria-hidden className="h-5 w-5" strokeWidth={3} />
            </button>
          </li>
        ))}
      </ul>
      <div className="flex gap-2 border-t border-white/[0.09] pt-3">
        <button type="button" onClick={onPhoto} className={`${SOFT_BUTTON} flex-1`}>
          Photo
        </button>
        <button type="button" onClick={onDictate} className={`${SOFT_BUTTON} flex-1`}>
          Dicter
        </button>
        <button type="button" onClick={onSearch} className={`${SOFT_BUTTON} flex-1`}>
          Chercher
        </button>
      </div>
    </section>
  );
}
