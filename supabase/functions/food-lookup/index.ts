// Recherche d'aliments : catalogue `foods` (CIQUAL, USDA, Open Food Facts, aliments personnels).
// Synonymes → catalogue → Open Food Facts → Gemini (fautes, traduction FR→EN) → USDA ; ce qui vient de
// l'extérieur est enregistré au passage. Répond toujours 200 : { ok, data?, error? }.
import type { SupabaseClient } from "@supabase/supabase-js";
import { askGemini } from "../_shared/ai.ts";
import { adminClient, limitPerHour, readBody, requireUser, serve } from "../_shared/edge.ts";

interface FoodResult {
  id: string;
  source: "icortex" | "usda" | "custom" | "ciqual";
  source_id?: string;
  name: string;
  brand?: string;
  category?: string;
  image_url?: string;
  calories: number | null;
  proteins: number | null;
  carbs: number | null;
  fats: number | null;
  fiber: number | null;
  nutriments: Record<string, number | undefined>;
  barcode?: string;
  quality_score?: number;
  confidence_score?: number;
  default_serving?: ServingRow | null;
  /** Pays (ISO 3166-1 alpha-2) d'un produit Open Food Facts, quand il est connu. */
  country?: string;
  // Servent au classement, jamais renvoyés à l'application (`publicFields`).
  updated_at?: string;
  has_barcode?: boolean;
  user_id?: string;
}

interface ServingRow {
  label: string;
  unit: string;
  quantity: number;
  grams: number;
}

// deno-lint-ignore no-explicit-any -- ligne de `foods`, telle que la base la renvoie
type FoodRow = Record<string, any>;

const round = (v: unknown, d = 1): number | null => {
  const n = typeof v === "number" ? v : v != null ? Number(v) : NaN;
  if (!Number.isFinite(n)) return null;
  return Math.round(n * 10 ** d) / 10 ** d;
};

const normalize = (s: string) =>
  s
    .toLowerCase()
    .normalize("NFD")
    .replace(/[̀-ͯ]/g, "")
    .replace(/œ/g, "oe")
    .replace(/æ/g, "ae")
    .replace(/[^a-z0-9\s]/g, " ")
    .replace(/\s+/g, " ")
    .trim();

function toResult(row: FoodRow, barcode?: string): FoodResult {
  return {
    id: String(row.id),
    source: row.source ?? "icortex",
    source_id: row.source_id,
    name: row.name,
    brand: row.brand ?? undefined,
    category: row.category ?? undefined,
    image_url: row.image_url ?? undefined,
    calories: row.calories,
    proteins: row.protein_g,
    carbs: row.carbs_g,
    fats: row.fat_g,
    fiber: row.fiber_g ?? null,
    barcode,
    country: row.country ?? undefined,
    updated_at: row.updated_at ?? undefined,
    user_id: row.user_id ?? undefined,
    nutriments: {
      "energy-kcal_100g": row.calories ?? undefined,
      proteins_100g: row.protein_g ?? undefined,
      carbohydrates_100g: row.carbs_g ?? undefined,
      fat_100g: row.fat_g ?? undefined,
      fiber_100g: row.fiber_g ?? undefined,
    },
  };
}

function publicFields(food: FoodResult): FoodResult {
  return { ...food, has_barcode: undefined, updated_at: undefined, user_id: undefined };
}

function computeQuality(
  calories: number | null,
  p: number | null,
  c: number | null,
  f: number | null,
) {
  if (calories == null || p == null || c == null || f == null) {
    return {
      quality_score: 50,
      confidence_score: 40,
      kcal_theoretical: null,
      kcal_declared: calories,
      kcal_delta_pct: null,
      flags: ["incomplete"],
    };
  }
  const theoretical = p * 4 + c * 4 + f * 9;
  const delta =
    calories === 0 ? 100 : Math.abs((theoretical - calories) / Math.max(calories, 1)) * 100;
  const flags: string[] = [];
  let quality = 100;
  if (delta > 10) {
    quality -= 20;
    flags.push("kcal_mismatch");
  }
  if (delta > 25) {
    quality -= 30;
  }
  if (p > 100 || c > 100 || f > 100) {
    quality -= 30;
    flags.push("macro_overflow");
  }
  return {
    quality_score: Math.max(0, Math.min(100, Math.round(quality))),
    confidence_score: Math.max(0, Math.min(100, Math.round(100 - delta))),
    kcal_theoretical: round(theoretical),
    kcal_declared: calories,
    kcal_delta_pct: round(delta),
    flags,
  };
}

