import { useRef, useState, type ReactNode } from "react";
import { Link } from "@tanstack/react-router";
import {
  AlertTriangle,
  ArrowLeft,
  Check,
  ChevronDown,
  ChevronRight,
  FileImage,
  FileText,
  Loader2,
  Plus,
  X,
} from "lucide-react";
import { toast } from "sonner";
import { longDate } from "@/components/corps/chartAxis";
import { ConfirmDialog } from "@/components/shared/ConfirmDialog";
import {
  MAIN_BUTTON,
  NOTE_CARD,
  PLAIN_CARD,
  SOFT_BUTTON,
  SOFT_TEXT,
} from "@/components/shared/noteStyles";
import { Skeleton } from "@/components/ui/skeleton";
import {
  AnalysisError,
  MODULE_LABELS,
  scanFigureCount,
  useAnalyzeDocument,
  useDeleteDocument,
  useDeposeDocument,
  useDocuments,
  useDocumentUrl,
  wasNeverAnalyzed,
  type DepositResult,
  type DocModule,
  type FitnessJournalEntry,
  type StoredDocument,
} from "@/hooks/use-documents";
import { useLogDoneWorkout } from "@/hooks/use-fitness";
import { localDateYMD } from "@/lib/dates";
import { performedSets } from "@/lib/fitness/performedSets";
import { isValidWorkoutDurationMinutes } from "@/lib/fitness/sessionDuration";
import { cn } from "@/lib/utils";

const ACCEPTED = "application/pdf,image/jpeg,image/jpg,image/png,image/webp,image/heic,image/heif";
const IMAGE = /\.(jpe?g|png|webp|heic|heif)$/i;

interface Report {
  fileName: string;
  result: DepositResult;
}

/**
 * « Mes analyses » : un PDF ou une photo, l'app lit et range. Choisir le fichier suffit, il part aussitôt ;
 * ce qui a été rangé s'affiche en tête.
 */
export function AnalysesPage() {
  const docs = useDocuments();
  const depose = useDeposeDocument();
  const analyze = useAnalyzeDocument();
  const picker = useRef<HTMLInputElement>(null);
  const [progress, setProgress] = useState<{ current: number; total: number } | null>(null);
  const [reports, setReports] = useState<Report[]>([]);

  const deposit = async (files: readonly File[]) => {
    for (const [index, file] of files.entries()) {
      setProgress({ current: index + 1, total: files.length });
      try {
        const result = await depose.mutateAsync(file);
        setReports((known) => [{ fileName: file.name, result }, ...known]);
      } catch (error) {
        // Le message est déjà à l'écran. Un fichier gardé (`AnalysisError`) se relance depuis la liste.
        if (!(error instanceof AnalysisError)) console.error(error);
      }
    }
    setProgress(null);
  };

  return (
    <main className="flex flex-1 flex-col gap-3.5 px-5 pb-6 pt-[max(1.75rem,calc(env(safe-area-inset-top)+0.75rem))]">
      <header>
        <div className="flex items-center gap-1">
          <Link
            to="/corps"
            aria-label="Retour à Corps"
            className="-ml-3 flex h-11 w-11 items-center justify-center text-[#c3c3cf]"
          >
            <ArrowLeft aria-hidden className="h-5 w-5" />
          </Link>
          <h1 className="text-[28px] font-extrabold leading-tight tracking-tight">Mes analyses</h1>
        </div>
        <p className={`mt-1 ${SOFT_TEXT}`}>
          Le PDF d'un bilan, la photo d'une feuille : l'app lit et range les chiffres à leur place.
        </p>
      </header>

      <input
        ref={picker}
        type="file"
        accept={ACCEPTED}
        multiple
        hidden
        onChange={(event) => {
          const files = [...(event.target.files ?? [])];
          // Vidé : le même fichier doit pouvoir être choisi de nouveau.
          event.target.value = "";
          if (files.length > 0) void deposit(files);
        }}
      />
      <button
        type="button"
        disabled={progress !== null}
        onClick={() => picker.current?.click()}
        className={cn(MAIN_BUTTON, "h-[50px] w-full gap-2.5 text-[15px]")}
      >
        {progress ? (
          <>
            <Loader2 aria-hidden className="h-[18px] w-[18px] animate-spin" />
            {progress.total > 1
              ? `Lecture du fichier ${progress.current} sur ${progress.total}`
              : "Lecture en cours, jusqu'à une minute"}
          </>
        ) : (
          <>
            <Plus aria-hidden className="h-[18px] w-[18px]" />
            Ajouter un fichier
          </>
        )}
      </button>

      {reports.map((report) => (
        <ReportCard
          key={`${report.fileName}-${report.result.analysis.summary}`}
          report={report}
          onDismiss={() => setReports((known) => known.filter((other) => other !== report))}
        />
      ))}

      {docs.isLoading ? (
        <Skeleton className="h-60 w-full rounded-3xl" aria-busy="true" />
      ) : docs.data === undefined ? (
        <p className={`py-10 text-center ${SOFT_TEXT}`}>
          Tes analyses ne se chargent pas. Vérifie ta connexion.
        </p>
      ) : docs.data.length === 0 ? (
        <p className={`py-10 text-center ${SOFT_TEXT}`}>
          Rien pour l'instant. PDF ou photo, 15 Mo au maximum.
        </p>
      ) : (
        <ul className={`${PLAIN_CARD} divide-y divide-white/[0.07] py-1`}>
          {docs.data.map((doc) => (
            <DocRow
              key={doc.id}
              doc={doc}
              isAnalyzing={analyze.isPending && analyze.variables?.id === doc.id}
              onAnalyze={() =>
                analyze.mutate(doc, {
                  onSuccess: (result) =>
                    setReports((known) => [{ fileName: doc.name, result }, ...known]),
                })
              }
            />
          ))}
        </ul>
      )}
    </main>
  );
}

