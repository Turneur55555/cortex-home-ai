// nutrition-analysis edge — analyse micronutriments / signaux de carence.
// Lit les micros depuis les COLONNES de foods (source unique), enrichissement à la volée USDA puis IA.
// IMPORTANT : tendances indicatives, PAS un diagnostic. Toujours HTTP 200. IA = GEMINI_API_KEY (API Google directe).
//
// Révision du 01/12/2026 (calcul pur dans analysis.ts) :
//   - seules les journées COMPLÈTES comptent (bouclée ou dîner saisi, INVARIANTS §6.1) ;
//     avant, l'apport était divisé par tous les jours de la période → « carences » fictives ;
//   - le catalogue `foods` (5 824 lignes) est lu EN ENTIER, page par page, complétude
//     prouvée par `count: exact` ; avant, une seule requête tronquée en silence à
//     `max-rows` (1 000) → 4 aliments sur 5 du catalogue invisibles, partis en estimation IA ;
//   - le journal de 90 jours (> 1 000 lignes) est lu de la même façon ;
//   - les estimations IA par aliment sont mises en cache 30 jours (`ai_cache`) : deux
//     analyses successives ne donnent plus deux résultats différents ;
//   - délais d'attente sur tous les appels externes, limite de 20 analyses par heure ;
//   - période calculée en date de Paris, jours futurs exclus.

import type { SupabaseClient } from "@supabase/supabase-js";
import { askGemini } from "../_shared/ai.ts";
import { completeDates as computeCompleteDates } from "../_shared/day-completion.ts";
import { adminClient, limitPerHour, requireUser, serve } from "../_shared/edge.ts";
import { extractJsonObject } from "../_shared/meal-items.ts";
import {
  MICRO_COL,
  RDA,
  addDays,
  localDate,
  matchFood,
  microsFromFood,
  normalize,
  parseDose,
  summarizeIntake,
  supplementNutrient,
  type MicroProfile,
} from "./analysis.ts";

const MICRO_MAP: Record<string, string> = {
  "303": "iron",
  "301": "calcium",
  "304": "magnesium",
  "309": "zinc",
  "306": "potassium",
  "307": "sodium",
  "401": "vitamin_c",
  "328": "vitamin_d",
  "418": "vitamin_b12",
  "417": "folate",
  "320": "vitamin_a",
  "415": "vitamin_b6",
  "323": "vitamin_e",
};

const PAGE_SIZE = 1000;
const RATE_LIMIT_PER_HOUR = 20;
const AI_MICROS_CACHE_TTL_HOURS = 24 * 30;
const AI_MICROS_CACHE_PREFIX = "nutrition-micros:v1:";

/**
 * Lecture complète d'une requête PostgREST, page par page : complétude PROUVÉE
 * par `count: exact` (jamais déduite d'une page plus courte), ordre total exigé
 * de l'appelant (dernier `order` sur `id`). Même règle que `src/lib/supabase/pagedRead.ts`.
 */
async function fetchAllPages<T>(
  page: (
    from: number,
    to: number,
  ) => PromiseLike<{ data: T[] | null; error: unknown; count: number | null }>,
): Promise<T[]> {
  const out: T[] = [];
  for (let from = 0; ; from += PAGE_SIZE) {
    const { data, error, count } = await page(from, from + PAGE_SIZE - 1);
    if (error) throw error;
    out.push(...(data ?? []));
    if (count == null) throw new Error("count exact manquant : complétude non prouvée");
    if (out.length >= count) return out;
    if (!data || data.length === 0) throw new Error(`lecture incomplète (${out.length}/${count})`);
  }
}

async function fetchUsdaMicros(apiKey: string, fdcId: string): Promise<Record<string, number>> {
  try {
    const res = await fetch(`https://api.nal.usda.gov/fdc/v1/food/${fdcId}?api_key=${apiKey}`, {
      signal: AbortSignal.timeout(10_000),
    });
    if (!res.ok) return {};
    const food = await res.json();
    const out: Record<string, number> = {};
    for (const n of food.foodNutrients ?? []) {
      const num = String(n.nutrient?.number ?? n.nutrientNumber ?? "");
      const key = MICRO_MAP[num];
      const value = n.amount ?? n.value;
      if (key && value != null && Number.isFinite(value))
        out[key] = Math.round(value * 1000) / 1000;
    }
    return out;
  } catch {
    return {};
  }
}

type AiProfile = { kcal100: number; micros: Record<string, number> };

