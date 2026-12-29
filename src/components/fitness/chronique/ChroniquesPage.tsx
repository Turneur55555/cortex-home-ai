import { useMemo, useState } from "react";
import { BookOpen, ChevronLeft, ChevronRight, TrendingUp } from "lucide-react";
import { ExerciseSheet } from "@/components/fitness/ExerciseSheet";
import { SeancesStageSwitch } from "@/components/fitness/SeancesStageSwitch";
import { BigFacts, type BigFact } from "@/components/fitness/chronique/BigFacts";
import { DaySheet } from "@/components/fitness/chronique/DaySheet";
import { FamilyBoard } from "@/components/fitness/chronique/FamilyBoard";
import { FamilySheet } from "@/components/fitness/chronique/FamilySheet";
import { RecordRows, type RecordRow } from "@/components/fitness/chronique/RecordRows";
import { WeekDays } from "@/components/fitness/chronique/WeekDays";
import { WeekScrubber } from "@/components/fitness/chronique/WeekScrubber";
import { ClassRow } from "@/components/profile/ClassRow";
import { SOFT_TEXT } from "@/components/shared/noteStyles";
import { Row, Rows } from "@/components/shared/Rows";
import { Skeleton } from "@/components/ui/skeleton";
import { WeekShare } from "@/components/week/WeekShare";
import type { TrainingSession } from "@/hooks/use-fitness";
import { useWeekBook } from "@/hooks/useWeekBook";
import { addDaysYMD } from "@/lib/dates";
import type { MuscleFamilyId } from "@/lib/fitness/chronicles";
import type { ChroniquesRouting } from "@/lib/fitness/chroniquesRouting";
import { shortTonnage } from "@/lib/fitness/strength";
import {
  buildWeekBoard,
  resolveWeek,
  type BoardDay,
  type OverallBoard,
  type WeekBoard,
} from "@/lib/fitness/weekBoard";
import { describeMinutes, isoWeekNumber } from "@/lib/fitness/weeklyReport";
import { cn } from "@/lib/utils";
import type { ExerciseStats } from "@/utils/fitness/exercise-stats";

const plural = (count: number, one: string) =>
  `${count.toLocaleString("fr-FR")} ${one}${count > 1 ? "s" : ""}`;

/** « juin », avec l'année quand ce n'est plus celle d'aujourd'hui. */
const monthName = (date: string, today: string) =>
  new Date(`${date}T12:00:00`).toLocaleDateString("fr-FR", {
    month: "long",
    ...(date.slice(0, 4) !== today.slice(0, 4) && { year: "numeric" }),
  });

function weekFacts({ report, plan, isCurrent, weekStart }: WeekBoard): BigFact[] {
  if (!report) return [];
  const delta = report.volumeDeltaPercent;
  const facts: BigFact[] = [
    ...(report.volumeKg > 0 ? [{ value: shortTonnage(report.volumeKg), label: "soulevées" }] : []),
    { value: String(report.sets), label: report.sets > 1 ? "séries" : "série" },
    ...(report.minutes !== null
      ? [{ value: describeMinutes(report.minutes), label: "à la salle" }]
      : []),
  ];
  // Une semaine en cours ne se compare pas à une semaine entière : elle dit où elle en est.
  if (isCurrent) {
    facts.push(
      plan
        ? { value: `${plan.done}/${plan.planned}`, label: "prévues faites" }
        : { value: String(report.sessions), label: report.sessions > 1 ? "séances" : "séance" },
    );
  } else if (delta !== null) {
    facts.push({
      value: `${delta > 0 ? "+" : delta < 0 ? "−" : ""}${Math.abs(delta)} %`,
      label: `vs semaine ${isoWeekNumber(addDaysYMD(weekStart, -7))}`,
      ...(delta > 0 && { tone: "good" as const }),
    });
  } else {
    facts.push({
      value: String(report.sessions),
      label: report.sessions > 1 ? "séances" : "séance",
    });
  }
  return facts;
}

const overallFacts = ({ progress, sets }: OverallBoard<unknown>): BigFact[] => [
  { value: shortTonnage(progress.tonnageKg), label: "soulevées" },
  { value: sets.toLocaleString("fr-FR"), label: "séries" },
  { value: `${Math.round(progress.minutes / 60)} h`, label: "à la salle" },
  { value: String(progress.records), label: progress.records > 1 ? "records" : "record" },
];

