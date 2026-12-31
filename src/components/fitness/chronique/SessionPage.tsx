import { useMemo, useState } from "react";
import { ChevronLeft, ChevronRight, Plus } from "lucide-react";
import { ExerciseSheet } from "@/components/fitness/ExerciseSheet";
import { AddPastExercise } from "@/components/fitness/chronique/AddPastExercise";
import { BigFacts, type BigFact } from "@/components/fitness/chronique/BigFacts";
import { FamilyBoard } from "@/components/fitness/chronique/FamilyBoard";
import { FamilySheet } from "@/components/fitness/chronique/FamilySheet";
import { GymSheet } from "@/components/fitness/chronique/GymSheet";
import { RecordRows } from "@/components/fitness/chronique/RecordRows";
import { SameSessions } from "@/components/fitness/chronique/SameSessions";
import {
  SessionActions,
  type SessionGestures,
} from "@/components/fitness/chronique/SessionActions";
import { SessionExercises } from "@/components/fitness/chronique/SessionExercises";
import { SetEditor } from "@/components/fitness/chronique/SetEditor";
import { ConfirmDialog } from "@/components/shared/ConfirmDialog";
import {
  useDeleteExercises,
  useExerciseImageUrls,
  type TrainingSession,
} from "@/hooks/use-fitness";
import { useLatestBodyWeight } from "@/hooks/useLatestBodyWeight";
import { useChangePastSet } from "@/hooks/usePastSession";
import { writtenDay } from "@/lib/dates";
import { formatEstimatedKcal } from "@/lib/fitness/calories";
import {
  computeFamilyWork,
  computeRecordsBySession,
  type MuscleFamilyId,
} from "@/lib/fitness/chronicles";
import { muscleZonesOfMetadata } from "@/lib/fitness/courses";
import { estimateSessionCalories } from "@/lib/fitness/eat";
import { knownGym } from "@/lib/fitness/gym";
import { MUSCLE_META } from "@/lib/fitness/muscleMapping";
import { pastSessionBlocks, pastSessionFacts } from "@/lib/fitness/pastSession";
import { sameSessions } from "@/lib/fitness/progress";
import { sessionDateLabel } from "@/lib/fitness/sessionDateLabel";
import { plausibleDurationMinutes } from "@/lib/fitness/sessionDuration";
import { shortTonnage, workoutTonnage } from "@/lib/fitness/strength";
import { heatFamilies } from "@/lib/fitness/weekBoard";
import { describeMinutes } from "@/lib/fitness/weeklyReport";
import type { PerformedSet } from "@/lib/fitness/performedSets";
import { buildGroups, type ExerciseGroup } from "@/lib/fitness/workoutGrouping";
import { UNKNOWN_GYM } from "@/lib/fitness/config";
import type { ExerciseStats } from "@/utils/fitness/exercise-stats";

const isMuscu = (w: { discipline?: string | null }) => (w.discipline ?? "muscu") === "muscu";
const kg = (weight: number) => `${weight.toLocaleString("fr-FR", { maximumFractionDigits: 2 })} kg`;

interface SessionPageProps {
  workout: TrainingSession;
  /** Tout l'historique, la plus récente d'abord. */
  workouts: TrainingSession[];
  stats: ExerciseStats;
  gestures: SessionGestures;
  onBack: () => void;
  onOpen: (id: string) => void;
  onDeleted: () => void;
}

/**
 * Une séance passée, dans le dessin des Chroniques : le corps allumé, les chiffres, les records, les
 * exercices et leurs séries. Que des faits : une durée inconnue ou une séance sans exercice le disent.
 */
