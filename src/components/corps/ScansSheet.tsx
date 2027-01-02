import { Fragment, useRef, useState } from "react";
import { Loader2, Plus } from "lucide-react";
import { ScanProof } from "@/components/corps/ScanProof";
import { DragSheet, SheetFooter } from "@/components/shared/DragSheet";
import { CHOICE_OFF, CHOICE_ON, MAIN_BUTTON, SOFT_TEXT } from "@/components/shared/noteStyles";
import { Skeleton } from "@/components/ui/skeleton";
import { useDeposeDocument } from "@/hooks/use-documents";
import { useBodyScans } from "@/hooks/useBodyScans";
import { writtenDay } from "@/lib/dates";
import {
  figureCount,
  figureWithUnit,
  formatFigure,
  SCAN_TABS,
  scanCells,
  scanColumn,
  scanDate,
  type BodyScan,
  type ScanCell,
  type ScanHeat,
  type ScanRow,
  type ScanTab,
} from "@/lib/fitness/bodyScans";
import { cn } from "@/lib/utils";

/** Un chiffre touché : sa ligne, et le scan dont il vient. */
interface Picked {
  row: ScanRow;
  scanId: string;
}

/**
 * « Mes scans » (choix de Nathan sur maquette, 02/01/2027) : les trois derniers rapports du scanner
 * corporel, côte à côte. Chaque chiffre se revoit dans le PDF.
 */
export function ScansSheet({ open, onClose }: { open: boolean; onClose: () => void }) {
  return (
    <DragSheet open={open} title="Mes scans" action={<AddScan />} onClose={onClose}>
      <Scans />
    </DragSheet>
  );
}

/** Choisir le PDF suffit : il part, se lit et se range. */
function AddScan() {
  const picker = useRef<HTMLInputElement>(null);
  const depose = useDeposeDocument();
  const [reading, setReading] = useState(false);
  const send = async (files: readonly File[]) => {
    setReading(true);
    for (const file of files) {
      // Le message d'un échec est déjà à l'écran ; le fichier suivant part quand même.
      await depose.mutateAsync(file).catch(console.error);
    }
    setReading(false);
  };
  return (
    <>
      <input
        ref={picker}
        type="file"
        accept="application/pdf"
        multiple
        hidden
        onChange={(event) => {
          const files = [...(event.target.files ?? [])];
          // Vidé : le même fichier doit pouvoir être choisi de nouveau.
          event.target.value = "";
          if (files.length > 0) void send(files);
        }}
      />
      <button
        type="button"
        disabled={reading}
        aria-label={reading ? "Lecture du PDF" : "Ajouter un PDF"}
        onClick={() => picker.current?.click()}
        className={cn(MAIN_BUTTON, "gap-1.5 rounded-full px-4 text-[14px]")}
      >
        {reading ? (
          <Loader2 aria-hidden className="h-[18px] w-[18px] animate-spin" />
        ) : (
          <Plus aria-hidden className="h-[18px] w-[18px]" strokeWidth={2.6} />
        )}
        PDF
      </button>
    </>
  );
}

function Scans() {
  const { data: scans, isLoading } = useBodyScans();
  if (isLoading) return <Skeleton className="mb-4 h-[520px] w-full rounded-2xl" aria-busy="true" />;
  if (!scans) {
    return (
      <p className={`py-10 text-center ${SOFT_TEXT}`}>
        Tes scans ne se chargent pas. Vérifie ta connexion.
      </p>
    );
  }
  if (scans.length === 0) {
    return (
      <p className={`py-10 text-center ${SOFT_TEXT}`}>
        Ajoute le PDF d'un scan Visbody : tous ses chiffres s'affichent ici.
      </p>
    );
  }
  return <ScanTable scans={scans} />;
}

