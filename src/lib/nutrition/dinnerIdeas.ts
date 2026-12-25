// « Ton dîner » : trois dîners déjà mangés qui rentrent dans ce qu'il reste — zéro React, zéro réseau.
//
// Le dîner change tous les soirs : une seule habitude ne le devine pas. On propose donc des dîners
// RÉELS, repris tels qu'ils ont été notés (mêmes aliments, mêmes quantités, mêmes valeurs), et
// jamais une recette inventée ni un dîner qui ferait dépasser l'objectif.

import { addDaysYMD } from "@/lib/dates";
import { groupBy } from "@/lib/groupBy";
import { foodIdentity, type NutritionHistoryRow } from "./habits";

/** En dessous, c'est un dîner noté à moitié : le proposer tromperait. */
const MIN_DINNER_KCAL = 250;
/** Aliments qui suffisent à nommer un dîner, et à dire que deux dîners sont le même. */
const NAMED_FOODS = 4;
const SAME_DINNER_FOODS = 4;
/** Ce que tu manges en ce moment d'abord ; plus ancien, seulement pour compléter. */
const RECENT_DAYS = 45;

export interface DinnerIdea {
  /** Le jour où ce dîner a été mangé. */
  date: string;
  label: string;
  calories: number;
  proteins: number;
  rows: NutritionHistoryRow[];
}

const sum = (rows: readonly NutritionHistoryRow[], field: "calories" | "proteins") =>
  Math.round(rows.reduce((total, row) => total + (row[field] ?? 0), 0));

/** « Blanc de poulet cru (origine France), barquette » → « blanc de poulet ». */
function shortFoodName(name: string): string {
  const short = name
    .replace(/\([^)]*\)/g, " ")
    .split(",")[0]
    .replace(/\s+\d+\s*%/g, " ")
    .replace(/\s+(crue?s?|cuite?s?)\s*$/i, "")
    .replace(/\s+/g, " ")
    .trim();
  return short.toLocaleLowerCase("fr-FR").replace(/oeuf/g, "œuf");
}

export function dinnerIdeas(input: {
  history: readonly NutritionHistoryRow[];
  /** La journée à compléter : ce qu'on y a noté ne se propose pas à elle-même. */
  date: string;
  /** Ce qu'il reste à manger ; `null` sans objectif calorique. */
  remainingCalories: number | null;
  remainingProteins: number | null;
  limit?: number;
}): DinnerIdea[] {
  const { remainingCalories, remainingProteins, limit = 3 } = input;
  const dinners = groupBy(
    input.history.filter((row) => row.meal === "diner" && row.date !== input.date),
    (row) => row.date,
  );

  const candidates = [...dinners]
    .sort(([a], [b]) => b.localeCompare(a))
    .flatMap(([date, unsorted]): DinnerIdea[] => {
      // Un aliment sans nom ou sans calories : le total serait faux.
      if (unsorted.some((row) => !row.name?.trim() || row.calories == null)) return [];
      const rows = [...unsorted].sort((a, b) => (b.calories ?? 0) - (a.calories ?? 0));
      const calories = sum(rows, "calories");
      if (calories < MIN_DINNER_KCAL) return [];
      if (remainingCalories != null && calories > remainingCalories) return [];
      const names = [...new Set(rows.map((row) => shortFoodName(row.name!)))].slice(0, NAMED_FOODS);
      const label = names.join(", ");
      return [
        {
          date,
          label: label.charAt(0).toLocaleUpperCase("fr-FR") + label.slice(1),
          calories,
          proteins: sum(rows, "proteins"),
          rows,
        },
      ];
    });

  // Le même dîner mangé trois fois ne prend qu'une place : la plus récente.
  const seen = new Set<string>();
  const distinct = candidates.filter((dinner) => {
    const signature = [...new Set(dinner.rows.map((row) => foodIdentity(row.name)))]
      .slice(0, SAME_DINNER_FOODS)
      .sort()
      .join("|");
    if (seen.has(signature)) return false;
    seen.add(signature);
    return true;
  });

  // Parmi les dîners du moment, celui qui couvre le mieux les protéines manquantes d'abord.
  const covered = (dinner: DinnerIdea) =>
    remainingProteins != null && remainingProteins > 0
      ? Math.min(dinner.proteins, remainingProteins)
      : dinner.proteins;
  const recentFrom = addDaysYMD(input.date, -RECENT_DAYS);
  const isRecent = (dinner: DinnerIdea) => Number(dinner.date >= recentFrom);
  return distinct
    .sort(
      (a, b) =>
        isRecent(b) - isRecent(a) || covered(b) - covered(a) || b.date.localeCompare(a.date),
    )
    .slice(0, limit);
}

/** Les lignes à ajouter au journal pour reprendre ce dîner (la date et le repas restent à poser). */
export function dinnerEntries(idea: DinnerIdea) {
  return idea.rows.map(({ date: _date, meal: _meal, created_at: _at, name, ...values }) => ({
    ...values,
    name: name ?? "",
    serving_count: values.serving_count ?? 1,
    percentage_consumed: 100,
  }));
}
