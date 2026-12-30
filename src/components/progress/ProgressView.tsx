import { useMemo, useState, type ReactNode } from "react";
import { Link } from "@tanstack/react-router";
import { ChevronDown, ChevronRight } from "lucide-react";
import { PaliersSection } from "@/components/progress/PaliersSection";
import { SheetSection } from "@/components/progress/SheetSection";
import { KICKER, NOTE_CARD, PLAIN_CARD, SOFT_TEXT } from "@/components/shared/noteStyles";
import { Skeleton } from "@/components/ui/skeleton";
import { useTrainingHistory, type TrainingSession } from "@/hooks/use-fitness";
import { usePlayerCard } from "@/hooks/usePlayerCard";
import { computeForgotten } from "@/lib/fitness/chronicles";
import {
  buildProgress,
  sessionsSinceStart,
  type Progress,
  type ProgressMonth,
} from "@/lib/fitness/progress";
import {
  PLAYER_GROUP_NAMES,
  missingForPalier,
  type PlayerCardModel,
  type PlayerGroup,
  type StalledExercise,
} from "@/lib/fitness/rpg/playerCard";
import { shortTonnage, workoutTonnage } from "@/lib/fitness/strength";
import { cn } from "@/lib/utils";

const GROUPS: readonly PlayerGroup[] = ["pec", "dos", "epaules", "bras", "jambes", "abdos"];
const plural = (count: number, word: string) => `${count} ${word}${count > 1 ? "s" : ""}`;
const longDate = (ymd: string) =>
  new Date(`${ymd}T12:00:00`).toLocaleDateString("fr-FR", { day: "numeric", month: "long" });

/**
 * PROGRÈS — la seule page qui dit où tu en es (choix de Nathan sur maquette, 25/12/2026). Elle
 * remplace la fiche, la progression, la chronologie et les liens vers les bilans : les totaux depuis
 * le départ, les muscles sur 30 jours avec une consigne, les mois ; le reste se déplie dessous. Les
 * semaines, elles, sont dans les Chroniques.
 */
export function ProgressView({ title }: { title: ReactNode }) {
  const { data, isLoading } = useTrainingHistory();
  const { card } = usePlayerCard();
  const progress = useMemo(() => buildProgress(sessionsSinceStart(data ?? [])), [data]);

  if (isLoading) return <Skeleton className="h-[480px] w-full rounded-3xl" aria-busy="true" />;

  return (
    <div className="flex flex-col gap-3.5">
      <header className="flex items-end justify-between gap-3">
        {title}
        {progress.startDate && (
          <p className={`pb-1 ${SOFT_TEXT}`}>depuis le {longDate(progress.startDate)}</p>
        )}
      </header>

      {progress.sessions === 0 ? (
        <p className={`${PLAIN_CARD} ${SOFT_TEXT}`}>
          Ta première séance terminée fera démarrer tes compteurs.
        </p>
      ) : (
        <>
          <section
            aria-label="Totaux"
            className={`${NOTE_CARD} grid grid-cols-3 gap-1.5 text-center`}
          >
            <Total value={progress.sessions.toLocaleString("fr-FR")} label="séances" />
            <Total value={shortTonnage(progress.tonnageKg)} label="soulevées" />
            <Total
              value={progress.records.toLocaleString("fr-FR")}
              label="records"
              className="text-primary-glow"
            />
          </section>
          {card && <Muscles card={card} />}
          <Months progress={progress} />
        </>
      )}

      <Fold title="Exercices à relancer" detail="Bloqués à la même marque, ou oubliés">
        <ToRevive sessions={data ?? []} stalled={card?.stalled ?? []} />
      </Fold>
      {card?.startDate && (
        <Fold title="Tes paliers" detail="Ce qu'il manque à chaque muscle">
          <PaliersSection card={card} groups={GROUPS} />
        </Fold>
      )}
      <Fold title="Ta fiche" detail="Attributs, radar, courbe, rapport de l'entraîneur">
        <SheetSection minutes={progress.minutes} untimed={progress.untimed} />
      </Fold>
    </div>
  );
}

function Total({ value, label, className }: { value: string; label: string; className?: string }) {
  return (
    <div className="min-w-0">
      <p
        className={cn(
          "whitespace-nowrap text-[29px] font-extrabold leading-none tracking-tight tabular-nums",
          className,
        )}
      >
        {value}
      </p>
      <p className={`mt-1 ${SOFT_TEXT}`}>{label}</p>
    </div>
  );
}

