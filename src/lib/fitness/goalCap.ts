// « Ton cap » : ce que tes calories visées devaient donner, contre ce que dit la balance. Zéro React,
// zéro réseau, zéro couleur.
//
// - Le prévu part du besoin MODÉLISÉ, jamais du besoin observé : l'observé se règle sur tes pesées, il
//   avalerait l'écart que cette carte existe pour montrer.
// - Chaque jour compte avec les calories visées CE JOUR-LÀ : changer d'objectif calorique aujourd'hui ne
//   réécrit pas les semaines passées.
// - Le réel est une moyenne de 7 jours, jamais une pesée isolée.

import { addDaysYMD } from "@/lib/dates";
import { weeklyChangeKg, type CalorieStrategyGoal } from "@/lib/fitness/calorieStrategy";
import { KCAL_PER_KG_BODY_MASS } from "@/lib/fitness/energyConstants";
import {
  GOAL_PROGRESS_MIN_WINDOW_DAYS,
  GOAL_PROGRESS_TOLERANCE_PERCENT,
  isFurtherThanStart,
} from "@/lib/fitness/goalProgress";
import { MAINTENANCE_ZONE_PERCENT } from "@/lib/fitness/goalTrajectory";
import { daysBetweenYMD } from "@/lib/fitness/todayCard";
import { SILENCE_DAYS, smoothWeighIns, type WeighIn } from "@/lib/fitness/weightLog";

/** Un changement de calories visées, daté au jour local. */
export interface CalorieChange {
  date: string;
  fromKcal: number | null;
  toKcal: number;
}

export interface CapInput {
  today: string;
  goal: CalorieStrategyGoal;
  /** Premier jour de l'objectif. */
  startDate: string;
  startingWeightKg: number | null;
  /** Une par jour, de la plus ancienne à la plus récente. */
  weighIns: readonly WeighIn[];
  needsKcal: number | null;
  targetKcal: number | null;
  /** Du plus ancien au plus récent. */
  changes: readonly CalorieChange[];
  /** Le rythme choisi dans l'objectif : sert quand aucune calorie n'est visée. */
  paceKgPerWeek: number | null;
}

interface Planned {
  changeKg: number;
  /** Du départ à aujourd'hui, avec un point à chaque changement de calories. */
  path: WeighIn[];
  basis: "calories" | "pace";
  /** Les calories visées, si elles n'ont pas bougé depuis le départ. */
  kcal: number | null;
}

interface Silence {
  from: string;
  to: string;
  days: number;
}

export interface Cap {
  /**
   * `unweighed` : aucun poids de départ ; `early` : trop tôt pour conclure ; `stale` : la dernière pesée
   * est trop vieille ; `ready` : le prévu et le réel se comparent.
   */
  status: "unweighed" | "early" | "stale" | "ready";
  startDate: string;
  /** Avant le premier verdict, 0 ensuite. */
  daysLeft: number;
  planned: Planned | null;
  /** Le prévu par semaine, avec les calories d'aujourd'hui. */
  weeklyKg: number | null;
  /** Depuis le départ, en moyennes de 7 jours. */
  real: { changeKg: number; path: WeighIn[] } | null;
  onTrack: boolean;
  /** Le plus long silence entre deux pesées. */
  silence: Silence | null;
}

const round1 = (value: number) => Math.round(value * 10) / 10;

/** Les calories visées, tronçon par tronçon, du départ à aujourd'hui. */
function plannedFromCalories(
  { startDate, today, needsKcal, targetKcal, changes }: CapInput,
  startKg: number,
): Planned | null {
  if (needsKcal == null || targetKcal == null) return null;
  const since = changes.filter(({ date }) => date > startDate && date <= today);
  let kcal = since.length > 0 ? (since[0].fromKcal ?? since[0].toKcal) : targetKcal;
  let point: WeighIn = { date: startDate, weightKg: startKg };
  const path = [point];
  const targets = new Set<number>();
  for (const next of [...since, null]) {
    const until = next?.date ?? today;
    const days = daysBetweenYMD(point.date, until);
    if (days > 0) {
      targets.add(kcal);
      const changeKg = ((kcal - needsKcal) * days) / KCAL_PER_KG_BODY_MASS;
      point = { date: until, weightKg: point.weightKg + changeKg };
      path.push(point);
    }
    if (next) kcal = next.toKcal;
  }
  return {
    changeKg: point.weightKg - startKg,
    path,
    basis: "calories",
    kcal: targets.size === 1 ? [...targets][0] : null,
  };
}