// ─── Catalogue ──────────────────────────────────────────────────────────────

/** Ajoute à chaque aliment son score de qualité, sa portion par défaut et s'il a un code-barres. */
async function enrich(admin: SupabaseClient, results: FoodResult[]): Promise<FoodResult[]> {
  const ids = results.map((r) => r.id).filter((id) => /^[0-9a-f-]{36}$/i.test(id));
  if (ids.length === 0) return results;
  const [scores, servings, barcodes] = await Promise.all([
    admin
      .from("food_quality_scores")
      .select("food_id, quality_score, confidence_score")
      .in("food_id", ids),
    admin
      .from("food_servings")
      .select("food_id, label, unit, quantity, grams, is_default")
      .in("food_id", ids),
    admin.from("food_barcodes").select("food_id").in("food_id", ids),
  ]);
  return results.map((r) => {
    const score = scores.data?.find((s) => s.food_id === r.id);
    const serving = servings.data?.find((s) => s.food_id === r.id && s.is_default);
    return {
      ...r,
      quality_score: score?.quality_score,
      confidence_score: score?.confidence_score,
      default_serving: serving
        ? {
            label: serving.label,
            unit: serving.unit,
            quantity: Number(serving.quantity),
            grams: Number(serving.grams),
          }
        : null,
      has_barcode: !!barcodes.data?.some((b) => b.food_id === r.id),
    };
  });
}

/** Termes du catalogue dont le mot cherché est un synonyme. */
async function synonyms(admin: SupabaseClient, norm: string): Promise<string[]> {
  const { data } = await admin
    .from("food_synonyms")
    .select("canonical_term, alias_normalized")
    .ilike("alias_normalized", `%${norm}%`)
    .limit(5);
  return (data ?? []).filter((s) => s.canonical_term).map((s) => normalize(s.canonical_term));
}

async function searchCatalog(admin: SupabaseClient, terms: string[]): Promise<FoodResult[]> {
  const wanted = [...new Set(terms.filter((t) => t.length >= 2))];
  if (wanted.length === 0) return [];
  const { data } = await admin
    .from("foods")
    .select("*")
    .or(wanted.map((t) => `normalized_name.ilike.%${t}%`).join(","))
    .limit(20);
  return (data ?? []).map((row) => toResult(row));
}

/** Enregistre un aliment venu de l'extérieur, avec son score de qualité et son code-barres. */
async function saveFood(admin: SupabaseClient, payload: FoodPayload): Promise<FoodRow> {
  const { gtinUpc, ...row } = payload;
  const { data, error } = await admin
    .from("foods")
    .upsert(row, { onConflict: "source,source_id" })
    .select()
    .single();
  if (error) throw error;
  await admin.from("food_quality_scores").upsert({
    food_id: data.id,
    ...computeQuality(data.calories, data.protein_g, data.carbs_g, data.fat_g),
  });
  if (gtinUpc) await admin.from("food_barcodes").upsert({ barcode: gtinUpc, food_id: data.id });
  return data;
}

/** Enregistre plusieurs aliments ; celui qui échoue est ignoré. */
async function saveFoods(
  admin: SupabaseClient,
  payloads: Array<FoodPayload | null>,
): Promise<FoodResult[]> {
  const rows = await Promise.all(
    payloads.map((payload) => payload && saveFood(admin, payload).catch(() => null)),
  );
  return rows.filter((row) => row != null).map((row) => toResult(row));
}

// ─── Sources extérieures ────────────────────────────────────────────────────

type FoodPayload =
  | ReturnType<typeof usdaToFood>
  | NonNullable<ReturnType<typeof offProductToPayload>>;