// ── Ce qui vient d'être rangé ─────────────────────────────────────────────────

const STORED_IN: Record<string, string> = {
  body: "Mesures",
  nutrition: "Nutrition",
  supplements: "Compléments",
  fitness_template: "Modèles de séance",
};

/** « 9 chiffres ajoutés » pour les mesures d'une même journée, « 2 lignes ajoutées » ailleurs. */
function addedCount(name: string, written: ReadonlyArray<{ count?: unknown }>): string {
  if (written.length === 0) return "rien de nouveau";
  const figures = written.reduce((sum, { count }) => sum + Number(count ?? 0), 0);
  const [total, word] =
    name === "body" && figures > 0
      ? [figures, "chiffre ajouté"]
      : [written.length, "ligne ajoutée"];
  return `${total} ${total > 1 ? word.replace(/(\S+) (\S+)/, "$1s $2s") : word}`;
}

function ReportCard({
  report: { fileName, result },
  onDismiss,
}: {
  report: Report;
  onDismiss: () => void;
}) {
  const { analysis, report } = result;
  const figures = scanFigureCount(analysis);
  const stored = Object.entries(report).filter(([name, part]) => part && name !== "scan");
  const sessions = analysis.modules?.fitness_journal ?? [];
  return (
    <section aria-label={`Résultat de ${fileName}`} className={NOTE_CARD}>
      <div className="flex items-start justify-between gap-2">
        <h2 className="min-w-0 truncate pt-1 text-[15px] font-extrabold">{fileName}</h2>
        <button
          type="button"
          aria-label="Ranger ce résultat"
          onClick={onDismiss}
          className="-mr-2 -mt-2 flex h-11 w-11 shrink-0 items-center justify-center text-[#a9a9b8] active:scale-95"
        >
          <X aria-hidden className="h-4 w-4" />
        </button>
      </div>
      <p className="text-[14px] leading-[1.45]">{analysis.summary}</p>
      <Points items={analysis.key_insights} />
      <Points items={analysis.alerts} alert />
      {figures > 0 && (
        <Link
          to="/corps"
          search={{ ouvre: "scans" }}
          className={cn(
            SOFT_TEXT,
            "mt-2.5 flex min-h-[44px] items-center border-t border-white/[0.09] pt-2",
          )}
        >
          <span className="flex-1">
            <b className="text-foreground">Mes scans :</b> {figures} chiffres
          </span>
          <ChevronRight aria-hidden className="h-4 w-4 text-[#a9a9b8]" />
        </Link>
      )}
      {stored.map(([name, part]) => (
        <p key={name} className={`mt-2.5 border-t border-white/[0.09] pt-2.5 ${SOFT_TEXT}`}>
          <b className="text-foreground">{STORED_IN[name] ?? name} :</b>{" "}
          {addedCount(name, part.written)}
          {part.skipped.map((skipped, index) => (
            <span key={index} className="block">
              {String(skipped.reason)}
            </span>
          ))}
        </p>
      ))}
      {sessions.map((session, index) => (
        <FoundSession key={index} session={session} />
      ))}
      {stored.length === 0 && sessions.length === 0 && (
        <p className={`mt-2.5 ${SOFT_TEXT}`}>
          Aucun chiffre à ranger : le fichier est gardé dans la liste.
        </p>
      )}
    </section>
  );
}

