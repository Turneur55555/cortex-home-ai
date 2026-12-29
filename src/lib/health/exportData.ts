// Export multi-format des données utilisateur (CSV / JSON).
import { supabase } from "@/integrations/supabase/client";
import { localDateYMD } from "@/lib/dates";
import { fetchAllRows, fetchAllRowsForIds, type RangeableQuery } from "@/lib/supabase/pagedRead";

type Row = Record<string, unknown>;

/**
 * Toutes les tables qui portent une donnée de l'utilisateur, avec la colonne qui rend l'ordre total
 * (indispensable à la pagination, INVARIANTS §4.1). `exportData.test.ts` échoue si une table de la
 * base n'est ni ici, ni dans `NOT_EXPORTED` : une nouvelle fonction ne sera plus oubliée.
 */
export const EXPORTED_TABLES = {
  body_photo_analyses: "id",
  body_tracking: "id",
  books: "id",
  calorie_goal_adjustments: "id",
  cortex_ascensions: "id",
  daily_activity: "id",
  documents: "id",
  exercise_history: "id",
  exercise_sets: "id",
  exercises: "id",
  food_custom_foods: "id",
  food_favorites: "id",
  food_preferences: "user_id",
  foods: "id",
  macro_goal_adjustments: "id",
  meal_plans: "id",
  metabolic_profile: "user_id",
  nutrition: "id",
  nutrition_day_closures: "id",
  nutrition_favorites: "id",
  nutrition_goals: "user_id",
  physical_goals: "id",
  rank_promotions: "id",
  recipe_collection_recipes: "recipe_id",
  recipe_collections: "id",
  recipe_ingredients: "id",
  recipes: "id",
  saved_meals: "id",
  shopping_list: "id",
  stock_history: "id",
  supplement_logs: "id",
  supplements: "id",
  user_activity: "id",
  user_exercise_illustrations: "id",
  user_exercise_reference: "id",
  user_pdfs: "id",
  user_preferences: "id",
  user_stats: "user_id",
  weekly_plan_days: "id",
  weekly_reports: "id",
  workout_analyses: "id",
  workout_segments: "id",
  workout_template_exercises: "id",
  workout_template_segments: "id",
  workout_templates: "id",
  workouts: "id",
  xp_events: "id",
} as const;

/**
 * Technique : caches, compteurs, journal d'erreurs, sauvegardes, adresse qui reçoit les pesées. Et les
 * tables du Dressing, supprimé le 29/12/2026, jusqu'à leur effacement en base.
 */
export const NOT_EXPORTED = [
  "ai_cache",
  "data_backups",
  "error_logs",
  "outfit_feedback",
  "outfit_items",
  "outfits",
  "rate_limits",
  "wardrobe_items",
  "wardrobe_preferences",
  "weigh_in_links",
] as const;

type AnyTableClient = {
  from: (table: string) => {
    select: (
      columns: string,
      options: { count: "exact" },
    ) => {
      eq: (column: string, value: string) => { order: (column: string) => RangeableQuery };
      in: (column: string, values: string[]) => { order: (column: string) => RangeableQuery };
    };
  };
};

/**
 * Lit TOUT, page par page, complétude prouvée par le total de la base. La moindre table illisible
 * fait échouer l'export : un fichier « complet » auquel il manque des lignes est pire que pas de
 * fichier (jusqu'au 25/12/2026, il s'arrêtait à 1 000 lignes par table sans le dire).
 */
export async function fetchAll(userId: string): Promise<Record<string, Row[]>> {
  const client = supabase as unknown as AnyTableClient;
  const out: Record<string, Row[]> = {};

  out.users_profiles = await fetchAllRows<Row>(() =>
    client.from("users_profiles").select("*", { count: "exact" }).eq("id", userId).order("id"),
  );
  const names = Object.entries(EXPORTED_TABLES);
  // Six tables à la fois : assez rapide sur un téléphone, sans noyer la base.
  for (let i = 0; i < names.length; i += 6) {
    await Promise.all(
      names.slice(i, i + 6).map(async ([name, orderBy]) => {
        out[name] = await fetchAllRows<Row>(
          () =>
            client.from(name).select("*", { count: "exact" }).eq("user_id", userId).order(orderBy),
          { label: name },
        );
      }),
    );
  }
  // Les aliments d'un repas enregistré n'ont pas de `user_id` : ils suivent leur repas.
  out.saved_meal_items = await fetchAllRowsForIds<Row>(
    out.saved_meals.map((meal) => String(meal.id)),
    (ids) =>
      client
        .from("saved_meal_items")
        .select("*", { count: "exact" })
        .in("saved_meal_id", ids)
        .order("id"),
    { label: "saved_meal_items" },
  );
  return out;
}

function download(blob: Blob, filename: string) {
  const url = URL.createObjectURL(blob);
  const a = document.createElement("a");
  a.href = url;
  a.download = filename;
  document.body.appendChild(a);
  a.click();
  a.remove();
  // Safari lit le fichier APRÈS le clic : libérer l'adresse tout de suite annulait le téléchargement.
  setTimeout(() => URL.revokeObjectURL(url), 60_000);
}

function toCsv(rows: Row[]): string {
  if (!rows.length) return "";
  const cols = Array.from(
    rows.reduce((set, r) => {
      Object.keys(r).forEach((k) => set.add(k));
      return set;
    }, new Set<string>()),
  );
  const esc = (v: unknown) => {
    if (v === null || v === undefined) return "";
    const s = typeof v === "object" ? JSON.stringify(v) : String(v);
    return /[",\n]/.test(s) ? `"${s.replace(/"/g, '""')}"` : s;
  };
  return [cols.join(","), ...rows.map((r) => cols.map((c) => esc(r[c])).join(","))].join("\n");
}

export async function exportJson(userId: string, email?: string | null): Promise<number> {
  const data = await fetchAll(userId);
  const payload = {
    exported_at: new Date().toISOString(),
    user_id: userId,
    email: email ?? null,
    version: 3,
    ...data,
  };
  const blob = new Blob([JSON.stringify(payload, null, 2)], { type: "application/json" });
  download(blob, `icortex-export-${localDateYMD()}.json`);
  return Object.values(data).reduce((n, rows) => n + rows.length, 0);
}

/**
 * Export CSV : un ZIP contenant un fichier par table.
 * On utilise JSZip (déjà installé pour l'import Apple Health).
 */
export async function exportCsvZip(userId: string): Promise<number> {
  const { default: JSZip } = await import("jszip");
  const data = await fetchAll(userId);
  const zip = new JSZip();
  let total = 0;
  for (const [table, rows] of Object.entries(data)) {
    if (!rows.length) continue;
    // Le BOM : sans lui, Excel affiche « Ã© » à la place des accents.
    zip.file(`${table}.csv`, `\uFEFF${toCsv(rows)}`);
    total += rows.length;
  }
  zip.file(
    "README.txt",
    `Export ICORTEX — ${new Date().toISOString()}\nUn fichier CSV par table. UTF-8, séparateur virgule.\nLes photos et les PDF ne sont pas inclus : seulement leurs informations.\n`,
  );
  const blob = await zip.generateAsync({ type: "blob" });
  download(blob, `icortex-export-csv-${localDateYMD()}.zip`);
  return total;
}