function ScanTable({ scans }: { scans: readonly BodyScan[] }) {
  const [tab, setTab] = useState<ScanTab>("main");
  const [picked, setPicked] = useState<Picked | null>(null);
  const pickedScan = picked && scans.find(({ id }) => id === picked.scanId);
  const groups = SCAN_TABS[tab].groups.map(({ title, rows }) => ({
    title,
    rows: rows.map((row) => ({ row, cells: scanCells(scans, row.figure) })),
  }));
  const hasLooseShorts = groups.some(({ rows }) =>
    rows.some(({ cells }) => cells.some((cell) => cell?.heat === null)),
  );
  return (
    // D'un onglet à l'autre, la feuille garde sa hauteur : les onglets ne bougent pas sous le doigt.
    <div className="min-h-[72dvh]">
      <p className={SOFT_TEXT}>Touche un chiffre : tu le revois dans le PDF.</p>
      <div
        role="group"
        aria-label="Ce qui s'affiche"
        className="-mx-5 mt-2.5 flex gap-1 overflow-x-auto px-5 [scrollbar-width:none] [&::-webkit-scrollbar]:hidden"
      >
        {(Object.keys(SCAN_TABS) as ScanTab[]).map((key) => (
          <button
            key={key}
            type="button"
            aria-pressed={tab === key}
            onClick={() => {
              setTab(key);
              setPicked(null);
            }}
            className={cn(
              "flex h-[38px] shrink-0 items-center rounded-full px-2.5 text-[12.5px] font-bold",
              tab === key ? CHOICE_ON : CHOICE_OFF,
            )}
          >
            {SCAN_TABS[key].label}
            {key !== "main" && ` ${figureCount(key)}`}
          </button>
        ))}
      </div>

      <table className="-mx-[3px] mt-1.5 w-[calc(100%+6px)] table-fixed border-separate border-spacing-[3px]">
        <colgroup>
          <col className="w-[132px]" />
          {scans.map(({ id }) => (
            <col key={id} />
          ))}
        </colgroup>
        <thead>
          <tr>
            <td className={STICKY} />
            {scans.map((scan, index) => (
              <ScanHead key={scan.id} scan={scan} isLatest={index === scans.length - 1} />
            ))}
          </tr>
        </thead>
        <tbody>
          {groups.map(({ title, rows }, index) => (
            <Fragment key={title ?? index}>
              {title && (
                <tr>
                  <th
                    scope="rowgroup"
                    colSpan={scans.length + 1}
                    className="pb-0.5 pt-3 text-left text-[13px] font-extrabold"
                  >
                    {title}
                  </th>
                </tr>
              )}
              {rows.map(({ row, cells }) => (
                <tr key={row.figure}>
                  <th
                    scope="row"
                    className="text-left text-[13px] font-semibold leading-[14px] text-[#dcdce4]"
                  >
                    {row.label}
                    {row.unit && (
                      <span className="text-[11.5px] font-medium text-[#a3a3b3]"> {row.unit}</span>
                    )}
                  </th>
                  {cells.map((cell, column) => (
                    <td key={scans[column].id} className="p-0">
                      <Figure
                        row={row}
                        cell={cell}
                        isPicked={
                          picked?.row.figure === row.figure && picked.scanId === scans[column].id
                        }
                        onPick={setPicked}
                      />
                    </td>
                  ))}
                </tr>
              ))}
            </Fragment>
          ))}
        </tbody>
      </table>

      <p className={`mt-2 ${SOFT_TEXT}`}>Plus c'est doré, plus le chiffre est haut.</p>
      {hasLooseShorts && (
        <p className={`mt-1.5 flex items-start gap-2 ${SOFT_TEXT}`}>
          <span
            aria-hidden
            className="mt-0.5 h-3.5 w-6 shrink-0 rounded-[4px]"
            style={LOOSE_SHORTS}
          />
          Plus de 4 cm d'écart : le tissu d'un short large, sûrement. Ça ne se compare pas.
        </p>
      )}

      {picked && pickedScan && (
        <SheetFooter>
          <ScanProof
            key={`${picked.scanId}-${picked.row.figure}`}
            scan={pickedScan}
            row={picked.row}
          />
        </SheetFooter>
      )}
    </div>
  );
}

/** Les dates restent en haut quand une longue liste défile ; l'ombre couvre l'espace entre les cases. */
const STICKY = "sticky top-0 z-10 bg-[#121118] shadow-[0_0_0_3px_#121118]";

function ScanHead({ scan, isLatest }: { scan: BodyScan; isLatest: boolean }) {
  const { day, month } = scanColumn(scan);
  return (
    <th
      scope="col"
      className={cn(
        STICKY,
        "pb-1 text-center font-normal leading-none",
        isLatest ? "text-primary-glow" : "text-[#c3c3cf]",
      )}
    >
      <span className="block font-card text-[20px] font-extrabold leading-5">{day}</span>{" "}
      <span className="text-[11.5px] font-semibold">{month}</span>
    </th>
  );
}

const HEAT: Record<ScanHeat, string> = {
  0: "bg-heat-0",
  1: "bg-heat-1",
  2: "bg-heat-2",
  3: "bg-heat-3 text-[#191204]",
  4: "bg-heat-4 text-[#191204]",
};
const LOOSE_SHORTS = {
  background:
    "repeating-linear-gradient(135deg, color-mix(in oklab, var(--warning) 24%, #121118) 0 4px, color-mix(in oklab, var(--warning) 9%, #121118) 4px 8px)",
};

function Figure({
  row,
  cell,
  isPicked,
  onPick,
}: {
  row: ScanRow;
  cell: ScanCell | null;
  isPicked: boolean;
  onPick: (picked: Picked | null) => void;
}) {
  if (!cell) {
    return (
      <span className="flex h-[32px] items-center justify-center text-[#6d6d7c]" title="Pas mesuré">
        –
      </span>
    );
  }
  const { scan, value, heat } = cell;
  return (
    <button
      type="button"
      aria-pressed={isPicked}
      aria-label={`${row.name}, ${writtenDay(scanDate(scan), { day: "numeric", month: "long" })} : ${figureWithUnit(value, row)}`}
      onClick={(event) => {
        onPick(isPicked ? null : { row, scanId: scan.id });
        // La preuve s'ouvre en bas de la feuille : le chiffre touché ne doit pas passer dessous.
        if (!isPicked) event.currentTarget.scrollIntoView({ block: "center", behavior: "smooth" });
      }}
      className={cn(
        "flex h-[32px] w-full items-center justify-center rounded-[7px] font-card text-[19px] font-bold leading-none active:opacity-80",
        heat === null ? "text-warning" : HEAT[heat],
        isPicked && "relative z-[5] outline outline-[2.5px] outline-offset-1 outline-white",
      )}
      style={heat === null ? LOOSE_SHORTS : undefined}
    >
      {formatFigure(value)}
    </button>
  );
}