/** Nom de l'aliment en anglais, fautes corrigées, pour la base USDA. `null` si l'IA ne répond pas. */
async function toEnglish(query: string): Promise<string | null> {
  const answer = await askGemini({
    messages: [
      {
        role: "system",
        content:
          "Tu corriges et traduis des noms d'aliments pour une recherche dans la base USDA (anglais). Réponds UNIQUEMENT par le nom de l'aliment en anglais, en minuscules, sans ponctuation ni phrase. Exemple: 'steack haché' -> 'ground beef'.",
      },
      { role: "user", content: query },
    ],
    temperature: 0,
    maxTokens: 20,
  }).catch(() => null);
  return answer?.content?.trim().split("\n")[0].slice(0, 60) || null;
}

interface UsdaNutrient {
  nutrientNumber?: string;
  value?: number;
}
interface UsdaFood {
  fdcId: number;
  description: string;
  brandName?: string;
  brandOwner?: string;
  gtinUpc?: string;
  foodCategory?: string;
  foodNutrients?: UsdaNutrient[];
}

function pickNutrient(food: UsdaFood, numbers: string[]): number | null {
  for (const n of food.foodNutrients ?? []) {
    if (n.nutrientNumber && numbers.includes(n.nutrientNumber) && n.value != null) return n.value;
  }
  return null;
}

function usdaToFood(food: UsdaFood) {
  return {
    source: "usda" as const,
    source_id: String(food.fdcId),
    name: food.description,
    normalized_name: normalize(food.description),
    brand: food.brandName ?? food.brandOwner ?? null,
    category: food.foodCategory ?? null,
    serving_type: "100g",
    calories: round(pickNutrient(food, ["208"]), 0),
    protein_g: round(pickNutrient(food, ["203"])),
    carbs_g: round(pickNutrient(food, ["205"])),
    fat_g: round(pickNutrient(food, ["204"])),
    fiber_g: round(pickNutrient(food, ["291"])),
    sugars_g: round(pickNutrient(food, ["269"])),
    saturated_fat_g: round(pickNutrient(food, ["606"])),
    sodium_mg: round(pickNutrient(food, ["307"])),
    gtinUpc: food.gtinUpc ?? null,
  };
}

async function searchUsda(
  query: string,
  dataType: string[],
  pageSize: number,
): Promise<UsdaFood[]> {
  const key = Deno.env.get("USDA_API_KEY");
  if (!key) return [];
  const res = await fetch(`https://api.nal.usda.gov/fdc/v1/foods/search?api_key=${key}`, {
    method: "POST",
    headers: { "content-type": "application/json" },
    body: JSON.stringify({ query, pageSize, dataType }),
  });
  return res.ok ? ((await res.json()).foods ?? []) : [];
}

const OFF_HEADERS = { "user-agent": "cortex-home-ai/1.0 (lovable)" };

interface OffProduct {
  code?: string;
  product_name?: string;
  product_name_fr?: string;
  generic_name?: string;
  generic_name_fr?: string;
  brands?: string;
  categories?: string;
  image_front_small_url?: string;
  image_small_url?: string;
  image_url?: string;
  countries_tags?: string[];
  nutriments?: Record<string, number | undefined>;
}

/** Premier pays reconnu dans les tags Open Food Facts (ex. "en:france" → "FR"). */
const COUNTRY_BY_TAG: Array<[string, string]> = [
  ["france", "FR"],
  ["germany", "DE"],
  ["united-states", "US"],
  ["spain", "ES"],
  ["italy", "IT"],
  ["belgium", "BE"],
  ["switzerland", "CH"],
];

function countryFromTags(tags: string[] = []): string | null {
  const slugs = new Set(tags.map((t) => t.replace(/^[a-z]{2}:/, "")));
  return COUNTRY_BY_TAG.find(([slug]) => slugs.has(slug))?.[1] ?? null;
}

