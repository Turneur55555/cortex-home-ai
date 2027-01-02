import { useEffect, useState } from "react";
import { Link } from "@tanstack/react-router";
import {
  AlertTriangle,
  Clock,
  FileText,
  History,
  HeartPulse,
  Pill,
  Plus,
  Ruler,
  Scale,
  Settings,
  Target,
} from "lucide-react";
import { ActivitySheet } from "@/components/corps/ActivitySheet";
import { longDate, monthLong, shortDate } from "@/components/corps/chartAxis";
import { CheckIn } from "@/components/corps/CheckIn";
import { CompositionSheet } from "@/components/corps/CompositionSheet";
import { EnergyCard } from "@/components/corps/EnergyCard";
import { GoalDoubtNote } from "@/components/corps/GoalDoubtNote";
import { GoalSheet } from "@/components/corps/GoalSheet";
import { MealJournalSheet } from "@/components/corps/MealJournalSheet";
import { MeasureSheet } from "@/components/corps/MeasureSheet";
import { MeasuresHistorySheet } from "@/components/corps/MeasuresHistorySheet";
import { ScansSheet } from "@/components/corps/ScansSheet";
import { SevenDaysCard } from "@/components/corps/SevenDaysCard";
import { Statue } from "@/components/corps/Statue";
import { SupplementSheet } from "@/components/corps/SupplementSheet";
import { YearSection } from "@/components/corps/YearSection";
import { BodyMeasurementSheet } from "@/components/fitness/BodyMeasurementSheet";
import { MetabolicProfileSheet } from "@/components/fitness/MetabolicProfileSheet";
import { DragSheet } from "@/components/shared/DragSheet";
import { MAIN_BUTTON, SOFT_BUTTON, SOFT_TEXT } from "@/components/shared/noteStyles";
import { Row, Rows } from "@/components/shared/Rows";
import { Skeleton } from "@/components/ui/skeleton";
import { useDocuments, wasNeverAnalyzed } from "@/hooks/use-documents";
import { useCorps, type Corps } from "@/hooks/useCorps";
import { useSyncAttentionIndicator } from "@/hooks/useSyncAttentionIndicator";
import { detectPlateau } from "@/lib/fitness/body";
import { isStale } from "@/lib/fitness/bodyBoard";
import type { MeasureField } from "@/lib/fitness/bodyMeasures";
import type { CorpsDoor } from "@/lib/fitness/corpsSearch";
import { daysBetweenYMD } from "@/lib/fitness/todayCard";
import { formatWeightKg } from "@/lib/fitness/weightLog";
import { describeSyncAttention } from "@/lib/offline/syncQueueSummary";
import { cn } from "@/lib/utils";

/** Ce qui est ouvert au-dessus de la page. Une feuille à la fois. */
type Panel =
  | {
      name:
        | "menu"
        | "point"
        | "goal"
        | "fat"
        | "activity"
        | "history"
        | "meals"
        | "measures"
        | "profile"
        | "scans";
    }
  | { name: "measure"; field: MeasureField }
  | { name: "supplement"; id: string | null };

const DOORS: Record<Exclude<CorpsDoor, "complements">, Panel> = {
  poids: { name: "measure", field: "weight" },
  point: { name: "point" },
  objectif: { name: "goal" },
  mesures: { name: "history" },
  scans: { name: "scans" },
};

/** Le mètre se ressort toutes les deux semaines ; avant, « Faire le point » s'efface. */
const FRESH_POINT_DAYS = 14;

/**
 * CORPS — « Sur la balance » (choix de Nathan sur maquette, 29/12/2026). Une seule page remplace Profil,
 * Objectif, Mesures, Santé et Compléments : le corps et ses mesures, l'année, l'énergie, la semaine.
 */