export function SessionPage(props: SessionPageProps) {
  const { workout, workouts, gestures, onBack, onOpen, onDeleted } = props;
  const muscu = isMuscu(workout);
  // « Salle inconnue » n'en est pas une ; une séance importée dit d'où elle vient.
  const gym = workout.gym_location === UNKNOWN_GYM ? null : workout.gym_location;
  const [gymOpen, setGymOpen] = useState(false);

  const past = useMemo(() => workouts.filter((w) => w.status === "completed"), [workouts]);
  const position = past.findIndex((w) => w.id === workout.id);
  const older = position >= 0 ? past[position + 1] : undefined;
  const newer = position > 0 ? past[position - 1] : undefined;

  return (
    <article key={workout.id} className="flex flex-col">
      <div className="flex items-center justify-between gap-2">
        <button
          type="button"
          aria-label="Retour aux Chroniques"
          onClick={onBack}
          className="flex h-11 w-11 shrink-0 items-center justify-center rounded-full bg-white/[0.11] active:scale-95"
        >
          <ChevronLeft aria-hidden className="h-[22px] w-[22px]" />
        </button>
        <div className="min-w-0 text-center text-[14px] leading-5 text-[#c3c3cf]">
          <p className="first-letter:uppercase">
            {sessionDateLabel(workout.date, workout.created_at)}
          </p>
          {gym ? (
            <p className="text-[12.5px]">{gym}</p>
          ) : (
            muscu && (
              <button
                type="button"
                onClick={() => setGymOpen(true)}
                className="-my-2.5 h-11 px-3 text-[12.5px] font-semibold text-primary-glow active:opacity-70"
              >
                Ajouter la salle
              </button>
            )
          )}
        </div>
        <SessionActions
          workout={workout}
          gestures={muscu ? gestures : null}
          onDeleted={onDeleted}
        />
      </div>
      <GymSheet open={gymOpen} workout={workout} onClose={() => setGymOpen(false)} />

      <h1 className="mt-3 text-balance text-center font-card text-[clamp(40px,13vw,54px)] font-black leading-[0.92]">
        {workout.name.trim() || "Séance"}
      </h1>

      {muscu ? <Muscu {...props} /> : <Course workout={workout} />}

      <Blocks metadata={workout.metadata} />
      {workout.notes && (
        <p className="mt-6 whitespace-pre-line rounded-3xl bg-white/[0.05] px-4 py-3.5 text-[13.5px] leading-snug text-[#c3c3cf]">
          {workout.notes}
        </p>
      )}

      <nav aria-label="Autres séances" className="mt-8 flex gap-2">
        <Neighbour session={older} side="before" onOpen={onOpen} />
        <Neighbour session={newer} side="after" onOpen={onOpen} />
      </nav>
    </article>
  );
}