/** Composition moyenne pour 100 g estimée par l'IA, par nom d'aliment ; vide si elle ne répond pas. */
async function estimateMicrosAI(names: string[]): Promise<Record<string, AiProfile>> {
  const keys = Object.keys(RDA).join(", ");
  const prompt = `Estime la composition nutritionnelle MOYENNE pour 100 g de chaque aliment.\nAliments: ${JSON.stringify(names)}.\nRéponds STRICTEMENT en JSON (aucun texte autour), objet dont chaque clé est le nom EXACT de l'aliment et la valeur:\n{ "kcal100": number, "iron": number, "calcium": number, "magnesium": number, "zinc": number, "potassium": number, "vitamin_c": number, "vitamin_d": number, "vitamin_b12": number, "folate": number, "vitamin_a": number, "vitamin_b6": number, "vitamin_e": number }\nUnités /100 g: kcal100 en kcal; ${keys}: minéraux et vitamines C/E/B6 en mg; vitamines D/B12/A et folates en µg. Si inconnu, mets 0.`;
  try {
    const { content } = await askGemini({ messages: [{ role: "user", content: prompt }] });
    const foods = (extractJsonObject(content ?? "") ?? {}) as Record<
      string,
      Record<string, unknown>
    >;
    return Object.fromEntries(
      Object.entries(foods).map(([name, food]) => [
        name,
        {
          kcal100: Number(food?.kcal100) || 0,
          micros: Object.fromEntries(
            Object.keys(RDA)
              .filter((k) => food?.[k] != null && Number.isFinite(Number(food[k])))
              .map((k) => [k, Number(food[k])]),
          ),
        },
      ]),
    );
  } catch {
    return {};
  }
}

/** Estimations IA déjà en cache, par nom normalisé. */
async function readAiMicrosCache(
  admin: SupabaseClient,
  names: string[],
): Promise<Map<string, AiProfile>> {
  const out = new Map<string, AiProfile>();
  const keys = [...new Set(names.map((n) => AI_MICROS_CACHE_PREFIX + normalize(n)))];
  for (let i = 0; i < keys.length; i += 50) {
    const { data, error } = await admin
      .from("ai_cache")
      .select("cache_key, result")
      .in("cache_key", keys.slice(i, i + 50))
      .gt("expires_at", new Date().toISOString())
      .limit(50);
    if (error) {
      console.error("[nutrition-analysis] cache IA illisible:", error.message);
      continue;
    }
    for (const row of data ?? []) {
      const r = row.result as AiProfile | null;
      if (r && Number(r.kcal100) > 0 && r.micros)
        out.set(String(row.cache_key).slice(AI_MICROS_CACHE_PREFIX.length), r);
    }
  }
  return out;
}

async function writeAiMicrosCache(
  admin: SupabaseClient,
  userId: string,
  entries: Array<[string, AiProfile]>,
): Promise<void> {
  if (!entries.length) return;
  const expires = new Date(Date.now() + AI_MICROS_CACHE_TTL_HOURS * 3600_000).toISOString();
  const { error } = await admin.from("ai_cache").upsert(
    entries.map(([name, profile]) => ({
      cache_key: AI_MICROS_CACHE_PREFIX + normalize(name),
      function_name: "nutrition-analysis",
      result: profile,
      user_id: userId,
      expires_at: expires,
    })),
    { onConflict: "cache_key" },
  );
  if (error) console.error("[nutrition-analysis] cache IA non écrit:", error.message);
}

const FOOD_COLUMNS =
  "id, normalized_name, source, source_id, calories, iron_mg, calcium_mg, magnesium_mg, zinc_mg, potassium_mg, vitamin_c_mg, vitamin_d_ug, vitamin_b12_ug, vitamin_b9_ug, vitamin_a_ug, vitamin_b6_mg, vitamin_e_mg";