function offProductToPayload(p: OffProduct, code: string) {
  const n = p.nutriments ?? {};
  const name = p.product_name_fr || p.product_name || p.generic_name_fr || p.generic_name;
  if (!name) return null;
  const calories = round(
    n["energy-kcal_100g"] ?? (n["energy_100g"] ? n["energy_100g"] / 4.184 : null),
    0,
  );
  const protein = round(n.proteins_100g);
  const carbs = round(n.carbohydrates_100g);
  const fat = round(n.fat_100g);
  const fiber = round(n.fiber_100g);
  if (calories == null && protein == null && carbs == null && fat == null) return null;
  return {
    source: "icortex" as const,
    source_id: `off:${code}`,
    name,
    normalized_name: normalize(name),
    brand: p.brands ?? null,
    category: p.categories ?? null,
    image_url: p.image_front_small_url ?? p.image_small_url ?? p.image_url ?? null,
    serving_type: "100g",
    calories,
    protein_g: protein,
    carbs_g: carbs,
    fat_g: fat,
    fiber_g: fiber,
    sugars_g: round(n.sugars_100g),
    saturated_fat_g: round(n["saturated-fat_100g"]),
    sodium_mg: round(n.sodium_100g != null ? n.sodium_100g * 1000 : null),
    country: countryFromTags(p.countries_tags),
    gtinUpc: code,
  };
}

/** Recherche texte Open Food Facts parmi les produits d'un pays ou d'une région. */
async function searchOff(query: string, countryTag: string) {
  const params = new URLSearchParams({
    search_terms: query,
    json: "1",
    page_size: "8",
    fields:
      "code,product_name,product_name_fr,generic_name,generic_name_fr,brands,categories,image_front_small_url,image_small_url,image_url,countries_tags,nutriments",
    tagtype_0: "countries",
    tag_contains_0: "contains",
    tag_0: countryTag,
  });
  try {
    const res = await fetch(`https://world.openfoodfacts.org/cgi/search.pl?${params}`, {
      headers: OFF_HEADERS,
    });
    const products: OffProduct[] = res.ok ? ((await res.json()).products ?? []) : [];
    return products.map((p) => (p.code ? offProductToPayload(p, p.code) : null));
  } catch {
    return [];
  }
}

/** Produit Open Food Facts portant ce code-barres. */
async function offByBarcode(code: string) {
  const res = await fetch(
    `https://world.openfoodfacts.org/api/v2/product/${encodeURIComponent(code)}.json`,
    { headers: OFF_HEADERS },
  );
  const data = res.ok ? await res.json() : null;
  return data?.status === 1 && data.product ? offProductToPayload(data.product, code) : null;
}

/** Produit USDA portant ce code-barres (surtout des produits américains). */
async function usdaByBarcode(code: string) {
  const foods = await searchUsda(code, ["Branded"], 5);
  const bare = (barcode?: string) => barcode?.replace(/^0+/, "");
  const food = foods.find((f) => bare(f.gtinUpc) === bare(code)) ?? foods[0];
  return food ? { ...usdaToFood(food), gtinUpc: food.gtinUpc ?? code } : null;
}

// ─── Classement ─────────────────────────────────────────────────────────────

/**
 * Récupère les noms déjà journalisés par l'utilisateur (bucket "used") —
 * fenêtre bornée récente, même principe que useUsedFoods côté client :
 * agrégation sur un historique borné plutôt qu'un chargement illimité.
 */
async function usedFoodNames(admin: SupabaseClient, userId: string): Promise<Set<string>> {
  const { data } = await admin
    .from("nutrition")
    .select("name")
    .eq("user_id", userId)
    .not("name", "is", null)
    .order("created_at", { ascending: false })
    .limit(300);
  return new Set((data ?? []).map((row) => normalize(String(row.name))));
}

/** Rang de la source, de la plus à la moins pertinente pour un utilisateur en France. */
function sourceRank(r: FoodResult, usedNames: Set<string>): number {
  if (r.source === "custom") return 1;
  if (usedNames.has(normalize(r.name))) return 2;
  if (r.source === "ciqual" || (r.source === "icortex" && r.country === "FR")) return 0;
  if (r.source === "icortex") return 3;
  return r.source === "usda" ? 4 : 5;
}

/**
 * Un seul représentant par produit (même nom et même marque) : le catalogue USDA contient plusieurs
 * fiches pour un même produit (reformulations, formats), qui ressortaient côte à côte avec des macros
 * différentes. Priorité : source, code-barres, macros complètes, qualité, fraîcheur. Les fiches
 * écartées restent dans `foods`.
 */