function Muscu({ workout, workouts, stats, onOpen }: SessionPageProps) {
  const removeExercises = useDeleteExercises();
  const changeSet = useChangePastSet();
  const { data: bodyWeightKg } = useLatestBodyWeight();
  const exercises = useMemo(() => workout.exercises ?? [], [workout.exercises]);
  const { data: imageUrls } = useExerciseImageUrls(exercises.map((ex) => ex.image_path));

  const [familyId, setFamilyId] = useState<MuscleFamilyId | null>(null);
  const [opened, setOpened] = useState<{ key: string; name: string } | null>(null);
  const [toRemove, setToRemove] = useState<ExerciseGroup | null>(null);
  /** La série ouverte, par son rang ; après la dernière, c'est une série de plus. */
  const [edited, setEdited] = useState<{ group: ExerciseGroup; index: number } | null>(null);
  const [adding, setAdding] = useState(false);

  const groups = useMemo(() => buildGroups(exercises), [exercises]);
  const families = useMemo(() => heatFamilies(computeFamilyWork([workout])), [workout]);
  const same = useMemo(() => sameSessions(workouts, workout), [workouts, workout]);
  const records = useMemo(
    () => computeRecordsBySession(workouts.filter(isMuscu)).get(workout.id) ?? [],
    [workouts, workout.id],
  );
  const beaten = records.filter((record) => !record.isNew);
  const marks = new Map(
    records.map((record) => [record.key, record.isNew ? "nouveau" : "record"] as const),
  );

  const tonnage = workoutTonnage(exercises);
  const sets = groups.reduce((sum, group) => sum + group.totalSeries, 0);
  const minutes = plausibleDurationMinutes(workout.duration_minutes);
  const calories = estimateSessionCalories(workout, bodyWeightKg ?? null)?.kcal ?? null;
  const facts: BigFact[] = [
    ...(tonnage > 0 ? [{ value: shortTonnage(tonnage), label: "soulevées" }] : []),
    ...(sets > 0 ? [{ value: String(sets), label: sets > 1 ? "séries" : "série" }] : []),
    ...(minutes !== null ? [{ value: describeMinutes(minutes), label: "à la salle" }] : []),
    ...(calories !== null ? [{ value: formatEstimatedKcal(calories), label: "kcal" }] : []),
  ];

  const saveSet = (values: PerformedSet | null) => {
    if (!edited) return;
    const { series } = edited.group;
    const set = series[edited.index];
    // Une série de plus se range après la dernière, dans la même ligne qu'elle.
    const last = series[series.length - 1];
    const place = set ?? { sourceId: last.sourceId, setId: null, rank: last.rank + 1 };
    changeSet.mutate(
      { exerciseId: place.sourceId, setId: place.setId, rank: place.rank, values },
      { onSuccess: () => setEdited(null) },
    );
  };

  const gym = knownGym(workout.gym_location);
  const gymRecordOf = ({ key }: ExerciseGroup) => {
    if (!gym) return null;
    const record = stats.prByGym.get(gym)?.get(key);
    return record ? `Record à ${gym} : ${kg(record)}` : null;
  };

  return (
    <>
      {groups.length > 0 && <FamilyBoard families={families} onFamily={setFamilyId} />}
      {facts.length > 0 && <BigFacts facts={facts} />}

      {beaten.length > 0 && (
        <section aria-labelledby="records-seance" className="mt-7">
          <h2 id="records-seance" className="mb-2 text-[19px] font-extrabold tracking-tight">
            {beaten.length} record{beaten.length > 1 ? "s" : ""} battu{beaten.length > 1 ? "s" : ""}
          </h2>
          <RecordRows records={beaten} onOpen={setOpened} />
        </section>
      )}

      <section aria-labelledby="exercices-seance" className="mt-7">
        <h2 id="exercices-seance" className="mb-2 text-[19px] font-extrabold tracking-tight">
          {groups.length > 0
            ? `${groups.length} exercice${groups.length > 1 ? "s" : ""}`
            : "Exercices"}
        </h2>
        {groups.length === 0 && (
          <p className="text-[13.5px] leading-snug text-[#c3c3cf]">
            Aucun exercice enregistré pour cette séance : seuls sa date et son nom sont connus.
          </p>
        )}
        <SessionExercises
          groups={groups}
          imageUrls={imageUrls}
          records={marks}
          gymRecordOf={gymRecordOf}
          onEditSet={(group, index) => setEdited({ group, index })}
          onOpenSheet={setOpened}
          onRemove={setToRemove}
        />
        <button
          type="button"
          onClick={() => setAdding(true)}
          className="mt-3 flex h-12 w-full items-center justify-center gap-2 rounded-2xl bg-white/[0.07] text-[13.5px] font-bold active:scale-[0.98]"
        >
          <Plus aria-hidden className="h-4 w-4" />
          Ajouter un exercice
        </button>
      </section>

      <SameSessions
        name={workout.name.trim()}
        sessions={same}
        currentId={workout.id}
        onOpen={onOpen}
      />

      <FamilySheet
        family={families.find((family) => family.id === familyId) ?? null}
        sessions={[workout]}
        overall={false}
        period="dans cette séance"
        stats={stats}
        onClose={() => setFamilyId(null)}
      />
      {opened && (
        <ExerciseSheet
          exerciseName={stats.nameByKey.get(opened.key) ?? opened.name}
          onClose={() => setOpened(null)}
        />
      )}
      {toRemove && (
        <ConfirmDialog
          title={`Retirer « ${toRemove.name} » ?`}
          message={
            toRemove.totalSeries > 1
              ? `Ses ${toRemove.totalSeries} séries seront effacées de cette séance.`
              : "Sa série sera effacée de cette séance."
          }
          confirmLabel="Retirer"
          onConfirm={() => {
            removeExercises.mutate(toRemove.sourceIds);
            setToRemove(null);
          }}
          onCancel={() => setToRemove(null)}
        />
      )}
      {edited && (
        <SetEditor
          title={
            edited.index < edited.group.series.length
              ? `Série ${edited.index + 1} sur ${edited.group.series.length}`
              : "Nouvelle série"
          }
          exerciseName={edited.group.name}
          initial={edited.group.series[edited.index] ?? edited.group.series.at(-1)!}
          busy={changeSet.isPending}
          removal={
            edited.group.series.length > 1
              ? "Elle disparaît de cette séance."
              : `C'est la seule : « ${edited.group.name} » quitte la séance avec elle.`
          }
          onSave={saveSet}
          onRemove={edited.index < edited.group.series.length ? () => saveSet(null) : undefined}
          onClose={() => setEdited(null)}
        />
      )}
      {adding && <AddPastExercise workout={workout} onClose={() => setAdding(false)} />}
    </>
  );
}

