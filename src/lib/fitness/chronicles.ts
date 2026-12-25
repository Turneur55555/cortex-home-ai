// ============================================================
// LOT C2 — Le Livre des Chroniques : dérivations PURES (zéro React).
//
// Tout ce module LIT l'historique déjà chargé (useWorkouts) et en dérive
// les vues du Livre : Hall of Fame, Légendes, Techniques oubliées,
// Potentiel caché, Spécialisations, Galerie des Records. AUCUNE donnée
// n'est inventée : chaque valeur provient d'une agrégation des séries
// réellement enregistrées ; quand une donnée n'existe pas, la fonction
// retourne null / une liste vide et l'UI masque la carte.
//
// Aucun moteur, hook, mutation ou calcul existant n'est modifié — ce
// fichier ne fait qu'importer les helpers purs déjà en place
// (workoutGrouping, calories, muscleMapping).
// ============================================================

import { buildGroups, sessionMuscleActivation } from "./workoutGrouping";
import type { ExerciseLike } from "./workoutGrouping";
import { estimateSessionCalories } from "./eat";
import { plausibleDurationMinutes } from "./sessionDuration";
import { type MuscleId } from "./muscleMapping";

/** Forme minimale d'une séance consommée par ce module (sur-ensemble
 *  structurel de WorkoutRow — seuls ces champs sont lus). */
export type WorkoutLike = {
  id: string;
  date: string;
  name: string;
  created_at?: string | null;
  duration_minutes?: number | null;
  discipline?: string | null;
  exercises?: ExerciseLike[] | null;
  /** Estimation déjà produite par le moteur d'une discipline (Guided…) —
   *  transmise à `estimateSessionCalories`, jamais lue directement ici. */
  metadata?: unknown;
};

function isMuscu(w: WorkoutLike): boolean {
  return (w.discipline ?? "muscu") === "muscu";
}

/** Tri chronologique ascendant stable (date puis created_at). */
function sortAsc(workouts: WorkoutLike[]): WorkoutLike[] {
  return [...workouts].sort((a, b) => {
    if (a.date !== b.date) return a.date.localeCompare(b.date);
    return (a.created_at ?? "").localeCompare(b.created_at ?? "");
  });
}

// ─── Records tombés par séance ────────────────────────────────────────────────
// (Déplacé de ChroniquePage.tsx pour être partagé — comportement identique.)
// Un exercice jamais vu = « nouvel exercice » ; une charge max STRICTEMENT
// supérieure au meilleur passé = PR.

export type SessionRecord = {
  key: string;
  name: string;
  weight: number;
  isNew: boolean;
  /** Meilleure charge précédente battue par ce record — `null` pour un
   *  tout premier exercice (`isNew`), auquel cas il n'y a rien à comparer.
   *  Additif (jamais lu par les consommateurs existants du Hall of Fame /
   *  des badges) — sert uniquement le bloc "Records" du journal de
   *  progression pour afficher le delta (ex. "+5 kg"). */
  previousWeight: number | null;
};

export function computeRecordsBySession(
  muscuWorkouts: WorkoutLike[],
): Map<string, SessionRecord[]> {
  const sorted = sortAsc(muscuWorkouts);
  const runningMax = new Map<string, number>();
  const bySession = new Map<string, SessionRecord[]>();
  for (const w of sorted) {
    const groups = buildGroups(w.exercises ?? []);
    const records: SessionRecord[] = [];
    for (const g of groups) {
      if (g.maxWeight == null) continue;
      const prev = runningMax.get(g.key);
      if (prev == null) {
        records.push({
          key: g.key,
          name: g.name,
          weight: g.maxWeight,
          isNew: true,
          previousWeight: null,
        });
        runningMax.set(g.key, g.maxWeight);
      } else if (g.maxWeight > prev) {
        records.push({
          key: g.key,
          name: g.name,
          weight: g.maxWeight,
          isNew: false,
          previousWeight: prev,
        });
        runningMax.set(g.key, g.maxWeight);
      }
    }
    bySession.set(w.id, records);
  }
  return bySession;
}