/** Une séance lue dans le fichier : jamais ajoutée sans ton accord. */
function FoundSession({ session }: { session: FitnessJournalEntry }) {
  const add = useLogDoneWorkout();
  const exercises = session.exercises ?? [];
  const minutes = session.duration_minutes ?? null;
  const save = () =>
    add.mutate(
      {
        name: session.name,
        date: session.date ?? localDateYMD(),
        durationMinutes:
          minutes !== null && isValidWorkoutDurationMinutes(minutes) ? minutes : null,
        notes: session.notes,
        exercises: exercises.map((exercise) => ({
          name: exercise.name,
          imagePath: null,
          exerciseReferenceId: null,
          sets: performedSets(exercise),
        })),
      },
      { onSuccess: () => toast.success("Séance ajoutée à tes Chroniques") },
    );
  return (
    <div className="mt-2.5 flex items-center gap-3 border-t border-white/[0.09] pt-2.5">
      <p className="min-w-0 flex-1">
        <span className="block truncate text-[14px] font-bold">{session.name}</span>
        <span className="block text-[12.5px] text-[#a3a3b3]">
          {session.date && `${longDate(session.date)}, `}
          {exercises.length} exercice{exercises.length > 1 ? "s" : ""}
        </span>
      </p>
      {add.isSuccess ? (
        <span className="flex items-center gap-1.5 text-[13px] font-bold text-emerald-400">
          <Check aria-hidden className="h-4 w-4" />
          Ajoutée
        </span>
      ) : (
        <button type="button" disabled={add.isPending} onClick={save} className={SOFT_BUTTON}>
          Ajouter
        </button>
      )}
    </div>
  );
}

function Points({ items, alert = false }: { items: readonly string[]; alert?: boolean }) {
  if (items.length === 0) return null;
  const Icon = alert ? AlertTriangle : Check;
  return (
    <ul className="mt-2.5 flex flex-col gap-1.5">
      {items.map((item, index) => (
        <li key={index} className={cn("flex gap-2", SOFT_TEXT, alert && "text-warning")}>
          <Icon
            aria-hidden
            className={cn("mt-0.5 h-3.5 w-3.5 shrink-0", !alert && "text-primary-bright")}
          />
          <span>{item}</span>
        </li>
      ))}
    </ul>
  );
}

// ── Les fichiers déposés ──────────────────────────────────────────────────────

const texts = (value: unknown): string[] =>
  Array.isArray(value) ? value.filter((item): item is string => typeof item === "string") : [];

