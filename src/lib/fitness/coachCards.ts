/**
 * « TROIS CARTES », LES SÉANCES QUE LE COACH PROPOSE : LA RÈGLE, EN PUR.
 *
 * Logique PURE (zéro React, zéro Supabase, zéro couleur). Demande de Nathan, 30/12/2026.
 *
 * Une carte est une vraie séance, connue avant d'être choisie : une séance sauvegardée, une séance faite ces
 * deux derniers mois, ou, pour une famille qui n'en a aucune, ses exercices de base. Ses séries sont celles
 * que « Commencer » préparerait (`startingSets.ts`) : rien n'attend le réseau, aucune charge n'est inventée.
 *
 * L'ordre : la séance que le plan prévoit aujourd'hui, puis les muscles prêts avant les autres, puis ceux qui
 * attendent depuis le plus longtemps. « Prêt » est ce que dit la carte de récupération (`recovery.ts`), la même
 * qu'à l'écran. Ce que le plan prévoit demain ou après-demain se garde pour son jour.
 */

import { addDaysYMD, localDateYMD } from "@/lib/dates";
import { MUSCLE_FAMILIES, familyOfExercise, type MuscleFamilyId } from "./chronicles";
import { UNKNOWN_GYM } from "./config";
import { courseOfTemplate } from "./courses";
import type { PerformedSet, SourceExercise, SourceWorkout } from "./doneSession";
import { normalize } from "./exerciseCatalog";
import type { MuscleId } from "./muscleMapping";
import { dayMonth } from "./pilot";
import { identityKey } from "./recentExercises";
import type { MuscleRecovery } from "./recovery";
import { STRENGTH_FLOOR_DATE } from "./rpg/strengthGroups";
import { plausibleDurationMinutes } from "./sessionDuration";
import { bodyOfExercises, muscleLoads, usualMinutes, type BodyShot } from "./sessionHand";
import { indexExerciseHistory, startingSets, type ExerciseHistory } from "./startingSets";
import { heldFor, isHeldExercise } from "./timedSets";
import { daysBetweenYMD } from "./todayCard";
import { DAY_NAMES, isCountedWorkout, isoDayOf, type WeeklyPlan } from "./weeklyPlan";

/** « Deux mois », en jours. */
const SEEN_DAYS = 56;
/** À partir de là, une séance a vraiment travaillé une famille : deux séries de rappel ne comptent pas. */
const WORKED_SETS = 3;
/** Une famille prévue d'ici là se garde pour son jour, et une famille travaillée depuis se repose. */
const NEAR_DAYS = 2;
/** Repos compris, tant qu'aucune séance ne donne son rythme. */
const DEFAULT_MINUTES_PER_SET = 2.5;

/** De quoi proposer une séance à une famille qui n'en a pas : machines et poulies, le plus gros d'abord. */
const BASICS: Record<MuscleFamilyId, readonly string[]> = {
  dos: [
    "Tirage vertical poignée serrée",
    "Tirage horizontal assis poitrine",
    "Rowing assis machine",
    "Pull over poulie haute",
  ],
  pecs: ["Chest press", "Chest incliné", "Pec deck machine", "Pompes"],
  epaules: ["Shoulder press", "Élévations latérales câble", "Oiseau haltères", "Face pull câble"],
  bras: [
    "Curl incliné haltères",
    "Extension triceps poulie haute",
    "Curl marteau",
    "Extension triceps au-dessus de la tête",
  ],
  jambes: [
    "Leg press",
    "Leg curl assis machine",
    "Leg extension machine",
    "Extension mollets debout",
  ],
  tronc: ["Crunch assis poulie", "Relevé de genoux suspendu", "Pallof press poulie", "Planche"],
};
const AT_BODYWEIGHT: readonly string[] = ["Pompes", "Relevé de genoux suspendu", "Planche"];
const BASIC_SETS = 3;
const BASIC_REPS = 12;
const BASIC_SECONDS = 30;

export interface CoachTemplate {
  id: string;
  name: string;
  course_key: string | null;
  exercises: readonly {
    name: string;
    position: number;
    exercise_reference_id: string | null;
    planned_sets: PerformedSet[];
  }[];
}
export interface CoachWorkout extends SourceWorkout {
  gym_location?: string | null;
  exercises?: readonly (SourceExercise & { muscle_groups?: readonly string[] | null })[] | null;
}