/**
 * LES CHRONIQUES — « La semaine en grand » (choix de Nathan sur maquette, 29/12/2026). Une barre par
 * semaine ; la semaine touchée s'ouvre en entier : le corps allumé, les chiffres, les jours, les
 * records. Remplace Les Légendes, La Forge, Progression, « Tes semaines » et la page d'une semaine.
 *
 * Purement présentationnel : les règles sont dans `lib/fitness/weekBoard.ts`, la semaine choisie dans
 * l'URL (`lib/fitness/chroniquesRouting.ts`).
 */
export function ChroniquesPage({
  routing,
  stats,
  onOpenCatalog,
}: {
  routing: ChroniquesRouting;
  stats: ExerciseStats;
  onOpenCatalog: () => void;
}) {
  const { isLoading, book } = useWeekBook();
  const weekStart = resolveWeek(book, routing.week);
  const board = useMemo(() => buildWeekBoard(book, weekStart), [book, weekStart]);
  const { bars, overall, today } = book;
  const { progress } = overall;

  const [familyId, setFamilyId] = useState<MuscleFamilyId | null>(null);
  const [day, setDay] = useState<BoardDay | null>(null);
  const [record, setRecord] = useState<RecordRow | null>(null);

  const isOverall = routing.overall && progress.startDate !== null;
  const position = bars.findIndex((bar) => bar.weekStart === weekStart);
  const currentWeek = bars.at(-1)!.weekStart;
  const since = progress.startDate ? `Depuis ${monthName(progress.startDate, today)}` : "";
  const families = isOverall ? overall.families : board.families;

  const openSession = (id: string) => {
    setDay(null);
    routing.onSessionOpen(id, "push");
  };
  const openDay = (opened: BoardDay) =>
    opened.sessions.length === 1 ? openSession(opened.sessions[0].id) : setDay(opened);

  if (isLoading) {
    return (
      <section className="flex flex-col gap-5">
        <SeancesStageSwitch active="chroniques" />
        <Skeleton className="h-[560px] w-full rounded-3xl" aria-busy="true" />
      </section>
    );
  }

  return (
    <section className="flex flex-col">
      <SeancesStageSwitch active="chroniques" />

      {progress.startDate === null ? (
        <p className={`mt-8 text-center ${SOFT_TEXT}`}>
          Ta première séance terminée ouvrira tes Chroniques.
        </p>
      ) : (
        <>
          <WeekScrubber
            bars={bars}
            selected={isOverall ? null : weekStart}
            currentWeek={currentWeek}
            maxWeekKg={book.maxWeekKg}
            onSelect={routing.onWeekChange}
          />

          <header className="mt-3 flex items-center">
            <Step
              label="Semaine précédente"
              hidden={isOverall}
              target={bars[position - 1]?.weekStart}
              onStep={routing.onWeekChange}
            >
              <ChevronLeft aria-hidden className="h-[22px] w-[22px]" />
            </Step>
            <h1
              aria-live="polite"
              className="min-w-0 flex-1 text-center font-card text-[clamp(44px,14.4vw,58px)] font-black leading-[0.95]"
            >
              {isOverall ? since : `Semaine ${board.number}`}
            </h1>
            <Step
              label="Semaine suivante"
              hidden={isOverall}
              target={bars[position + 1]?.weekStart}
              onStep={routing.onWeekChange}
            >
              <ChevronRight aria-hidden className="h-[22px] w-[22px]" />
            </Step>
          </header>
          <p className="mt-2 text-center text-[14px] leading-5 text-[#c3c3cf]">
            {isOverall
              ? `${plural(overall.trainedWeeks, "semaine")} à la salle, ${plural(progress.sessions, "séance")}`
              : board.range}
          </p>

          <div role="group" aria-label="Période" className="mt-3.5 flex justify-center gap-1.5">
            <Period active={!isOverall} onChoose={() => routing.onOverallChange(false)}>
              {board.isCurrent ? "Cette semaine" : "La semaine"}
            </Period>
            <Period active={isOverall} onChoose={() => routing.onOverallChange(true)}>
              {since}
            </Period>
          </div>

          <FamilyBoard families={families} onFamily={setFamilyId} />

          {isOverall ? (
            <BigFacts facts={overallFacts(overall)} />
          ) : (
            <Week board={board} maxDayKg={book.maxDayKg} onDay={openDay} onRecord={setRecord} />
          )}
        </>
      )}

      <div className="mt-7">
        <Rows>
          {!isOverall && board.report && (
            <WeekShare report={board.report} families={board.families} />
          )}
          {isOverall && <ClassRow workouts={allSessions(book.sessionsByWeek)} />}
          <Row
            icon={TrendingUp}
            title="Progrès"
            detail={
              progress.sessions > 0
                ? `${plural(progress.sessions, "séance")}, ${plural(progress.records, "record")}`
                : undefined
            }
            link={{ to: "/progression" }}
          />
          <Row
            icon={BookOpen}
            title="Tous les exercices"
            detail="Le catalogue de musculation"
            onClick={onOpenCatalog}
          />
        </Rows>
      </div>

      <FamilySheet
        family={families.find((family) => family.id === familyId) ?? null}
        sessions={
          isOverall ? allSessions(book.sessionsByWeek) : (book.sessionsByWeek.get(weekStart) ?? [])
        }
        overall={isOverall}
        period={isOverall ? since.toLocaleLowerCase("fr-FR") : `du ${board.range}`}
        stats={stats}
        onClose={() => setFamilyId(null)}
      />
      <DaySheet day={day} onOpenSession={openSession} onClose={() => setDay(null)} />
      {record && (
        <ExerciseSheet
          exerciseName={stats.nameByKey.get(record.key) ?? record.name}
          exerciseKey={record.key}
          stats={stats}
          onClose={() => setRecord(null)}
        />
      )}
    </section>
  );
}