export function CorpsPage({
  door,
  onDoorClosed,
}: {
  /** Ce qu'un lien demande d'ouvrir (`?ouvre=`). */
  door: CorpsDoor | undefined;
  onDoorClosed: () => void;
}) {
  const corps = useCorps();
  const { facts, today, tape, lastWeighIn, rows, failed, goalDoubt } = corps;
  const attention = describeSyncAttention(useSyncAttentionIndicator());
  const toRetry = (useDocuments().data ?? []).filter(wasNeverAnalyzed).length;
  const [panel, setPanel] = useState<Panel | null>(
    door && door !== "complements" ? DOORS[door] : null,
  );
  const close = () => {
    setPanel(null);
    if (door) onDoorClosed();
  };
  const open = (name: Exclude<Panel["name"], "measure" | "supplement">) => () => setPanel({ name });
  const openMeasure = (field: MeasureField) => setPanel({ name: "measure", field });

  const isLoading = facts.loading.body;
  useEffect(() => {
    if (door === "complements" && !isLoading) {
      document.getElementById("habitudes")?.scrollIntoView({ block: "start" });
    }
  }, [door, isLoading]);

  const isPointFresh = tape.date !== null && daysBetweenYMD(tape.date, today) < FRESH_POINT_DAYS;

  return (
    <main className="flex flex-1 flex-col px-5 pb-6 pt-[max(1.75rem,calc(env(safe-area-inset-top)+0.75rem))]">
      <header className="flex items-center gap-2.5">
        <h1 className="flex-1 text-[28px] font-extrabold leading-tight tracking-tight">Corps</h1>
        <button type="button" aria-label="Ajouter" onClick={open("menu")} className={ICON_BUTTON}>
          <Plus aria-hidden className="h-[21px] w-[21px]" />
        </button>
        <Link to="/reglages" aria-label="Réglages" className={ICON_BUTTON}>
          <Settings aria-hidden className="h-5 w-5" />
          {attention && (
            <span
              aria-hidden
              className="absolute right-2 top-2 h-2 w-2 rounded-full bg-destructive"
            />
          )}
        </Link>
      </header>

      {attention && (
        <div className="mt-3">
          <Rows>
            <Row icon={AlertTriangle} title={attention} danger link={{ to: "/reglages" }} />
          </Rows>
        </div>
      )}

      {isLoading ? (
        <Skeleton className="mt-6 h-[560px] w-full rounded-3xl" aria-busy="true" />
      ) : failed ? (
        <p className={`py-16 text-center ${SOFT_TEXT}`}>
          Tes mesures ne se chargent pas. Vérifie ta connexion.
        </p>
      ) : (
        <>
          <TapeDate corps={corps} />
          <Statue
            tape={tape}
            lastWeighIn={lastWeighIn}
            today={today}
            onMeasure={openMeasure}
            onScans={open("scans")}
          />
          <Vitals
            corps={corps}
            onFat={open("fat")}
            onPulse={open("activity")}
            onMeasure={openMeasure}
          />
          <button
            type="button"
            onClick={open("point")}
            className={cn(
              isPointFresh ? SOFT_BUTTON : MAIN_BUTTON,
              "mt-4 h-[50px] w-full gap-2.5 text-[15px]",
            )}
          >
            <Ruler aria-hidden className="h-[19px] w-[19px]" />
            Faire le point, 5 minutes
          </button>

          <YearSection
            year={corps.year}
            targetWeightKg={facts.physicalGoal?.targetWeightKg ?? null}
            isPlateau={detectPlateau(rows, today)}
            today={today}
          />
          {facts.physicalGoal && goalDoubt && (
            <GoalDoubtNote goal={facts.physicalGoal} doubt={goalDoubt} />
          )}
          <EnergyCard corps={corps} onOpenGoal={open("goal")} onCompleteProfile={open("profile")} />
        </>
      )}
      <SevenDaysCard
        corps={corps}
        onOpenMeals={open("meals")}
        onOpenWeight={() => openMeasure("weight")}
        onOpenSupplement={(id) => setPanel({ name: "supplement", id })}
      />

      <div className="mt-3.5">
        <Rows>
          <Row
            icon={FileText}
            title="Mes analyses"
            detail="PDF ou photo"
            value={toRetry > 0 && `${toRetry} à relancer`}
            tone="attention"
            link={{ to: "/documents" }}
          />
          <Row
            icon={Target}
            title="Objectif et calories"
            detail="Poids visé, rythme, macros"
            onClick={open("goal")}
          />
          <Row
            icon={History}
            title="Toutes mes mesures"
            detail={`${corps.count} entrée${corps.count > 1 ? "s" : ""}`}
            onClick={open("history")}
          />
        </Rows>
      </div>

      <AddMenu
        open={panel?.name === "menu"}
        onClose={close}
        onWeigh={() => openMeasure("weight")}
        onMeasures={open("measures")}
        onPulse={open("activity")}
        onSupplement={() => setPanel({ name: "supplement", id: null })}
      />
      <MeasureSheet
        field={panel?.name === "measure" ? panel.field : null}
        rows={rows}
        today={today}
        onChange={openMeasure}
        onHistory={open("history")}
        onClose={close}
      />
      <CompositionSheet
        open={panel?.name === "fat"}
        corps={corps}
        onHistory={open("history")}
        onClose={close}
      />
      <ActivitySheet open={panel?.name === "activity"} facts={facts} onClose={close} />
      <GoalSheet open={panel?.name === "goal"} corps={corps} onClose={close} />
      <MeasuresHistorySheet open={panel?.name === "history"} rows={rows} onClose={close} />
      <ScansSheet open={panel?.name === "scans"} onClose={close} />
      <SupplementSheet
        target={panel?.name === "supplement" ? { id: panel.id } : undefined}
        onClose={close}
      />
      <MealJournalSheet
        open={panel?.name === "meals"}
        since={facts.physicalGoal?.startedAt ?? null}
        onClose={close}
      />
      {panel?.name === "measures" && <BodyMeasurementSheet onClose={close} />}
      {panel?.name === "profile" && (
        <MetabolicProfileSheet current={facts.profile} onClose={close} />
      )}
      {panel?.name === "point" && !isLoading && <CheckIn corps={corps} onClose={close} />}
    </main>
  );
}