function onePerProduct(results: FoodResult[], usedNames: Set<string>): FoodResult[] {
  const macros = (r: FoodResult) =>
    [r.calories, r.proteins, r.carbs, r.fats].filter((v) => v != null).length;
  const compare = (a: FoodResult, b: FoodResult) =>
    sourceRank(a, usedNames) - sourceRank(b, usedNames) ||
    Number(b.has_barcode ?? false) - Number(a.has_barcode ?? false) ||
    macros(b) - macros(a) ||
    (b.quality_score ?? 0) - (a.quality_score ?? 0) ||
    (b.updated_at ?? "").localeCompare(a.updated_at ?? "");

  const best = new Map<string, FoodResult>();
  for (const r of results) {
    const key = `${normalize(r.name)}|${(r.brand ?? "").trim().toLowerCase()}`;
    const current = best.get(key);
    if (!current || compare(r, current) < 0) best.set(key, r);
  }
  return [...best.values()];
}

// ─── Points d'entrée ────────────────────────────────────────────────────────

async function lookupBarcode(admin: SupabaseClient, code: string) {
  const { data: known } = await admin
    .from("food_barcodes")
    .select("barcode, foods(*)")
    .eq("barcode", code)
    .maybeSingle<{ foods: FoodRow | null }>();

  let food = known?.foods ?? null;
  if (!food) {
    // Open Food Facts couvre la majorité des codes-barres européens.
    const product = await offByBarcode(code).catch(() => null);
    food = product && (await saveFood(admin, product).catch(() => null));
  }
  if (!food) {
    const product = await usdaByBarcode(code);
    food = product && (await saveFood(admin, product));
  }
  if (!food) return { ok: false, error: "not_found", code };
  const [result] = await enrich(admin, [toResult(food, code)]);
  return { ok: true, data: publicFields(result) };
}

async function search(admin: SupabaseClient, userId: string, query: string) {
  if (query.length < 2) return { ok: true, data: [] };
  const norm = normalize(query);
  const [terms, usedNames] = await Promise.all([
    synonyms(admin, norm),
    usedFoodNames(admin, userId),
  ]);

  const found = new Map<string, FoodResult>();
  const add = (foods: FoodResult[]) => {
    for (const food of foods) if (!found.has(food.id)) found.set(food.id, food);
  };

  add(await searchCatalog(admin, [norm, ...terms]));
  // Les produits français sont la source la plus pertinente : toujours interrogée.
  add(await saveFoods(admin, await searchOff(query, "france")));

  // Replis, seulement si ce qui précède ne suffit pas.
  const english = found.size < 3 ? await toEnglish(query) : null;
  if (english) add(await searchCatalog(admin, [normalize(english)]));
  if (found.size < 5) {
    add(await saveFoods(admin, await searchOff(english ?? query, "european-union")));
  }
  if (found.size < 5) {
    const foods = await searchUsda(english ?? query, ["Foundation", "SR Legacy", "Branded"], 10);
    add(await saveFoods(admin, foods.map(usdaToFood)));
  }

  // Plus large que la limite finale : les doublons d'un même produit vont être regroupés.
  const enriched = await enrich(admin, [...found.values()].slice(0, 30));
  // Sécurité : ce client contourne la RLS — jamais l'aliment personnel d'un AUTRE utilisateur.
  const visible = enriched.filter(
    (r) => !(r.source === "custom" && r.user_id && r.user_id !== userId),
  );
  return { ok: true, data: onePerProduct(visible, usedNames).slice(0, 15).map(publicFields) };
}

serve(
  "food-lookup",
  {
    crash: "Erreur interne. Réessaie plus tard.",
    alwaysOk: true,
    errorFields: { ok: false },
  },
  async (req) => {
    const { supa, userId } = await requireUser(req);
    // 150/h : large pour un usage normal, la frappe étant temporisée dans l'application.
    const countUse = await limitPerHour(supa, userId, "food_lookup", 150);
    void countUse();

    const body = await readBody(req);
    const admin = adminClient();
    if (body.type === "search") return search(admin, userId, String(body.query ?? "").trim());
    const code = String(body.code ?? "").trim();
    if (body.type === "barcode" && code) return lookupBarcode(admin, code);
    return { ok: false, error: "unknown type" };
  },
);