function plannedFromPace(
  { startDate, today, paceKgPerWeek }: CapInput,
  startKg: number,
): Planned | null {
  if (paceKgPerWeek == null) return null;
  const changeKg = (paceKgPerWeek * daysBetweenYMD(startDate, today)) / 7;
  return {
    changeKg,
    path: [
      { date: startDate, weightKg: startKg },
      { date: today, weightKg: startKg + changeKg },
    ],
    basis: "pace",
    kcal: null,
  };
}

function longestSilence(path: readonly WeighIn[]): Silence | null {
  let longest: Silence | null = null;
  for (let i = 1; i < path.length; i += 1) {
    const from = path[i - 1].date;
    const to = path[i].date;
    const days = daysBetweenYMD(from, to) - 1;
    if (days >= SILENCE_DAYS && days > (longest?.days ?? 0)) longest = { from, to, days };
  }
  return longest;
}

/** Même tolérance que le suivi d'objectif : à 25 % près, dans le bon sens. Aller plus vite compte. */
function isOnTrack(goal: CalorieStrategyGoal, plannedKg: number, realKg: number, startKg: number) {
  if (goal === "maintenance") {
    return Math.abs(realKg) <= (startKg * MAINTENANCE_ZONE_PERCENT) / 100;
  }
  const direction = goal === "fat_loss" ? -1 : 1;
  const wanted = plannedKg * direction;
  return wanted > 0 && realKg * direction >= wanted * (1 - GOAL_PROGRESS_TOLERANCE_PERCENT / 100);
}

export function buildCap(input: CapInput): Cap {
  const { today, startDate, weighIns, needsKcal, targetKcal } = input;
  // Un vieil objectif sans poids de départ : la moyenne du moment, à défaut la première pesée d'après.
  const before = smoothWeighIns(
    weighIns.filter(({ date }) => date > addDaysYMD(startDate, -7) && date <= startDate),
  ).at(-1);
  const startKg =
    input.startingWeightKg ??
    before?.weightKg ??
    weighIns.find(({ date }) => date > startDate)?.weightKg ??
    null;
  const daysLeft = Math.max(0, GOAL_PROGRESS_MIN_WINDOW_DAYS - daysBetweenYMD(startDate, today));
  const weeklyKg =
    needsKcal != null && targetKcal != null
      ? weeklyChangeKg(targetKcal, needsKcal)
      : input.paceKgPerWeek;
  const nothing = { startDate, daysLeft, weeklyKg, onTrack: false, silence: null };
  if (startKg === null) return { ...nothing, status: "unweighed", planned: null, real: null };

  const planned = plannedFromCalories(input, startKg) ?? plannedFromPace(input, startKg);
  const since = smoothWeighIns(weighIns.filter(({ date }) => date > startDate));
  const last = since.at(-1);
  if (!last) return { ...nothing, status: daysLeft > 0 ? "early" : "stale", planned, real: null };

  const real = {
    changeKg: round1(last.weightKg - startKg),
    path: [{ date: startDate, weightKg: startKg }, ...since],
  };
  const stale = daysBetweenYMD(last.date, today) > SILENCE_DAYS;
  const status = daysLeft > 0 ? "early" : stale ? "stale" : "ready";
  return {
    ...nothing,
    status,
    planned,
    real,
    onTrack:
      status === "ready" &&
      planned !== null &&
      isOnTrack(input.goal, planned.changeKg, real.changeKg, startKg),
    silence: longestSilence(real.path),
  };
}

export interface GoalDrift {
  /** Moyenne des 7 derniers jours contre le poids de départ : le même chiffre que sous la courbe. */
  changeKg: number;
  since: string;
  /** Plus loin de la cible qu'au premier jour. */
  away: boolean;
}

/**
 * Pour l'Accueil : ce que la balance a fait depuis le premier jour de l'objectif. Un fait, sans estimer
 * de dépense. `null` les deux premières semaines, et quand la dernière pesée est trop vieille.
 */
export function goalDrift({
  today,
  goal: { goal, startedAt, startingWeightKg },
  weighIns,
}: {
  today: string;
  goal: { goal: CalorieStrategyGoal; startedAt: string; startingWeightKg: number | null };
  weighIns: readonly WeighIn[];
}): GoalDrift | null {
  const { status, real } = buildCap({
    today,
    goal,
    startDate: startedAt,
    startingWeightKg,
    weighIns,
    needsKcal: null,
    targetKcal: null,
    changes: [],
    paceKgPerWeek: null,
  });
  if (status !== "ready" || !real) return null;
  return {
    changeKg: real.changeKg,
    since: startedAt,
    away: isFurtherThanStart({
      goal,
      startingWeightKg: real.path[0].weightKg,
      currentWeightKg: real.path[real.path.length - 1].weightKg,
    }),
  };
}