function Muscles({ card }: { card: PlayerCardModel }) {
  return (
    <section aria-label="Par muscle, sur 30 jours" className={PLAIN_CARD}>
      <p className={KICKER}>Par muscle, sur 30 jours</p>
      <dl className="mt-2 grid grid-cols-2 gap-x-5">
        {GROUPS.map((group) => {
          const { value, value30 } = card.stats[group];
          const gain = value - value30;
          return (
            <div key={group} className="flex items-center justify-between py-[7px]">
              <dt className="text-sm">{PLAYER_GROUP_NAMES[group]}</dt>
              <dd className="text-[15px] font-extrabold tabular-nums">
                {value}{" "}
                <span
                  className={cn(
                    "text-[12.5px] font-bold",
                    gain > 0 ? "text-emerald-400" : "text-[#a9a9b8]",
                  )}
                >
                  {gain > 0 ? `+${gain}` : "="}
                </span>
              </dd>
            </div>
          );
        })}
      </dl>
      <Advice card={card} />
    </section>
  );
}

/** Espace insécable : « 70 kg » ne se coupe pas en fin de ligne. */
const kg = (weight: number) =>
  `${weight.toLocaleString("fr-FR", { maximumFractionDigits: 1 })}\u00a0kg`;

/** « 26 séances à 70 kg × 10. » */
const stalledFact = ({ count, best }: StalledExercise) =>
  best.weight === null
    ? `${count} séances à ${plural(best.reps, "répétition")}.`
    : `${count} séances à ${kg(best.weight)} × ${best.reps}.`;

/** « Essaie 11 répétitions à 70 kg. » : la même consigne partout où l'exercice est cité. */
const stalledAdvice = ({ target }: StalledExercise) =>
  `Essaie ${plural(target.reps, "répétition")}${target.weight === null ? "" : ` à ${kg(target.weight)}`}.`;

/** Une seule consigne : débloquer l'exercice qui stagne le plus, sinon le muscle arrêté au palier. */
function Advice({ card }: { card: PlayerCardModel }) {
  const [stalled] = card.stalled;
  const waiting = GROUPS.map((group) => card.stats[group]).find((stat) => stat.locked);
  if (!stalled && !waiting?.palier) return null;
  return (
    <p className={`mt-2.5 border-t border-white/[0.09] pt-2.5 ${SOFT_TEXT}`}>
      {stalled ? (
        <>
          <b className="text-foreground">
            {stalled.exerciseName} : {stalledFact(stalled)}
          </b>{" "}
          {stalledAdvice(stalled)}
        </>
      ) : (
        <>
          <b className="text-foreground">{PLAYER_GROUP_NAMES[waiting!.group]} au palier :</b>{" "}
          {missingForPalier(waiting!.palier!)}.
        </>
      )}
    </p>
  );
}

function Months({ progress }: { progress: Progress<TrainingSession> }) {
  const [openMonth, setOpenMonth] = useState<string | null>(null);
  const busiest = Math.max(...progress.months.map((month) => month.sessions.length));
  return (
    <section aria-label="Mois par mois" className={PLAIN_CARD}>
      <p className={KICKER}>Mois par mois</p>
      {progress.months.map((month) => {
        const open = openMonth === month.key;
        return (
          <div key={month.key}>
            <button
              type="button"
              aria-expanded={open}
              onClick={() => setOpenMonth(open ? null : month.key)}
              className="block min-h-[46px] w-full pt-2.5 text-left active:opacity-80"
            >
              <span className="flex items-center justify-between gap-2 text-[13.5px]">
                <span className="flex min-w-0 items-center gap-1 font-bold">
                  <span className="truncate">{month.label}</span>
                  <ChevronDown
                    aria-hidden
                    className={cn(
                      "h-3.5 w-3.5 shrink-0 text-[#a9a9b8] transition-transform",
                      open && "rotate-180",
                    )}
                  />
                </span>
                <MonthFacts month={month} />
              </span>
              <span className="mt-1.5 block h-[5px] overflow-hidden rounded-full bg-white/[0.07]">
                <span
                  className="block h-full rounded-full bg-[linear-gradient(90deg,var(--primary),var(--primary-glow))]"
                  style={{ width: `${Math.round((month.sessions.length / busiest) * 100)}%` }}
                />
              </span>
            </button>
            {open && (
              <ul className="mb-2 mt-2 divide-y divide-white/[0.07]">
                {month.sessions.map((session) => (
                  <li key={session.id}>
                    <SessionRow
                      session={session}
                      records={progress.recordsBySession.get(session.id) ?? 0}
                    />
                  </li>
                ))}
              </ul>
            )}
          </div>
        );
      })}
    </section>
  );
}

