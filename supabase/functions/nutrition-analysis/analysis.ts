// Calcul pur de l'analyse des micronutriments — aucun accès réseau ni base.
// L'edge function (index.ts) lit les données, ce module les résume.
//
// Correctif du 01/12/2026 : l'apport moyen était divisé par TOUS les jours de
// la période, y compris ceux où rien (ou presque) n'était saisi. Avec un dîner
// saisi 2 jours sur 20 depuis le 9 novembre, chaque micronutriment ressortait
// « bas » ou « carencé » par simple absence de saisie. Désormais : seules les
// journées COMPLÈTES comptent (INVARIANTS §6.1), au dénominateur comme au
// numérateur.

export const RDA: Record<string, { rda: number; unit: string; label: string }> = {
  iron: { rda: 11, unit: "mg", label: "Fer" },
  calcium: { rda: 950, unit: "mg", label: "Calcium" },
  magnesium: { rda: 380, unit: "mg", label: "Magnésium" },
  zinc: { rda: 11, unit: "mg", label: "Zinc" },
  potassium: { rda: 3500, unit: "mg", label: "Potassium" },
  vitamin_c: { rda: 110, unit: "mg", label: "Vitamine C" },
  vitamin_d: { rda: 15, unit: "µg", label: "Vitamine D" },
  vitamin_b12: { rda: 4, unit: "µg", label: "Vitamine B12" },
  folate: { rda: 330, unit: "µg", label: "Folates (B9)" },
  vitamin_a: { rda: 750, unit: "µg", label: "Vitamine A" },
  vitamin_b6: { rda: 1.7, unit: "mg", label: "Vitamine B6" },
  vitamin_e: { rda: 12, unit: "mg", label: "Vitamine E" },
};

/** Colonnes de `foods` correspondant à chaque clé RDA. */
export const MICRO_COL: Record<string, string> = {
  iron: "iron_mg",
  calcium: "calcium_mg",
  magnesium: "magnesium_mg",
  zinc: "zinc_mg",
  potassium: "potassium_mg",
  vitamin_c: "vitamin_c_mg",
  vitamin_d: "vitamin_d_ug",
  vitamin_b12: "vitamin_b12_ug",
  folate: "vitamin_b9_ug",
  vitamin_a: "vitamin_a_ug",
  vitamin_b6: "vitamin_b6_mg",
  vitamin_e: "vitamin_e_mg",
};

export const normalize = (s: string) =>
  (s ?? "")
    .toLowerCase()
    .normalize("NFD")
    .replace(/[̀-ͯ]/g, "")
    .replace(/[^a-z0-9\s]/g, " ")
    .replace(/\s+/g, " ")
    .trim();

export function supplementNutrient(title: string): string | null {
  const t = normalize(title);
  if (t.includes("zinc")) return "zinc";
  if (t.includes("magnesium")) return "magnesium";
  if (/\bfer\b/.test(t) || t.includes("iron")) return "iron";
  if (t.includes("calcium")) return "calcium";
  if (t.includes("potassium")) return "potassium";
  if (t.includes("vitamine c") || t === "vit c") return "vitamin_c";
  if (t.includes("vitamine d")) return "vitamin_d";
  if (t.includes("b12")) return "vitamin_b12";
  if (t.includes("folate") || t.includes("b9")) return "folate";
  if (t.includes("vitamine a")) return "vitamin_a";
  if (t.includes("b6")) return "vitamin_b6";
  if (t.includes("vitamine e")) return "vitamin_e";
  return null;
}

export function parseDose(desc: string, unit: string): number | null {
  if (!desc) return null;
  // L'unité ne doit pas être le début d'un mot : « 1 gélule de 25 µg » se
  // lisait « 1 g » (= 1 000 000 µg de vitamine D, statut « ok » garanti).
  const m = desc.replace(",", ".").match(/([\d.]+)\s*(mcg|µg|ug|mg|g)(?!\p{L})/iu);
  if (!m) return null;
  const v = parseFloat(m[1]);
  if (!Number.isFinite(v)) return null;
  const u = m[2].toLowerCase();
  let inMg: number;
  if (u === "g") inMg = v * 1000;
  else if (u === "mg") inMg = v;
  else inMg = v / 1000;
  return unit === "µg" ? inMg * 1000 : inMg;
}

/** Micros d'une ligne `foods` (colonnes, source unique depuis le 26/06/2026). */
export function microsFromFood(food: Record<string, unknown>): Record<string, number> {
  const out: Record<string, number> = {};
  for (const key of Object.keys(RDA)) {
    const v = food[MICRO_COL[key]];
    if (v != null && Number.isFinite(Number(v))) out[key] = Number(v);
  }
  return out;
}