function DocRow({
  doc,
  isAnalyzing,
  onAnalyze,
}: {
  doc: StoredDocument;
  isAnalyzing: boolean;
  onAnalyze: () => void;
}) {
  const [open, setOpen] = useState(false);
  const neverRead = wasNeverAnalyzed(doc);
  const Icon = IMAGE.test(doc.storage_path) ? FileImage : FileText;
  return (
    <li>
      <button
        type="button"
        aria-expanded={open}
        onClick={() => setOpen(!open)}
        className="flex min-h-[60px] w-full items-center gap-3 py-2 text-left"
      >
        <span
          aria-hidden
          className="flex h-9 w-9 shrink-0 items-center justify-center rounded-xl bg-white/[0.07] text-primary-bright"
        >
          <Icon className="h-[18px] w-[18px]" />
        </span>
        <span className="min-w-0 flex-1">
          <span className="block truncate text-sm font-bold">{doc.name}</span>
          <span className="block text-xs text-[#a9a9b8]">
            {longDate(localDateYMD(new Date(doc.created_at)))},{" "}
            {neverRead ? (
              <span className="font-semibold text-warning">à relancer</span>
            ) : (
              (MODULE_LABELS[doc.module as DocModule] ?? doc.module).toLocaleLowerCase("fr-FR")
            )}
          </span>
        </span>
        <ChevronDown
          aria-hidden
          className={cn(
            "h-4 w-4 shrink-0 text-[#a9a9b8] transition-transform",
            open && "rotate-180",
          )}
        />
      </button>
      {neverRead && (
        <button
          type="button"
          disabled={isAnalyzing}
          onClick={onAnalyze}
          className={`${MAIN_BUTTON} mb-3 w-full gap-2`}
        >
          {isAnalyzing && <Loader2 aria-hidden className="h-4 w-4 animate-spin" />}
          {isAnalyzing ? "Lecture en cours" : "Relancer la lecture"}
        </button>
      )}
      {open && (
        <DocDetail doc={doc} isAnalyzing={isAnalyzing} onAnalyze={neverRead ? null : onAnalyze} />
      )}
    </li>
  );
}

function DocDetail({
  doc,
  isAnalyzing,
  onAnalyze,
}: {
  doc: StoredDocument;
  isAnalyzing: boolean;
  /** `null` : jamais lu, le bouton est déjà sur la ligne. */
  onAnalyze: (() => void) | null;
}) {
  const file = useDocumentUrl(doc.storage_path);
  const remove = useDeleteDocument();
  const [confirming, setConfirming] = useState(false);
  let original: ReactNode = (
    <span className={`flex flex-1 items-center justify-center ${SOFT_TEXT}`}>
      {file.isLoading ? "Préparation du fichier" : "Fichier introuvable"}
    </span>
  );
  if (file.data) {
    original = (
      <a
        href={file.data}
        target="_blank"
        rel="noopener noreferrer"
        className={`${SOFT_BUTTON} flex-1`}
      >
        Ouvrir
      </a>
    );
  }
  return (
    <div className="pb-4">
      {doc.summary && <p className={SOFT_TEXT}>{doc.summary}</p>}
      <Points items={texts(doc.key_insights)} />
      <Points items={texts(doc.alerts)} alert />
      <div className="mt-3 flex gap-2">
        {original}
        {onAnalyze && (
          <button
            type="button"
            disabled={isAnalyzing}
            onClick={onAnalyze}
            className={cn(SOFT_BUTTON, "flex-1 gap-2")}
          >
            {isAnalyzing && <Loader2 aria-hidden className="h-4 w-4 animate-spin" />}
            {isAnalyzing ? "Lecture" : "Relire"}
          </button>
        )}
        <button
          type="button"
          disabled={remove.isPending}
          onClick={() => setConfirming(true)}
          className={cn(SOFT_BUTTON, "flex-1 text-destructive")}
        >
          Supprimer
        </button>
      </div>
      {confirming && (
        <ConfirmDialog
          title={`Supprimer « ${doc.name} » ?`}
          message={
            doc.body_scans.length > 0
              ? "Le fichier est effacé, et son scan quitte « Mes scans ». Les mesures déjà rangées restent."
              : "Le fichier est effacé. Les chiffres déjà rangés restent."
          }
          confirmLabel="Supprimer"
          onCancel={() => setConfirming(false)}
          onConfirm={() => {
            setConfirming(false);
            remove.mutate(doc);
          }}
        />
      )}
    </div>
  );
}