serve(
  "nutrition-analysis",
  {
    crash: "Erreur interne. Réessaie plus tard.",
    alwaysOk: true,
    errorFields: { ok: false },
  },
  async (req) => {
    const { userId } = await requireUser(req);
    // Catalogue, cache et compteur : lus et écrits avec les droits du serveur.
    const admin = adminClient();
    const countUse = await limitPerHour(admin, userId, "nutrition_analysis", RATE_LIMIT_PER_HOUR);
    const usdaKey = Deno.env.get("USDA_API_KEY") ?? "";

    const body = await req.json().catch(() => null);
    const days = Math.min(90, Math.max(3, Number(body?.days) || 7));

    const today = localDate(new Date());
    const sinceStr = addDays(today, -(days - 1));

    // Journal de la période (90 jours ≈ 1 400 lignes : au-delà d'une page).
    const mealList = await fetchAllPages<{
      id: string;
      name: string | null;
      calories: number | null;
      date: string;
      meal: string | null;
      food_id: string | null;
    }>((from, to) =>
      admin
        .from("nutrition")
        .select("id, name, calories, date, meal, food_id", { count: "exact" })
        .eq("user_id", userId)
        .gte("date", sinceStr)
        .lte("date", today)
        .order("date")
        .order("id")
        .range(from, to),
    );

    const { data: closures, error: closuresErr } = await admin
      .from("nutrition_day_closures")
      .select("date")
      .eq("user_id", userId)
      .gte("date", sinceStr)
      .lte("date", today)
      .limit(1000);
    if (closuresErr) throw closuresErr;
    const closedDates = new Set((closures ?? []).map((c: { date: string }) => c.date));
    const complete = computeCompleteDates(mealList, closedDates);
    const daysWithEntries = new Set(mealList.map((m) => m.date)).size;

    // Seuls les aliments des journées complètes comptent : inutile d'estimer les autres.
    const relevant = mealList.filter((m) => complete.has(m.date));
    const distinctNames = [...new Set(relevant.map((m) => String(m.name ?? "")).filter(Boolean))];

    const foodList = distinctNames.length
      ? await fetchAllPages<Record<string, unknown>>((from, to) =>
          admin
            .from("foods")
            .select(FOOD_COLUMNS, { count: "exact" })
            .gt("calories", 0)
            .order("id")
            .range(from, to),
        )
      : [];

    const profiles = new Map<string, MicroProfile>();
    const enrichCache: Record<string, Record<string, number>> = {};
    const needAi: string[] = [];

    // Aliment relié au catalogue à la saisie (nutrition.food_id, depuis le
    // 01/12/2026) : ses micros viennent directement de CETTE ligne de `foods`,
    // sans rapprochement par le nom.
    const foodsById = new Map(foodList.map((f) => [String(f.id), f]));
    for (const row of relevant) {
      const food = row.food_id ? foodsById.get(row.food_id) : undefined;
      const key = `id:${row.food_id}`;
      if (!food || profiles.has(key)) continue;
      const kcal100 = Number(food.calories);
      const micros = microsFromFood(food);
      if (Number.isFinite(kcal100) && kcal100 > 0 && Object.keys(micros).length > 0) {
        profiles.set(key, { kcal100, micros, source: food.source === "usda" ? "usda" : "catalog" });
      }
    }

    for (const name of distinctNames) {
      const food = matchFood(name, foodList);
      const kcal100 = food ? Number(food.calories) : NaN;
      if (food && Number.isFinite(kcal100) && kcal100 > 0) {
        let micros = microsFromFood(food);
        if (
          Object.keys(micros).length === 0 &&
          food.source === "usda" &&
          food.source_id &&
          usdaKey
        ) {
          const sid = String(food.source_id);
          if (!enrichCache[sid]) {
            enrichCache[sid] = await fetchUsdaMicros(usdaKey, sid);
            if (Object.keys(enrichCache[sid]).length > 0) {
              // Cache vers les COLONNES (source unique), plus le jsonb micros.
              const colUpdate: Record<string, number> = {};
              for (const [k, v] of Object.entries(enrichCache[sid])) {
                const col = MICRO_COL[k];
                if (col && v != null && Number.isFinite(Number(v))) colUpdate[col] = Number(v);
              }
              if (Object.keys(colUpdate).length > 0)
                await admin.from("foods").update(colUpdate).eq("id", food.id);
            }
          }
          micros = enrichCache[sid];
        }
        if (micros && Object.keys(micros).length > 0) {
          profiles.set(name, {
            kcal100,
            micros,
            source: food.source === "usda" ? "usda" : "catalog",
          });
          continue;
        }
      }
      needAi.push(name);
    }

    let aiEstimatedCount = 0;
    if (needAi.length) {
      const cached = await readAiMicrosCache(admin, needAi);
      const missing = needAi.filter((n) => !cached.has(normalize(n)));
      const fresh: Array<[string, AiProfile]> = [];
      if (missing.length) {
        const aiProfiles = await estimateMicrosAI(missing);
        for (const name of missing) {
          const p = aiProfiles[name] ?? aiProfiles[name.trim()];
          if (p && p.kcal100 > 0 && Object.keys(p.micros).length > 0) fresh.push([name, p]);
        }
        await writeAiMicrosCache(admin, userId, fresh);
      }
      const freshByName = new Map(fresh);
      for (const name of needAi) {
        const p = cached.get(normalize(name)) ?? freshByName.get(name);
        if (p) {
          profiles.set(name, { kcal100: p.kcal100, micros: p.micros, source: "ai" });
          aiEstimatedCount++;
        }
      }
    }

    // Compléments : table `supplements` (actifs). L'ancienne lecture visait une
    // table `reminders` qui n'existe plus en production : aucun complément n'était
    // jamais pris en compte. Une dose en gélules n'est pas chiffrable en mg/µg :
    // le nutriment est alors signalé « apport inconnu », jamais « carencé ».
    const { data: supplements, error: supErr } = await admin
      .from("supplements")
      .select("name, dosage, unit")
      .eq("user_id", userId)
      .eq("is_active", true)
      .limit(100);
    if (supErr) console.error("[nutrition-analysis] compléments illisibles:", supErr.message);
    const supplementsConsidered: Array<{
      name: string;
      nutrient: string;
      daily: number;
      unit: string;
    }> = [];
    const supplementsUnquantified: Array<{ name: string; nutrient: string }> = [];
    const unquantifiedKeys = new Set<string>();
    const supDaily: Record<string, number> = {};
    for (const sup of supplements ?? []) {
      const key = supplementNutrient(String(sup.name ?? ""));
      if (!key || !RDA[key]) continue;
      const dose = parseDose(`${sup.dosage ?? ""} ${sup.unit ?? ""}`, RDA[key].unit);
      if (dose == null) {
        unquantifiedKeys.add(key);
        supplementsUnquantified.push({ name: String(sup.name), nutrient: RDA[key].label });
        continue;
      }
      supDaily[key] = (supDaily[key] ?? 0) + dose;
      supplementsConsidered.push({
        name: String(sup.name),
        nutrient: RDA[key].label,
        daily: dose,
        unit: RDA[key].unit,
      });
    }

    const summary = summarizeIntake({
      rows: mealList.map((m) =>
        m.food_id && profiles.has(`id:${m.food_id}`) ? { ...m, name: `id:${m.food_id}` } : m,
      ),
      completeDates: complete,
      profiles,
      supplementsDaily: supDaily,
      supplementsUnquantified: unquantifiedKeys,
    });
    const coveragePct = Math.round(summary.coverage * 100);

    let aiSummary: string | null = null;
    if (summary.completeDays > 0) {
      const prompt = `Tu es un assistant nutrition prudent et honnête (FR). Données : ${summary.completeDays} journée(s) COMPLÈTE(S) sur ${days} jours (les journées sans dîner saisi ni clôture sont exclues, ce ne sont pas des journées « à zéro »), couverture ${coveragePct}%, dont ${aiEstimatedCount} aliment(s) estimé(s) par IA.\nApports moyens par journée complète vs recommandés :\n${summary.nutrients.map((n) => `- ${n.label}: ${n.intake} ${n.unit} (${n.pct}%, ${n.status})`).join("\n")}\nCompléments dosés: ${supplementsConsidered.map((s) => `${s.name} ${s.daily}${s.unit}`).join(", ") || "aucun"}. Compléments à dose inconnue (ne conclus JAMAIS à un manque pour ces nutriments): ${supplementsUnquantified.map((s) => `${s.name} (${s.nutrient})`).join(", ") || "aucun"}.\nConsignes: parle de TENDANCES/SIGNAUX (jamais de diagnostic); si peu de journées complètes ou couverture faible, dis-le; 3-5 phrases; propose 1-2 aliments pour les signaux bas; rappelle qu'une carence se confirme par prise de sang.`;
      // Sans l'IA, l'analyse chiffrée reste entière.
      const answer = await askGemini({
        messages: [{ role: "user", content: prompt }],
        timeoutMs: 30_000,
      }).catch(() => null);
      aiSummary = answer?.content ?? null;
    }

    await countUse();
    return {
      ok: true,
      period_days: days,
      meals_analyzed: summary.rowsConsidered,
      complete_days: summary.completeDays,
      days_with_entries: daysWithEntries,
      coverage: coveragePct,
      ai_estimated_foods: aiEstimatedCount,
      nutrients: summary.nutrients,
      signals: summary.signals,
      supplements_considered: supplementsConsidered,
      supplements_unquantified: supplementsUnquantified,
      ai_summary: aiSummary,
      disclaimer:
        "Analyse indicative basée sur tes journées complètes (dîner saisi ou journée bouclée) et tes compléments — certains aliments sont estimés par IA. Ce n'est pas un diagnostic : une carence se confirme par une prise de sang.",
    };
  },
);