const ICON_BUTTON =
  "relative flex h-11 w-11 shrink-0 items-center justify-center rounded-2xl bg-white/[0.11] active:scale-95";

/** « Mesures du 1er août, écarts depuis juin » : de quand date ce que montre le corps. */
function TapeDate({ corps: { tape, today } }: { corps: Corps }) {
  if (tape.date === null) {
    return (
      <p className="mt-0.5 text-[13px] text-[#c3c3cf]">
        Sors ton mètre : tes mesures s'afficheront ici.
      </p>
    );
  }
  return (
    <p
      className={cn(
        "mt-0.5 flex items-center gap-1.5 text-[13px] font-semibold",
        isStale(tape.date, today) ? "text-warning" : "text-[#c3c3cf]",
      )}
    >
      <Clock aria-hidden className="h-3.5 w-3.5" />
      Mesures du {longDate(tape.date)}
      {tape.since && `, écarts depuis ${monthLong(tape.since)}`}
    </p>
  );
}

/** Gras, muscle, pouls : le chiffre, et de quand il date. */
function Vitals({
  corps: { bodyFat, muscle, facts, today },
  onFat,
  onPulse,
  onMeasure,
}: {
  corps: Corps;
  onFat: () => void;
  onPulse: () => void;
  onMeasure: (field: MeasureField) => void;
}) {
  const pulse = facts.activity.latest?.restingHr;
  const vitals = [
    {
      name: "gras",
      value: bodyFat && `${formatWeightKg(bodyFat.value)} %`,
      date: bodyFat?.date,
      onOpen: onFat,
    },
    {
      name: "muscle",
      value: muscle && `${formatWeightKg(muscle.value)} kg`,
      date: muscle?.date,
      onOpen: () => onMeasure("muscle_mass"),
    },
    {
      name: "pouls",
      // Une espace le temps de la lecture : « ? » voudrait dire « jamais noté ».
      value: pulse ? `${pulse.value} bpm` : facts.loading.activity ? "\u00a0" : null,
      date: pulse && facts.activity.latest?.date,
      onOpen: onPulse,
    },
  ];
  return (
    <ul className="mt-1 grid grid-cols-3">
      {vitals.map(({ name, value, date, onOpen }, index) => (
        <li key={name} className={cn(index > 0 && "border-l border-white/[0.08]")}>
          <button
            type="button"
            onClick={onOpen}
            className="flex min-h-[48px] w-full flex-col items-center justify-center active:opacity-70"
          >
            <span className="font-card text-[25px] font-extrabold leading-[0.95]">
              {value ?? "?"}
            </span>
            <span
              className={cn(
                "mt-1 text-[12.5px] leading-tight",
                date && isStale(date, today) ? "text-warning" : "text-[#a3a3b3]",
              )}
            >
              {name}
              {date && `, ${shortDate(date)}`}
            </span>
          </button>
        </li>
      ))}
    </ul>
  );
}

/** « + » : tout ce qui se note depuis Corps. */
function AddMenu({
  open,
  onClose,
  onWeigh,
  onMeasures,
  onPulse,
  onSupplement,
}: {
  open: boolean;
  onClose: () => void;
  onWeigh: () => void;
  onMeasures: () => void;
  onPulse: () => void;
  onSupplement: () => void;
}) {
  return (
    <DragSheet open={open} title="Noter" onClose={onClose}>
      <div className="pb-4">
        <Rows>
          <Row icon={Scale} title="Mon poids" onClick={onWeigh} />
          <Row
            icon={Ruler}
            title="Des mesures à une autre date"
            detail="Celles du jour : « Faire le point »"
            onClick={onMeasures}
          />
          <Row icon={HeartPulse} title="Mon pouls ou mes pas" onClick={onPulse} />
          <Row icon={Pill} title="Un nouveau complément" onClick={onSupplement} />
          <Row
            icon={FileText}
            title="Une analyse"
            detail="PDF ou photo : les mesures se rangent seules"
            link={{ to: "/documents" }}
          />
        </Rows>
      </div>
    </DragSheet>
  );
}