function MonthFacts({ month }: { month: ProgressMonth<TrainingSession> }) {
  return (
    <span className="shrink-0 whitespace-nowrap text-[13px] text-[#c3c3cf]">
      {plural(month.sessions.length, "séance")} · {shortTonnage(month.tonnageKg)} ·{" "}
      <b className={month.records > 0 ? "text-primary-glow" : "text-[#a9a9b8]"}>
        {plural(month.records, "record")}
      </b>
    </span>
  );
}

function SessionRow({ session, records }: { session: TrainingSession; records: number }) {
  const tonnage = workoutTonnage(session.exercises ?? []);
  const facts = [
    tonnage > 0 ? shortTonnage(tonnage) : null,
    records > 0 ? plural(records, "record") : null,
  ].filter(Boolean);
  const day = new Date(`${session.date}T12:00:00`).toLocaleDateString("fr-FR", {
    weekday: "short",
    day: "numeric",
  });
  return (
    <Link
      to="/chroniques"
      search={{ seance: session.id }}
      className="flex min-h-[44px] items-center gap-2 py-1.5 text-[13px]"
    >
      <span className="w-[58px] shrink-0 text-[#a9a9b8]">{day}</span>
      <span className="min-w-0 flex-1 truncate font-semibold">
        {session.name.trim() || "Séance"}
      </span>
      <span className="shrink-0 text-[#c3c3cf]">{facts.join(" · ")}</span>
      <ChevronRight aria-hidden className="h-3.5 w-3.5 shrink-0 text-[#a9a9b8]" />
    </Link>
  );
}

/** Au-delà, une liste de reproches ne se lit plus. */
const SHOWN_STALLED = 5;

function ToRevive({
  sessions,
  stalled,
}: {
  sessions: TrainingSession[];
  stalled: readonly StalledExercise[];
}) {
  const forgotten = useMemo(() => computeForgotten(sessions), [sessions]);
  if (forgotten.length === 0 && stalled.length === 0) {
    return <p className={SOFT_TEXT}>Rien à signaler : aucun exercice oublié ni bloqué.</p>;
  }
  return (
    <ul className="divide-y divide-white/[0.07]">
      {stalled.slice(0, SHOWN_STALLED).map((exercise) => (
        <li key={`bloque-${exercise.key}`} className="py-2.5">
          <p className="text-sm font-bold">{exercise.exerciseName}</p>
          <p className={SOFT_TEXT}>
            {stalledFact(exercise)} {stalledAdvice(exercise)}
          </p>
        </li>
      ))}
      {forgotten.map((exercise) => (
        <li key={`oublie-${exercise.key}`} className="py-2.5">
          <p className="text-sm font-bold">{exercise.name}</p>
          <p className={SOFT_TEXT}>
            Pas fait depuis {exercise.daysSince} jours
            {exercise.impact[0] ? ` · ${exercise.impact[0]}` : ""}
          </p>
        </li>
      ))}
    </ul>
  );
}

function Fold({ title, detail, children }: { title: string; detail: string; children: ReactNode }) {
  const [open, setOpen] = useState(false);
  return (
    <section className={cn(PLAIN_CARD, "py-0")}>
      <button
        type="button"
        aria-expanded={open}
        onClick={() => setOpen(!open)}
        className="flex min-h-[60px] w-full items-center gap-3 text-left"
      >
        <span className="min-w-0 flex-1">
          <span className="block text-sm font-bold">{title}</span>
          <span className="block text-xs text-[#a9a9b8]">{detail}</span>
        </span>
        <ChevronDown
          aria-hidden
          className={cn(
            "h-4 w-4 shrink-0 text-[#a9a9b8] transition-transform",
            open && "rotate-180",
          )}
        />
      </button>
      {open && <div className="pb-4 pt-1">{children}</div>}
    </section>
  );
}
