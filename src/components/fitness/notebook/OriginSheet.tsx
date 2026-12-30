import type { ReactNode } from "react";
import { DragSheet } from "@/components/shared/DragSheet";
import { KICKER, SOFT_TEXT } from "@/components/shared/noteStyles";
import type { RecipeWithMacros } from "@/hooks/useRecipes";
import { dayMonth } from "@/lib/fitness/pilot";
import { localDateYMD } from "@/lib/dates";
import { confidenceLabel } from "@/lib/nutrition/recipeImport";

/** « 9 août 2026 ». */
const fullDate = (iso: string) => {
  const day = new Date(iso);
  return `${dayMonth(localDateYMD(day))} ${day.getFullYear()}`;
};

/** D'où vient la recette : la vidéo, ce qu'en disait son auteur, et ce que l'app en a compris. */
export function OriginSheet({
  open,
  recipe,
  onClose,
}: {
  open: boolean;
  recipe: RecipeWithMacros;
  onClose: () => void;
}) {
  const { source_author, source_url, confidence, last_reanalyzed_at, reanalysis_count } = recipe;
  const from = source_author ? `, de @${source_author.replace(/^@/, "")}` : "";
  return (
    <DragSheet open={open} title="D'où elle vient" onClose={onClose}>
      <p className="text-[15px] leading-snug">
        Ajoutée le {fullDate(recipe.created_at)}
        {from}.
      </p>
      {last_reanalyzed_at && (
        <p className={SOFT_TEXT}>
          Vidéo réanalysée {reanalysis_count > 1 ? `${reanalysis_count} fois, la dernière ` : ""}le{" "}
          {fullDate(last_reanalyzed_at)}.
        </p>
      )}
      {source_url && (
        <a
          href={source_url}
          target="_blank"
          rel="noopener noreferrer"
          className="inline-flex min-h-11 items-center text-[14px] font-semibold text-primary-glow underline"
        >
          Voir la vidéo
        </a>
      )}
      {confidence !== null && source_url && (
        <Part title={`Fiabilité des valeurs : ${confidenceLabel(confidence).toLowerCase()}`}>
          {recipe.notes}
        </Part>
      )}
      {(confidence === null || !source_url) && recipe.notes && (
        <Part title="Note">{recipe.notes}</Part>
      )}
      {recipe.ai_summary && <Part title="En résumé">{recipe.ai_summary}</Part>}
      {recipe.source_description && (
        <Part title="Le texte d'origine">{recipe.source_description}</Part>
      )}
    </DragSheet>
  );
}

const Part = ({ title, children }: { title: string; children: ReactNode }) => (
  <section className="mt-4">
    <h3 className={KICKER}>{title}</h3>
    {children && (
      <p className="mt-1.5 whitespace-pre-line break-words text-[14px] leading-relaxed text-[#d9d9e2]">
        {children}
      </p>
    )}
  </section>
);