/**
 * Aliment du catalogue pour un nom saisi : nom exact, sinon le nom saisi comme
 * séquence de MOTS ENTIERS dans le nom catalogue (le plus court gagne). Un
 * repas composé (« Riz poulet edamame ») ne matche jamais un seul ingrédient.
 */
export function matchFood<T extends { normalized_name?: unknown }>(
  name: string,
  foods: ReadonlyArray<T>,
): T | null {
  const n = normalize(name);
  if (n.length < 3) return null;
  let best: T | null = null;
  for (const f of foods) {
    const fn = String(f.normalized_name ?? "");
    if (!fn) continue;
    if (fn === n) return f;
    if (
      (" " + fn + " ").includes(" " + n + " ") &&
      (!best || fn.length < String(best.normalized_name).length)
    ) {
      best = f;
    }
  }
  return best;
}

export type MicroProfile = {
  kcal100: number;
  micros: Record<string, number>;
  source: "catalog" | "usda" | "ai";
};

export type NutrientStatus = "ok" | "low" | "deficient" | "unknown";

export interface NutrientSummary {
  key: string;
  label: string;
  unit: string;
  rda: number;
  intake: number;
  intake_from_supplements: number;
  pct: number;
  status: NutrientStatus;
}

export interface IntakeSummary {
  nutrients: NutrientSummary[];
  signals: NutrientSummary[];
  /** Part (0..1) des aliments des journées complètes dont on connaît les micros. */
  coverage: number;
  /** Aliments des journées complètes (ceux qui comptent). */
  rowsConsidered: number;
  completeDays: number;
}

/**
 * Apport moyen par JOURNÉE COMPLÈTE. Sans journée complète, aucun statut n'est
 * donné (« unknown ») sauf la part apportée par les compléments.
 */
export function summarizeIntake(input: {
  rows: ReadonlyArray<{ name: string | null; calories: number | null; date: string }>;
  completeDates: ReadonlySet<string>;
  profiles: ReadonlyMap<string, MicroProfile>;
  supplementsDaily: Readonly<Record<string, number>>;
  /**
   * Nutriments apportés par un complément actif dont la dose n'est pas
   * chiffrable (« 2 gélules ») : l'apport réel est inconnu, on ne conclut donc
   * jamais à un manque pour eux.
   */
  supplementsUnquantified?: ReadonlySet<string>;
}): IntakeSummary {
  const considered = input.rows.filter((r) => input.completeDates.has(r.date));
  const completeDays = input.completeDates.size;
  const totals: Record<string, number> = {};
  let covered = 0;
  for (const row of considered) {
    const prof = input.profiles.get(String(row.name ?? ""));
    if (!prof || prof.kcal100 <= 0) continue;
    const grams = (Number(row.calories) / prof.kcal100) * 100;
    if (!Number.isFinite(grams) || grams <= 0) continue;
    covered++;
    for (const k of Object.keys(RDA)) {
      if (prof.micros[k] != null) totals[k] = (totals[k] ?? 0) + prof.micros[k] * (grams / 100);
    }
  }

  const coverage = considered.length ? covered / considered.length : 0;
  const nutrients = Object.entries(RDA).map(([key, meta]): NutrientSummary => {
    const fromFood = completeDays > 0 ? (totals[key] ?? 0) / completeDays : 0;
    const fromSupp = input.supplementsDaily[key] ?? 0;
    const intake = Math.round((fromFood + fromSupp) * 10) / 10;
    const pct = Math.round((intake / meta.rda) * 100);
    let status: NutrientStatus;
    if ((completeDays === 0 || coverage < 0.3) && fromSupp === 0) status = "unknown";
    else if (completeDays === 0 && pct < 80) status = "unknown";
    else if (input.supplementsUnquantified?.has(key) && pct < 80) status = "unknown";
    else if (pct >= 80) status = "ok";
    else if (pct >= 50) status = "low";
    else status = "deficient";
    return {
      key,
      label: meta.label,
      unit: meta.unit,
      rda: meta.rda,
      intake,
      intake_from_supplements: Math.round(fromSupp * 10) / 10,
      pct,
      status,
    };
  });

  return {
    nutrients,
    signals: nutrients.filter((n) => n.status === "low" || n.status === "deficient"),
    coverage,
    rowsConsidered: considered.length,
    completeDays,
  };
}

/** Date locale (YYYY-MM-DD) dans le fuseau du joueur — jamais la date UTC. */
export function localDate(at: Date, timeZone = "Europe/Paris"): string {
  return new Intl.DateTimeFormat("en-CA", {
    timeZone,
    year: "numeric",
    month: "2-digit",
    day: "2-digit",
  }).format(at);
}

/** `date` (YYYY-MM-DD) décalée de `days` jours. */
export function addDays(date: string, days: number): string {
  const d = new Date(`${date}T12:00:00Z`);
  d.setUTCDate(d.getUTCDate() + days);
  return d.toISOString().slice(0, 10);
}