// ─── 3. Totaux carrière ───────────────────────────────────────────────────────

/** Compteurs animés du récap carrière : séances, tonnage, séries, records battus. */
export function computeCareer(workouts: WorkoutLike[]): {
  sessions: number;
  tonnage: number;
  series: number;
  prCount: number;
} {
  const muscu = workouts.filter(isMuscu);
  const groups = muscu.flatMap((w) => buildGroups(w.exercises ?? []));
  return {
    sessions: workouts.length,
    tonnage: Math.round(groups.reduce((sum, g) => sum + g.volume, 0)),
    series: groups.reduce((sum, g) => sum + g.totalSeries, 0),
    prCount: [...computeRecordsBySession(muscu).values()].flat().filter((r) => !r.isNew).length,
  };
}

// ─── 4. Les Légendes ──────────────────────────────────────────────────────────

type LegendCard = {
  key: string;
  name: string;
  pr: number;
  /** % de progression entre la charge max de la 1re séance et le PR (null si baseline nulle). */
  progressionPct: number | null;
  sessions: number;
};

export function computeLegends(workouts: WorkoutLike[], limit = 6): LegendCard[] {
  const muscu = sortAsc(workouts.filter(isMuscu));
  const byKey = new Map<
    string,
    {
      name: string;
      imagePath: string | null;
      firstMax: number | null;
      pr: number;
      sessions: number;
      lastUsed: string;
    }
  >();

  for (const w of muscu) {
    for (const g of buildGroups(w.exercises ?? [])) {
      if (g.maxWeight == null) continue;
      const entry = byKey.get(g.key);
      if (!entry) {
        byKey.set(g.key, {
          name: g.name,
          imagePath: g.imagePath,
          firstMax: g.maxWeight,
          pr: g.maxWeight,
          sessions: 1,
          lastUsed: w.date,
        });
      } else {
        entry.sessions += 1;
        entry.lastUsed = w.date;
        if (g.maxWeight > entry.pr) entry.pr = g.maxWeight;
        if (entry.imagePath == null && g.imagePath != null) entry.imagePath = g.imagePath;
      }
    }
  }

  const cards: LegendCard[] = [];
  for (const [key, e] of byKey) {
    if (e.sessions < 2) continue; // une légende se construit sur la durée
    const progressionPct =
      e.firstMax != null && e.firstMax > 0
        ? Math.round(((e.pr - e.firstMax) / e.firstMax) * 100)
        : null;
    cards.push({
      key,
      name: e.name,
      pr: e.pr,
      progressionPct,
      sessions: e.sessions,
    });
  }

  // Classement : les exercices les plus construits d'abord (séances puis
  // progression puis PR).
  return cards
    .sort(
      (a, b) =>
        b.sessions - a.sessions || (b.progressionPct ?? 0) - (a.progressionPct ?? 0) || b.pr - a.pr,
    )
    .slice(0, limit);
}

// ─── 5. Techniques oubliées ───────────────────────────────────────────────────

type ForgottenExercise = {
  key: string;
  name: string;
  daysSince: number;
  /** Muscles qui perdent leur stimulation (libellés lisibles). */
  impact: string[];
};

const FORGOTTEN_THRESHOLD_DAYS = 21;

export function computeForgotten(
  workouts: WorkoutLike[],
  now: Date = new Date(),
  limit = 5,
): ForgottenExercise[] {
  const muscu = sortAsc(workouts.filter(isMuscu));
  const byKey = new Map<string, { name: string; lastUsed: string; sessions: number }>();
  for (const w of muscu) {
    for (const g of buildGroups(w.exercises ?? [])) {
      const entry = byKey.get(g.key);
      if (!entry) byKey.set(g.key, { name: g.name, lastUsed: w.date, sessions: 1 });
      else {
        entry.sessions += 1;
        entry.lastUsed = w.date;
      }
    }
  }

  const result: ForgottenExercise[] = [];
  for (const [key, e] of byKey) {
    if (e.sessions < 2) continue; // jamais vraiment adopté ≠ oublié
    const daysSince = Math.floor(
      (now.getTime() - new Date(e.lastUsed + "T12:00:00").getTime()) / 86_400_000,
    );
    if (daysSince < FORGOTTEN_THRESHOLD_DAYS) continue;
    // Impact : mêmes mappings muscle que le Scan des Titans.
    const impact = sessionMuscleActivation([
      { id: "probe", name: e.name, weight: 1, sets: null, reps: 1 },
    ]).map((a) => a.label);
    result.push({
      key,
      name: e.name,
      daysSince,
      impact,
    });
  }
  return result.sort((a, b) => b.daysSince - a.daysSince).slice(0, limit);
}

