import { useRef, useState } from "react";
import {
  Archive,
  Download,
  FileJson,
  FileSpreadsheet,
  Footprints,
  HeartPulse,
  Loader2,
  Scale,
  ScanLine,
  type LucideIcon,
} from "lucide-react";
import { toast } from "sonner";
import { useQueryClient } from "@tanstack/react-query";
import { ActivityLinkCard } from "@/components/profile/ActivityLinkCard";
import { AppSheet } from "@/components/profile/AppSheet";
import { ScanLinkCard } from "@/components/profile/ScanLinkCard";
import { SyncStatusCard } from "@/components/profile/SyncStatusCard";
import { WeighInLinkCard } from "@/components/profile/WeighInLinkCard";
import { MAIN_BUTTON, SOFT_BUTTON, SOFT_TEXT } from "@/components/shared/noteStyles";
import { Row, Rows } from "@/components/shared/Rows";
import { useAuth } from "@/hooks/use-auth";
import { useLastBackup } from "@/hooks/useLastBackup";
import { useShortcutLink } from "@/hooks/useShortcutLink";
import { useWeighInLink } from "@/hooks/useWeighInLink";
import { freshnessLabel } from "@/lib/dates";
import { parseAppleHealthZip, type ParseResult } from "@/lib/health/appleHealth";
import { exportCsvZip, exportJson } from "@/lib/health/exportData";
import { importAppleHealth } from "@/lib/health/importAppleHealth";

/** Réglages › Tes données : ce qui arrive, ce qui est à l'abri, ce qui peut sortir. */
export function HealthDataPanel() {
  const [sheet, setSheet] = useState<
    "weigh-ins" | "activity" | "scans" | "import" | "export" | null
  >(null);
  const close = () => setSheet(null);
  return (
    <>
      <Rows title="Tes données">
        <WeighInRow onOpen={() => setSheet("weigh-ins")} />
        <LinkRow
          icon={Footprints}
          title="Pouls et pas automatiques"
          receiver="receive-activity"
          onOpen={() => setSheet("activity")}
        />
        <LinkRow
          icon={ScanLine}
          title="Scans par raccourci"
          receiver="receive-scan"
          onOpen={() => setSheet("scans")}
        />
        <SyncStatusCard />
        <BackupRow />
        <Row
          icon={HeartPulse}
          title="Importer depuis Apple Santé"
          onClick={() => setSheet("import")}
        />
        <Row
          icon={Download}
          title="Exporter"
          value="Excel ou JSON"
          onClick={() => setSheet("export")}
        />
      </Rows>

      <AppSheet open={sheet === "weigh-ins"} onOpenChange={close} title="Pesées automatiques">
        <WeighInLinkCard />
      </AppSheet>
      <AppSheet open={sheet === "activity"} onOpenChange={close} title="Pouls et pas automatiques">
        <ActivityLinkCard />
      </AppSheet>
      <AppSheet open={sheet === "scans"} onOpenChange={close} title="Scans par raccourci">
        <ScanLinkCard />
      </AppSheet>
      <AppSheet
        open={sheet === "import"}
        onOpenChange={close}
        title="Importer depuis Apple Santé"
        size="compact"
      >
        <AppleHealthImport onDone={close} />
      </AppSheet>
      <AppSheet
        open={sheet === "export"}
        onOpenChange={close}
        title="Exporter tes données"
        description="Tout ce que l'app sait de toi, sans les photos ni les PDF."
        size="compact"
      >
        <ExportChoices />
      </AppSheet>
    </>
  );
}

function WeighInRow({ onOpen }: { onOpen: () => void }) {
  const { link, isLoading } = useWeighInLink();
  return (
    <ShortcutRow
      icon={Scale}
      title="Pesées automatiques"
      isLoading={isLoading}
      isSet={link !== null}
      receivedAt={link?.last_received_at}
      onOpen={onOpen}
    />
  );
}

function LinkRow({
  receiver,
  ...row
}: {
  icon: LucideIcon;
  title: string;
  receiver: Parameters<typeof useShortcutLink>[0];
  onOpen: () => void;
}) {
  const { isLoading, isSet, last } = useShortcutLink(receiver);
  return (
    <ShortcutRow {...row} isLoading={isLoading} isSet={isSet} receivedAt={last?.last_received_at} />
  );
}

/** Ce qu'un raccourci de l'iPhone envoie : réglé ou non, et de quand date le dernier envoi. */
function ShortcutRow({
  icon,
  title,
  isLoading,
  isSet,
  receivedAt,
  onOpen,
}: {
  icon: LucideIcon;
  title: string;
  isLoading: boolean;
  isSet: boolean;
  receivedAt: string | null | undefined;
  onOpen: () => void;
}) {
  let value = isSet ? "En attente" : "À régler";
  if (receivedAt) value = freshnessLabel(receivedAt);
  return (
    <Row
      icon={icon}
      title={title}
      value={isLoading ? null : value}
      tone={receivedAt ? "ok" : "plain"}
      onClick={onOpen}
    />
  );
}