export interface CoachExercise {
  name: string;
  image_path: string | null;
  exercise_reference_id: string | null;
  sets: PerformedSet[];
}

export interface CoachCard<T extends CoachTemplate = CoachTemplate> {
  key: string;
  name: string;
  family: MuscleFamilyId;
  minutes: number;
  /** Sous le nom, en quelques mots : le fait qui compte. */
  reason: string;
  /** Ses muscles n'ont pas fini de récupérer, et le plan ne la demande pas aujourd'hui. */
  isResting: boolean;
  /** Ce qu'en dit le coach, en une ou deux phrases. */
  advice: string;
  /** Les conseils écrits par l'IA, pour une séance composée à la demande. */
  notes: string | null;
  /** La salle où elle s'enregistrera, quand la dernière fois la connaît. */
  gym: string | null;
  exercises: CoachExercise[];
  body: BodyShot;
  /** Une séance sauvegardée se lance telle quelle, supersets et notes compris. */
  template: T | null;
}

const asLoad = ({ name, sets }: CoachExercise) => ({ name, sets: sets.length });
const countSets = (exercises: readonly { sets: number }[]) =>
  exercises.reduce((total, { sets }) => total + sets, 0);

/** Les séries de chaque famille : un exercice ne compte que pour la sienne. */
function setsByFamily(
  exercises: readonly { name: string; sets: number; muscle_groups?: readonly string[] | null }[],
): Map<MuscleFamilyId, number> {
  const totals = new Map<MuscleFamilyId, number>();
  for (const { name, sets, muscle_groups } of exercises) {
    const family = familyOfExercise(name, muscle_groups);
    if (family) totals.set(family, (totals.get(family) ?? 0) + sets);
  }
  return new Map([...totals].sort((a, b) => b[1] - a[1]));
}

const performed = ({ exercises }: CoachWorkout) =>
  (exercises ?? []).map(({ name, sets, exercise_sets, muscle_groups }) => ({
    name: name ?? "",
    sets: exercise_sets?.length || sets || 1,
    muscle_groups,
  }));

/** « Séance du Samedi matin » : le nom que donne l'app quand on n'en choisit pas. */
const DEFAULT_NAME = /^s[ée]ance( du .+)?$/i;

// ── Les séances possibles ───────────────────────────────────────────────

interface Session<T extends CoachTemplate> {
  key: string;
  name: string;
  template: T | null;
  exercises: CoachExercise[];
  /** Les fois où elle a été faite, la plus récente d'abord. */
  done: readonly CoachWorkout[];
}

function pastSession(workout: CoachWorkout, history: ExerciseHistory): CoachExercise[] {
  const exercises = new Map<string, CoachExercise>();
  const inOrder = [...(workout.exercises ?? [])].sort(
    (a, b) => (a.position ?? 0) - (b.position ?? 0),
  );
  for (const { name, image_path = null, exercise_reference_id = null } of inOrder) {
    if (!name?.trim()) continue;
    const exercise = { name, exercise_reference_id };
    const key = identityKey(exercise);
    if (exercises.has(key)) continue;
    const sets = startingSets({ exercise, sessionName: workout.name, history });
    exercises.set(key, { ...exercise, image_path, sets });
  }
  return [...exercises.values()];
}

/** Une machine jamais essayée n'a pas de charge : elle se trouve à la salle. */
const basicSession = (family: MuscleFamilyId, history: ExerciseHistory): CoachExercise[] =>
  BASICS[family].map((name) => {
    const known = startingSets({ exercise: { name }, sessionName: "", history });
    const effort = isHeldExercise(name) ? heldFor(BASIC_SECONDS) : { reps: BASIC_REPS };
    const set = { ...effort, weight: AT_BODYWEIGHT.includes(name) ? 0 : null };
    return {
      name,
      image_path: null,
      exercise_reference_id: null,
      sets: known.length > 0 ? known : Array.from({ length: BASIC_SETS }, () => set),
    };
  });