// ─── 6. Le potentiel caché (plateaux) ─────────────────────────────────────────

type PlateauExercise = {
  key: string;
  name: string;
  /** Semaines écoulées depuis la dernière amélioration de la charge max. */
  weeksSinceImprovement: number;
  /** Nombre de séances jouées sans progresser depuis. */
  stalledSessions: number;
  pr: number;
};

const PLATEAU_MIN_STALLED_SESSIONS = 3;
const PLATEAU_ACTIVE_WINDOW_DAYS = 45;

export function computePlateaus(
  workouts: WorkoutLike[],
  now: Date = new Date(),
  limit = 5,
): PlateauExercise[] {
  const muscu = sortAsc(workouts.filter(isMuscu));
  const byKey = new Map<
    string,
    { name: string; pr: number; lastImproved: string; lastUsed: string; stalled: number }
  >();

  for (const w of muscu) {
    for (const g of buildGroups(w.exercises ?? [])) {
      if (g.maxWeight == null) continue;
      const entry = byKey.get(g.key);
      if (!entry) {
        byKey.set(g.key, {
          name: g.name,
          pr: g.maxWeight,
          lastImproved: w.date,
          lastUsed: w.date,
          stalled: 0,
        });
      } else {
        entry.lastUsed = w.date;
        if (g.maxWeight > entry.pr) {
          entry.pr = g.maxWeight;
          entry.lastImproved = w.date;
          entry.stalled = 0;
        } else {
          entry.stalled += 1;
        }
      }
    }
  }

  const result: PlateauExercise[] = [];
  for (const [key, e] of byKey) {
    if (e.stalled < PLATEAU_MIN_STALLED_SESSIONS) continue;
    const daysSinceUsed = Math.floor(
      (now.getTime() - new Date(e.lastUsed + "T12:00:00").getTime()) / 86_400_000,
    );
    // Un exercice abandonné relève des "Techniques oubliées", pas du plateau.
    if (daysSinceUsed > PLATEAU_ACTIVE_WINDOW_DAYS) continue;
    const weeksSinceImprovement = Math.max(
      1,
      Math.floor(
        (now.getTime() - new Date(e.lastImproved + "T12:00:00").getTime()) / (7 * 86_400_000),
      ),
    );
    result.push({
      key,
      name: e.name,
      weeksSinceImprovement,
      stalledSessions: e.stalled,
      pr: e.pr,
    });
  }
  return result.sort((a, b) => b.weeksSinceImprovement - a.weeksSinceImprovement).slice(0, limit);
}

// ─── 7. Spécialisations ───────────────────────────────────────────────────────

export type Specialization = {
  id: string;
  title: string;
  volume: number;
  sets: number;
};

// Catégories dérivées des 14 MuscleId du domaine — libellés "univers
// CORTEX", calcul purement volumétrique. Exporté : Les Légendes (module
// Chroniques) réutilise la même taxonomie pour filtrer les exercices
// contributeurs d'une famille (voir ChroniquesPage / FamilyDetailSheet).
export const SPECIALIZATION_GROUPS: Array<{ id: string; title: string; muscles: MuscleId[] }> = [
  { id: "dos", title: "Maître du Dos", muscles: ["dos", "trapeze", "lombaires"] },
  { id: "pecs", title: "Seigneur des Pectoraux", muscles: ["pectoraux"] },
  {
    id: "jambes",
    title: "Titan des Jambes",
    muscles: ["quadriceps", "ischio", "fessiers", "mollets"],
  },
  { id: "bras", title: "Forgeron des Bras", muscles: ["biceps", "triceps", "avant-bras"] },
  { id: "epaules", title: "Sentinelle des Épaules", muscles: ["epaules"] },
  { id: "tronc", title: "Bastion du Tronc", muscles: ["abdos", "obliques"] },
];