/** Rien à régler : la base copie tout chaque dimanche. Une copie en retard se voit ; aucune, non. */
function BackupRow() {
  const { data: backup } = useLastBackup();
  if (backup === null) return null;
  return (
    <Row
      icon={Archive}
      title="Sauvegarde du dimanche"
      value={backup && freshnessLabel(backup.createdAt)}
      tone={backup?.late ? "attention" : "ok"}
    />
  );
}

function AppleHealthImport({ onDone }: { onDone: () => void }) {
  const { user } = useAuth();
  const qc = useQueryClient();
  const input = useRef<HTMLInputElement>(null);
  const [step, setStep] = useState<string | null>(null);
  const [found, setFound] = useState<ParseResult | null>(null);

  const read = async (file: File) => {
    if (file.size > 500 * 1024 * 1024) {
      toast.error("Archive trop lourde : 500 Mo au maximum.");
      return;
    }
    setStep("Lecture du fichier…");
    try {
      setFound(await parseAppleHealthZip(file, setStep));
    } catch (error) {
      toast.error(error instanceof Error ? error.message : "Ce fichier ne se lit pas.");
    } finally {
      setStep(null);
    }
  };

  const save = async () => {
    if (!found || !user) return;
    setStep("Import en cours…");
    try {
      const { body, workouts, activity, errors } = await importAppleHealth(found, user.id);
      if (body + workouts + activity === 0) toast.info("Rien de nouveau à importer.");
      else {
        toast.success(
          `Importé : ${body} mesures, ${workouts} séances, ${activity} jours d'activité.`,
        );
      }
      if (errors.length > 0) {
        toast.warning(
          "Une partie n'a pas pu être importée. Tu peux relancer sans risque de doublon.",
        );
      }
      await qc.invalidateQueries();
      onDone();
    } catch (error) {
      toast.error(error instanceof Error ? error.message : "L'import a échoué.");
    } finally {
      setStep(null);
    }
  };

  if (step) {
    return (
      <p role="status" className={`flex items-center gap-2.5 pb-6 pt-2 ${SOFT_TEXT}`}>
        <Loader2 aria-hidden className="h-4 w-4 animate-spin" />
        {step}
      </p>
    );
  }
  if (found) {
    return (
      <div className={`pb-4 ${SOFT_TEXT}`}>
        <ul className="list-inside list-disc space-y-1 text-sm text-foreground">
          <li>{found.body.length} mesures (poids, masse grasse, muscle)</li>
          <li>{found.workouts.length} séances</li>
          <li>{found.activity.length} jours d'activité (pas, cardio, calories)</li>
        </ul>
        <p className="mt-3">Les dates que tu as déjà sont ignorées. Compte une à deux minutes.</p>
        <div className="mt-4 flex gap-2">
          <button type="button" onClick={save} className={`${MAIN_BUTTON} flex-1`}>
            Importer
          </button>
          <button type="button" onClick={() => setFound(null)} className={`${SOFT_BUTTON} flex-1`}>
            Annuler
          </button>
        </div>
      </div>
    );
  }
  return (
    <div className={`pb-4 ${SOFT_TEXT}`}>
      <ol className="list-inside list-decimal space-y-1.5">
        <li>Dans l'app Santé, touche ta photo en haut à droite.</li>
        <li>Tout en bas, touche « Exporter toutes les données de santé ».</li>
        <li>Enregistre le fichier, puis choisis-le ici.</li>
      </ol>
      <input
        ref={input}
        type="file"
        accept=".zip,application/zip"
        aria-label="Archive de l'app Santé"
        className="hidden"
        onChange={(event) => {
          const file = event.target.files?.[0];
          if (file) void read(file);
          event.target.value = "";
        }}
      />
      <button
        type="button"
        onClick={() => input.current?.click()}
        className={`${MAIN_BUTTON} mt-4 w-full`}
      >
        Choisir export.zip
      </button>
    </div>
  );
}

const EXPORTS = {
  csv: {
    icon: FileSpreadsheet,
    title: "Pour Excel",
    detail: "Une archive ZIP, un fichier CSV par table",
    run: (userId: string) => exportCsvZip(userId),
  },
  json: {
    icon: FileJson,
    title: "Pour une autre app",
    detail: "Un seul fichier JSON",
    run: (userId: string, email?: string) => exportJson(userId, email),
  },
} as const;

function ExportChoices() {
  const { user } = useAuth();
  const [busy, setBusy] = useState<keyof typeof EXPORTS | null>(null);
  const run = async (kind: keyof typeof EXPORTS) => {
    if (!user || busy) return;
    setBusy(kind);
    try {
      const count = await EXPORTS[kind].run(user.id, user.email);
      toast.success(`Export téléchargé : ${count.toLocaleString("fr-FR")} enregistrements.`);
    } catch (error) {
      toast.error(error instanceof Error ? error.message : "L'export a échoué.");
    } finally {
      setBusy(null);
    }
  };
  return (
    <div className="pb-4">
      <Rows>
        {(["csv", "json"] as const).map((kind) => {
          const { icon, title, detail } = EXPORTS[kind];
          return (
            <Row
              key={kind}
              icon={icon}
              title={title}
              detail={detail}
              value={busy === kind && "En cours…"}
              onClick={() => void run(kind)}
            />
          );
        })}
      </Rows>
    </div>
  );
}