const allSessions = (sessionsByWeek: ReadonlyMap<string, TrainingSession[]>) =>
  [...sessionsByWeek.values()].flat();

function Week({
  board,
  maxDayKg,
  onDay,
  onRecord,
}: {
  board: WeekBoard;
  maxDayKg: number;
  onDay: (day: BoardDay) => void;
  onRecord: (record: RecordRow) => void;
}) {
  const { report, days, isCurrent } = board;
  const isEmpty = days.every((day) => day.sessions.length === 0);
  const records = report?.records ?? [];
  return (
    <>
      {report ? (
        <BigFacts facts={weekFacts(board)} />
      ) : (
        <p className="mt-4 border-y border-white/[0.08] py-4 text-center text-[14px] text-[#c3c3cf]">
          {isEmpty
            ? isCurrent
              ? "Rien pour l'instant cette semaine."
              : "Pas de séance cette semaine-là."
            : isCurrent
              ? "Pas encore de musculation cette semaine."
              : "Pas de musculation cette semaine-là."}
        </p>
      )}
      {!isEmpty && <WeekDays days={days} maxDayKg={maxDayKg} onOpen={onDay} />}
      {records.length > 0 && (
        <section aria-labelledby="records-battus" className="mt-7">
          <h2 id="records-battus" className="mb-2 text-[19px] font-extrabold tracking-tight">
            {plural(records.length, "record")} battu{records.length > 1 ? "s" : ""}
          </h2>
          <RecordRows records={records} onOpen={onRecord} />
        </section>
      )}
    </>
  );
}

function Step({
  label,
  hidden,
  target,
  onStep,
  children,
}: {
  label: string;
  hidden: boolean;
  target: string | undefined;
  onStep: (weekStart: string) => void;
  children: React.ReactNode;
}) {
  return (
    <button
      type="button"
      aria-label={label}
      disabled={!target}
      onClick={() => target && onStep(target)}
      className={cn(
        "flex h-11 w-11 shrink-0 items-center justify-center rounded-full bg-white/[0.11] active:scale-95 disabled:opacity-30",
        hidden && "invisible",
      )}
    >
      {children}
    </button>
  );
}

function Period({
  active,
  onChoose,
  children,
}: {
  active: boolean;
  onChoose: () => void;
  children: React.ReactNode;
}) {
  return (
    <button
      type="button"
      aria-pressed={active}
      onClick={onChoose}
      className={cn(
        "relative h-[34px] rounded-xl px-[15px] text-[13px] font-semibold after:absolute after:-inset-y-[5px] after:inset-x-0",
        active ? "bg-white/[0.11] text-foreground" : "text-[#a3a3b3]",
      )}
    >
      {children}
    </button>
  );
}