// ─── Les Légendes — rang par groupe musculaire (module Chroniques) ───────────
//
// Variante de computeSpecializations() qui ne filtre JAMAIS une famille : les
// 6 familles anatomiques sont une constante du domaine (pas une donnée
// inventée), donc toujours affichées — seule leur progression (volume/sets,
// à 0 si jamais entraînée) reflète les vraies séances. C'est la carte
// mère du module « Les Légendes » (un rang par groupe musculaire, toujours
// dérivé du même moteur de projection que le Profil — specRankFromVolume).

export function computeLegendFamilies(workouts: WorkoutLike[]): Specialization[] {
  const totals = new Map<MuscleId, { volume: number; sets: number }>();
  for (const w of workouts.filter(isMuscu)) {
    for (const a of sessionMuscleActivation(w.exercises ?? [])) {
      const entry = totals.get(a.id) ?? { volume: 0, sets: 0 };
      entry.volume += a.volume;
      entry.sets += a.sets;
      totals.set(a.id, entry);
    }
  }

  const cards = SPECIALIZATION_GROUPS.map((grp) => {
    let volume = 0;
    let sets = 0;
    for (const m of grp.muscles) {
      const t = totals.get(m);
      if (t) {
        volume += t.volume;
        sets += t.sets;
      }
    }
    return { id: grp.id, title: grp.title, volume: Math.round(volume), sets };
  });
  return cards.sort((a, b) => b.volume - a.volume);
}

// ─── 8. Galerie des Records (badges) ─────────────────────────────────────────

// ─── LOT C3 — Projection sur l'échelle de rangs RPG existante ─────────────────
//
// Purement PRÉSENTATIONNELLE : projette un volume cumulé sur la MÊME échelle
// à 30 paliers (6 rangs × 5 niveaux : Mortel → Titan) que le profil
// principal. Ne recalcule AUCUN rang du moteur RPG (rank/engine.ts) — le
// résultat est destiné à être passé tel quel à `toRankState` (le builder
// d'affichage déjà utilisé par le Profil), pour habiller les spécialisations
// dans le même univers visuel. Échelle logarithmique : ~1 t = bas de Mortel,
// ~1 000 t cumulées ≈ Olympien I, Titan reste une aspiration lointaine.

export function projectVolumeToRankTier(volumeKg: number): {
  tierIndex: number;
  masteryPercent: number;
} {
  if (!(volumeKg > 0)) return { tierIndex: 0, masteryPercent: 0 };
  const BASE_LOG = 3; // 10^3 = 1 000 kg → bas du tier 0 (Mortel I)
  const STEP = 0.15; // 10^6 kg cumulés ≈ tier 20 (Olympien I)
  const raw = (Math.log10(volumeKg) - BASE_LOG) / STEP;
  const clamped = Math.max(0, Math.min(29, raw));
  const tierIndex = Math.floor(clamped);
  return {
    tierIndex,
    masteryPercent: tierIndex >= 29 ? 100 : Math.round((clamped - tierIndex) * 100),
  };
}

// ─── LOT C3 — Galerie des Records : collections à paliers ─────────────────────
//
// Salle des trophées : chaque catégorie est une échelle de paliers, chacun
// débloqué ou non selon les MÊMES métriques déjà dérivées (série la plus
// lourde, tonnage carrière, séances, streak, PR/séance, séries). Aucune
// nouvelle métrique métier — uniquement un re-seuillage pour l'affichage
// (paliers verrouillés visibles mais assombris + progression globale).