/** Un cours, ou l'une des anciennes séances de cardio, de HYROX ou de course. */
function Course({ workout }: { workout: TrainingSession }) {
  const minutes = plausibleDurationMinutes(workout.duration_minutes);
  const zones = muscleZonesOfMetadata(workout.metadata);
  const facts = [
    ...(minutes !== null ? [{ label: "Durée", value: describeMinutes(minutes) }] : []),
    ...pastSessionFacts(workout.metadata),
  ];
  return (
    <>
      {facts.length > 0 && (
        <dl className="mt-6">
          {facts.map(({ label, value }) => (
            <div
              key={label}
              className="flex min-h-[46px] items-center justify-between gap-3 border-t border-white/[0.07] first:border-t-0"
            >
              <dt className="text-[14px] text-[#c3c3cf]">{label}</dt>
              <dd className="text-right text-[14.5px] font-bold">{value}</dd>
            </div>
          ))}
        </dl>
      )}
      {zones.length > 0 && (
        <section aria-label="Zones ciblées" className="mt-6">
          <h2 className="mb-3 text-[19px] font-extrabold tracking-tight">Zones ciblées</h2>
          <ul className="flex flex-wrap gap-2">
            {zones.map((zone) => (
              <li
                key={zone}
                className="rounded-xl bg-violet-400/15 px-3 py-2 text-[13.5px] font-semibold text-violet-200"
              >
                {MUSCLE_META[zone].label}
              </li>
            ))}
          </ul>
        </section>
      )}
    </>
  );
}

/** Les blocs que portaient quelques séances de l'été 2026 (Farmer Carry, course…). */
function Blocks({ metadata }: { metadata: unknown }) {
  const blocks = pastSessionBlocks(metadata);
  if (blocks.length === 0) return null;
  return (
    <section aria-label="Ce qui a été fait" className="mt-6">
      <h2 className="mb-2 text-[19px] font-extrabold tracking-tight">Ce qui a été fait</h2>
      <ul>
        {blocks.map((block) => (
          <li key={block.label} className="border-t border-white/[0.07] py-3">
            <p className="flex items-baseline justify-between gap-3">
              <span className="text-[14.5px] font-semibold">{block.label}</span>
              {block.times > 1 && (
                <span className="font-card text-[21px] font-extrabold leading-none">
                  {block.times} fois
                </span>
              )}
            </p>
            {block.lines.map((line, index) => (
              <p key={index} className="mt-0.5 text-[13px] text-[#a3a3b3]">
                {line}
              </p>
            ))}
          </li>
        ))}
      </ul>
    </section>
  );
}

function Neighbour({
  session,
  side,
  onOpen,
}: {
  session: TrainingSession | undefined;
  side: "before" | "after";
  onOpen: (id: string) => void;
}) {
  if (!session) return <span className="flex-1" />;
  const Icon = side === "before" ? ChevronLeft : ChevronRight;
  const day = writtenDay(session.date, {
    day: "numeric",
    month: "short",
  });
  return (
    <button
      type="button"
      aria-label={`Séance ${side === "before" ? "précédente" : "suivante"} : ${session.name}, ${day}`}
      onClick={() => onOpen(session.id)}
      className={`flex min-h-[58px] min-w-0 flex-1 items-center gap-2 rounded-2xl bg-white/[0.05] px-3 active:scale-[0.98] ${
        side === "after" ? "flex-row-reverse text-right" : "text-left"
      }`}
    >
      <Icon aria-hidden className="h-4 w-4 shrink-0 text-[#8f8f9e]" />
      <span className="min-w-0 flex-1">
        <span className="block truncate text-[13.5px] font-bold">{session.name}</span>
        <span className="block text-[12px] text-[#a3a3b3]">{day}</span>
      </span>
    </button>
  );
}