function possibleSessions<T extends CoachTemplate>(
  templates: readonly T[],
  completed: readonly CoachWorkout[],
  since: string,
): (Session<T> & { family: MuscleFamilyId })[] {
  const history = indexExerciseHistory(completed);
  const doneAs = (name: string) =>
    completed.filter((workout) => normalize(workout.name) === normalize(name));

  const sessions: Session<T>[] = templates
    .filter((template) => !courseOfTemplate(template))
    .map((template) => ({
      key: template.id,
      name: template.name,
      template,
      exercises: [...template.exercises]
        .sort((a, b) => a.position - b.position)
        .map(({ name, exercise_reference_id, planned_sets }) => ({
          name,
          image_path: null,
          exercise_reference_id,
          sets: planned_sets,
        })),
      done: doneAs(template.name),
    }));

  const names = new Set(sessions.map(({ name }) => normalize(name)));
  for (const workout of completed.filter(({ date }) => date >= since)) {
    const name = normalize(workout.name);
    if (names.has(name) || DEFAULT_NAME.test(workout.name.trim())) continue;
    names.add(name);
    const exercises = performed(workout);
    const [most = 0] = setsByFamily(exercises).values();
    // Un peu de tout n'est la séance d'aucune famille.
    if (most <= countSets(exercises) / 2) continue;
    sessions.push({
      key: `done:${name}`,
      name: workout.name,
      template: null,
      exercises: pastSession(workout, history),
      done: doneAs(workout.name),
    });
  }

  const led = sessions.flatMap((session) => {
    const [family] = setsByFamily(session.exercises.map(asLoad)).keys();
    return family ? [{ ...session, family }] : [];
  });
  const uncovered = MUSCLE_FAMILIES.filter(({ id }) => !led.some(({ family }) => family === id));
  return [
    ...led,
    ...uncovered.map(({ id }) => ({
      key: `basics:${id}`,
      name: FAMILY_WORDS[id].title,
      template: null,
      exercises: basicSession(id, history),
      done: [],
      family: id,
    })),
  ];
}

/** Ses minutes par série ces deux derniers mois, repos compris. */
export function minutesPerSet(completed: readonly CoachWorkout[], now: Date): number {
  const since = addDaysYMD(localDateYMD(now), -SEEN_DAYS);
  const paces = completed
    .filter(({ date }) => date >= since)
    .flatMap((workout) => {
      const minutes = plausibleDurationMinutes(workout.duration_minutes) ?? 0;
      const sets = countSets(performed(workout));
      return minutes >= 10 && sets >= 5 ? [minutes / sets] : [];
    })
    .sort((a, b) => a - b);
  return paces[Math.floor(paces.length / 2)] ?? DEFAULT_MINUTES_PER_SET;
}

/** Ses séances de musculation terminées, la plus récente d'abord. L'historique importé n'en est pas. */
export const completedSessions = <W extends CoachWorkout>(workouts: readonly W[]): W[] =>
  workouts
    .filter((workout) => isCountedWorkout(workout) && workout.date >= STRENGTH_FLOOR_DATE)
    .sort((a, b) => b.date.localeCompare(a.date));

const roundTo5 = (minutes: number) => Math.max(10, Math.round(minutes / 5) * 5);
const describeSession = (exercises: readonly CoachExercise[], pace: number) => ({
  minutes: roundTo5(countSets(exercises.map(asLoad)) * pace),
  body: bodyOfExercises(exercises.map(asLoad)),
});

/** Ce que le serveur compose : des exercices, un nombre de séries, un effort. */
export interface ComposedExercise {
  name: string;
  sets?: number;
  reps?: number;
  /** En kg ; 0 ou absent au poids du corps. */
  weight?: number;
}

/**
 * La séance composée à la demande. Le serveur choisit les exercices, l'historique garde la main sur les
 * charges : celles de la dernière fois, ou aucune si l'exercice est nouveau.
 */
export function composedCard(input: {
  name: string;
  exercises: readonly ComposedExercise[];
  advice: string;
  notes: string | null;
  gym: string;
  workouts: readonly CoachWorkout[];
  now: Date;
}): CoachCard<never> {
  const completed = completedSessions(input.workouts);
  const history = indexExerciseHistory(completed);
  const byName = new Map(input.exercises.map((exercise) => [normalize(exercise.name), exercise]));
  const exercises = [...byName.values()].flatMap(({ name, sets = BASIC_SETS, reps, weight }) => {
    const held = isHeldExercise(name);
    const effort = held
      ? heldFor(Math.max(BASIC_SECONDS, reps ?? 0))
      : { reps: reps ?? BASIC_REPS, duration_seconds: null };
    const planned = startingSets({
      exercise: { name },
      template: {
        name,
        default_sets: sets,
        default_reps: effort.reps,
        default_duration_seconds: effort.duration_seconds,
        default_weight: weight ? null : 0,
      },
      sessionName: "",
      history,
    });
    return name.trim() && planned.length > 0
      ? [{ name, image_path: null, exercise_reference_id: null, sets: planned }]
      : [];
  });
  const [family = "tronc"] = setsByFamily(exercises.map(asLoad)).keys();
  return {
    key: "composed",
    name: input.name,
    family,
    reason: "Comme demandé",
    isResting: false,
    advice: input.advice,
    notes: input.notes,
    gym: input.gym,
    exercises,
    template: null,
    ...describeSession(exercises, minutesPerSet(completed, input.now)),
  };
}

// ── Ce qu'en dit le coach ───────────────────────────────────────────────

/** « ton dos a travaillé, laisse-le », « tes épaules ont travaillé, laisse-les ». */
function words(title: string, yours: string, ending: "" | "s" | "es") {
  const one = ending === "";
  return {
    title,
    yours,
    them: one ? "le" : "les",
    has: one ? "a" : "ont",
    sleeps: one ? "dort" : "dorment",
    ready: `Prêt${ending}`,
    planned: `Prévu${ending}`,
  };
}
const FAMILY_WORDS: Record<MuscleFamilyId, ReturnType<typeof words>> = {
  dos: words("Dos", "ton dos", ""),
  pecs: words("Pectoraux", "tes pectoraux", "s"),
  epaules: words("Épaules", "tes épaules", "es"),
  bras: words("Bras", "tes bras", "s"),
  jambes: words("Jambes", "tes jambes", "es"),
  tronc: words("Abdos", "tes abdos", "s"),
};
const capital = (text: string) => text.charAt(0).toLocaleUpperCase("fr-FR") + text.slice(1);
const dayName = (date: string) => DAY_NAMES[isoDayOf(date)].toLowerCase();

/** « aujourd'hui », « hier », « lundi », « le 23 », « le 5 août ». */
function pastDay(date: string, today: string): string {
  const days = daysBetweenYMD(date, today);
  if (days <= 0) return "aujourd'hui";
  if (days === 1) return "hier";
  if (days < 7) return dayName(date);
  const label = dayMonth(date);
  return `le ${date.slice(0, 7) === today.slice(0, 7) ? label.split(" ")[0] : label}`;
}

/** « demain », « vendredi ». */
const comingDay = (date: string, today: string) =>
  daysBetweenYMD(today, date) === 1 ? "demain" : dayName(date);

/** Où en est une famille : ses séances de musculation, et ce que dit la carte de récupération. */
interface FamilyState {
  /** Les séances de ces deux mois qui l'ont vraiment travaillée. */
  sessions: number;
  lastWorked: string | null;
  /** Ses séries des derniers jours. */
  recentSets: number;
  plannedOn: string | null;
}
/** Le dernier jour de travail, et celui où ce sera prêt (`null` : ça l'est). */
interface Rest {
  since: string | null;
  readyOn: string | null;
}

function restOf(muscle: MuscleRecovery | undefined, now: Date): Rest {
  if (!muscle || muscle.hoursSinceLast === null) return { since: null, readyOn: null };
  const dayIn = (hours: number) => localDateYMD(new Date(now.getTime() + hours * 3_600_000));
  const readyOn = muscle.status === "ready" ? "" : dayIn(muscle.hoursRemaining ?? 0);
  return {
    since: dayIn(-muscle.hoursSinceLast),
    readyOn: readyOn > localDateYMD(now) ? readyOn : null,
  };
}

/** « demain », « vendredi » : quand tous ces muscles seront prêts. `null` : ils le sont. */
export function restUntil(
  muscles: readonly MuscleId[],
  recovery: ReadonlyMap<MuscleId, MuscleRecovery>,
  now: Date,
): string | null {
  const days = muscles.map((muscle) => restOf(recovery.get(muscle), now).readyOn ?? "");
  const last = days.sort().at(-1);
  return last ? comingDay(last, localDateYMD(now)) : null;
}

/** Les cartes du coach, de la meilleure à la moins bonne pour aujourd'hui. */
export function coachCards<T extends CoachTemplate>({
  templates,
  workouts,
  recovery,
  plan,
  now,
}: {
  templates: readonly T[];
  workouts: readonly CoachWorkout[];
  recovery: ReadonlyMap<MuscleId, MuscleRecovery>;
  plan: WeeklyPlan;
  now: Date;
}): CoachCard<T>[] {
  const today = localDateYMD(now);
  const since = addDaysYMD(today, -SEEN_DAYS);
  const recently = addDaysYMD(today, -NEAR_DAYS);
  const completed = completedSessions(workouts);
  const pace = minutesPerSet(completed, now);
  const sessions = possibleSessions(templates, completed, since);

  const plannedFamilies = (date: string): readonly MuscleFamilyId[] => {
    const day = plan[isoDayOf(date)];
    if (day?.kind === "muscles") return day.groups;
    if (day?.kind !== "template") return [];
    return sessions.filter(({ key }) => key === day.templateId).map(({ family }) => family);
  };
  const states = new Map<MuscleFamilyId, FamilyState>(
    MUSCLE_FAMILIES.map(({ id }) => {
      const coming = Array.from({ length: NEAR_DAYS }, (_, i) => addDaysYMD(today, i + 1));
      const plannedOn = coming.find((date) => plannedFamilies(date).includes(id)) ?? null;
      return [id, { sessions: 0, lastWorked: null, recentSets: 0, plannedOn }];
    }),
  );
  for (const workout of completed) {
    for (const [family, sets] of setsByFamily(performed(workout))) {
      if (sets < WORKED_SETS) continue;
      const state = states.get(family)!;
      state.lastWorked ??= workout.date;
      if (workout.date >= since) state.sessions += 1;
      if (workout.date >= recently) state.recentSets += sets;
    }
  }

  /** Le repos des muscles de sa famille que la séance travaille vraiment : le moins reposé décide. */
  const sessionRest = (family: MuscleFamilyId, exercises: readonly CoachExercise[]): Rest => {
    const loads = muscleLoads(exercises.map(asLoad));
    const own = MUSCLE_FAMILIES.find(({ id }) => id === family)!.muscles.map(
      (muscle) => [muscle, loads.get(muscle) ?? 0] as const,
    );
    const worked = Math.min(WORKED_SETS, Math.max(...own.map(([, load]) => load)));
    const rests = own
      .filter(([, load]) => load >= worked)
      .map(([muscle]) => restOf(recovery.get(muscle), now));
    const latest = (days: (string | null)[]) =>
      days.sort((a, b) => (a ?? "").localeCompare(b ?? "")).at(-1)!;
    return {
      since: latest(rests.map(({ since }) => since)),
      readyOn: latest(rests.map(({ readyOn }) => readyOn)),
    };
  };

  const todayPlan = completed.some(({ date }) => date === today) ? null : plan[isoDayOf(today)];
  const candidates = sessions.map((session) => ({
    ...session,
    state: states.get(session.family)!,
    rest: sessionRest(session.family, session.exercises),
    isForToday:
      todayPlan?.kind === "template"
        ? todayPlan.templateId === session.key
        : plannedFamilies(today).includes(session.family) && todayPlan !== null,
  }));
  type Candidate = (typeof candidates)[number];

  // Celles qui ont travaillé ces derniers jours et n'ont pas fini de récupérer, la plus chargée d'abord.
  const tired = candidates
    .filter(({ state, rest }) => state.recentSets > 0 && rest.readyOn)
    .sort(
      (a, b) =>
        b.state.recentSets - a.state.recentSets || b.rest.readyOn!.localeCompare(a.rest.readyOn!),
    );
  const leaveAlone = ({ family }: Candidate): string | null => {
    const other = tired.find((candidate) => candidate.family !== family);
    if (!other) return null;
    const { yours, has, them } = FAMILY_WORDS[other.family];
    const worked = pastDay(other.rest.since!, today);
    return `${capital(yours)} ${has} travaillé ${worked}, laisse-${them} jusqu'à ${comingDay(other.rest.readyOn!, today)}.`;
  };

  const waiting = ({ family, state, rest }: Candidate): string => {
    const { yours, has, sleeps } = FAMILY_WORDS[family];
    if (!state.lastWorked) return `tu n'as encore jamais travaillé ${yours} en musculation`;
    if (state.sessions === 0) {
      return `côté musculation, ${yours} ${sleeps} depuis ${pastDay(state.lastWorked, today)}`;
    }
    if (state.sessions <= 2) {
      const times = state.sessions === 1 ? "qu'une fois" : "que deux fois";
      return `côté musculation, ${yours} n'${has} travaillé ${times} en 2 mois`;
    }
    const days = rest.since ? daysBetweenYMD(rest.since, today) : 0;
    return days >= 4
      ? `${yours} ${sleeps} depuis ${pastDay(rest.since!, today)}`
      : `${yours} ${has} eu ${days} jours de repos`;
  };

  const describe = (card: Candidate): Pick<CoachCard, "reason" | "advice"> => {
    const { state, rest, isForToday } = card;
    const { yours, them, has, ready, planned } = FAMILY_WORDS[card.family];
    const say = (...sentences: (string | null)[]) => sentences.filter(Boolean).join(" ");
    if (rest.readyOn) {
      return isForToday
        ? {
            reason: "Prévue aujourd'hui",
            advice: say(`C'est ta séance du ${dayName(today)}.`, leaveAlone(card)),
          }
        : {
            reason: `${ready} ${comingDay(rest.readyOn, today)}`,
            advice: `${capital(yours)} ${has} travaillé ${pastDay(rest.since!, today)}. Attends ${comingDay(rest.readyOn, today)}, ou vas-y doucement.`,
          };
    }
    if (state.plannedOn && !isForToday) {
      const day = comingDay(state.plannedOn, today);
      return {
        reason: `${planned} ${day}`,
        advice: say(`${capital(waiting(card))}.`, `Mais ton plan ${them} garde pour ${day}.`),
      };
    }
    return {
      reason: !state.lastWorked
        ? "À découvrir"
        : state.sessions === 0
          ? "Rien en 2 mois"
          : state.sessions <= 2
            ? `${state.sessions} fois en 2 mois`
            : `${rest.since ? daysBetweenYMD(rest.since, today) : 0} jours de repos`,
      advice: say(
        isForToday
          ? `C'est ta séance du ${dayName(today)}, et ${waiting(card)}.`
          : `${capital(waiting(card))}.`,
        leaveAlone(card),
      ),
    };
  };

  const order = ({ state, rest, isForToday, done }: Candidate): (number | string)[] => [
    isForToday ? 0 : 1,
    rest.readyOn ?? "",
    state.plannedOn ? 1 : 0,
    done.length > 0 ? 0 : 1,
    state.lastWorked ?? "",
  ];
  const compare = (a: Candidate, b: Candidate) => {
    const [mine, theirs] = [order(a), order(b)];
    const at = mine.findIndex((value, i) => value !== theirs[i]);
    return at < 0 ? 0 : mine[at] < theirs[at] ? -1 : 1;
  };
  return [...candidates].sort(compare).map((card) => {
    const { key, name, family, template, exercises, done } = card;
    const session = describeSession(exercises, pace);
    // Une séance sauvegardée se lance sans dire où : la carte n'annonce pas une salle qu'elle n'écrira pas.
    const lastGym = template ? null : done[0]?.gym_location;
    return {
      key,
      name,
      family,
      template,
      exercises,
      notes: null,
      gym: lastGym && lastGym !== UNKNOWN_GYM ? lastGym : null,
      ...session,
      minutes: usualMinutes(done.filter(({ date }) => date >= since)) ?? session.minutes,
      isResting: card.rest.readyOn !== null && !card.isForToday,
      ...describe(card),
    };
  });
}

/** « 8 exercices, 18 séries ». */
export function describeContents({ exercises }: Pick<CoachCard, "exercises">): string {
  const plural = (count: number, one: string) => `${count} ${one}${count > 1 ? "s" : ""}`;
  const sets = countSets(exercises.map(asLoad));
  return `${plural(exercises.length, "exercice")}, ${plural(sets, "série")}`;
}

/**
 * Trois par trois, trois familles différentes à chaque donne. La dernière se complète avec les premières
 * cartes : il y en a toujours trois.
 */
export function dealCards<C extends { family: MuscleFamilyId }>(cards: readonly C[]): C[][] {
  const left = [...cards];
  const draw = (from: C[], deal: C[]): C[] => {
    for (let i = 0; i < from.length && deal.length < 3; ) {
      if (deal.some(({ family }) => family === from[i].family)) i += 1;
      else deal.push(...from.splice(i, 1));
    }
    return deal;
  };
  const deals: C[][] = [];
  while (left.length > 0) deals.push(draw([...cards], draw(left, [])));
  return deals;
}
