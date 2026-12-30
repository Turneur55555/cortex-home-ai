import { useMemo, useState } from "react";
import { ChevronRight, Trash2 } from "lucide-react";
import { BodyMeasurementSheet } from "@/components/fitness/BodyMeasurementSheet";
import { ConfirmDialog } from "@/components/shared/ConfirmDialog";
import { DragSheet } from "@/components/shared/DragSheet";
import { SOFT_BUTTON, SOFT_TEXT } from "@/components/shared/noteStyles";
import { useBodyPhotoAnalyses, useDeleteBodyPhotoAnalysis } from "@/hooks/useBodyPhotoEstimate";
import { useDeleteBodyMeasurement } from "@/hooks/useBodyTracking";
import type { Tables } from "@/integrations/supabase/types";
import { writtenDay } from "@/lib/dates";
import { describeBodyFatSource } from "@/lib/fitness/bodyComposition";
import { MEASURES, type MeasureField } from "@/lib/fitness/bodyMeasures";
import { formatWeightKg } from "@/lib/fitness/weightLog";

type MeasureRow = Tables<"body_tracking">;
const PAGE = 30;
const FIELDS = Object.keys(MEASURES) as MeasureField[];

const dayLabel = (date: string) =>
  writtenDay(date, {
    weekday: "short",
    day: "numeric",
    month: "long",
    year: "numeric",
  });

/** « 71,7 kg, 17 % de gras, taille 88,6 cm » */
function describe(row: MeasureRow): string {
  const parts = FIELDS.flatMap((field) => {
    const value = row[field];
    if (value == null) return [];
    const { label, unit } = MEASURES[field];
    const text = `${formatWeightKg(value)} ${unit}`;
    if (field === "weight") return [text];
    if (field === "body_fat") {
      const source = describeBodyFatSource(row);
      return [`${text} de gras${source ? ` (${source})` : ""}`];
    }
    if (field === "muscle_mass") return [`${text} de muscle`];
    return [`${label.toLocaleLowerCase("fr-FR")} ${text}`];
  });
  return parts.join(", ") || row.notes || "Aucune valeur";
}

/** Toutes les mesures, de la plus récente à la plus ancienne. On en touche une pour la corriger. */
export function MeasuresHistorySheet({
  open,
  rows,
  onClose,
}: {
  open: boolean;
  rows: readonly MeasureRow[];
  onClose: () => void;
}) {
  const [shown, setShown] = useState(PAGE);
  const [editing, setEditing] = useState<MeasureRow | null>(null);
  const [removing, setRemoving] = useState<MeasureRow | null>(null);
  const remove = useRemoveMeasure();
  const visible = useMemo(() => rows.slice(0, shown), [rows, shown]);

  return (
    <>
      <DragSheet
        open={open}
        title="Toutes mes mesures"
        subtitle={`${rows.length} entrée${rows.length > 1 ? "s" : ""}, à corriger ou effacer`}
        onClose={onClose}
      >
        {rows.length === 0 && <p className={`pb-4 ${SOFT_TEXT}`}>Aucune mesure pour l'instant.</p>}
        <ul className="pb-3">
          {visible.map((row) => (
            <li
              key={row.id}
              className="flex items-center gap-1 border-t border-white/[0.07] first:border-t-0"
            >
              <button
                type="button"
                onClick={() => setEditing(row)}
                className="flex min-h-[60px] min-w-0 flex-1 items-center gap-2 py-2 text-left active:opacity-70"
              >
                <span className="min-w-0 flex-1">
                  <span className="block text-[14px] font-bold first-letter:uppercase">
                    {dayLabel(row.date)}
                  </span>
                  <span className="mt-0.5 block text-[12.5px] leading-snug text-[#a3a3b3]">
                    {describe(row)}
                  </span>
                </span>
                <ChevronRight aria-hidden className="h-4 w-4 shrink-0 text-[#8f8f9e]" />
              </button>
              <button
                type="button"
                aria-label={`Effacer la mesure du ${dayLabel(row.date)}`}
                onClick={() => setRemoving(row)}
                className="-mr-3 flex h-11 w-11 shrink-0 items-center justify-center text-[#a3a3b3] active:scale-95"
              >
                <Trash2 aria-hidden className="h-4 w-4" />
              </button>
            </li>
          ))}
        </ul>
        {rows.length > shown && (
          <button
            type="button"
            onClick={() => setShown((count) => count + PAGE)}
            className={`${SOFT_BUTTON} mb-4 w-full`}
          >
            Voir plus
          </button>
        )}
      </DragSheet>
      {editing && <BodyMeasurementSheet row={editing} onClose={() => setEditing(null)} />}
      {removing && (
        <ConfirmDialog
          title="Effacer cette mesure ?"
          message={`Le ${dayLabel(removing.date)} : ${describe(removing)}.`}
          confirmLabel="Effacer"
          onCancel={() => setRemoving(null)}
          onConfirm={() => {
            remove(removing.id);
            setRemoving(null);
          }}
        />
      )}
    </>
  );
}

/** Une mesure tirée de photos s'efface avec ses photos : aucun fichier orphelin. */
function useRemoveMeasure() {
  const remove = useDeleteBodyMeasurement();
  const removeWithPhotos = useDeleteBodyPhotoAnalysis();
  const { data: analyses } = useBodyPhotoAnalyses();
  return (id: string) => {
    const analysis = analyses?.find(({ bodyTrackingId }) => bodyTrackingId === id);
    if (!analysis) return remove.mutate(id);
    const { frontPath, sidePath, backPath } = analysis;
    removeWithPhotos.mutate({
      bodyTrackingId: id,
      paths: [frontPath, sidePath, ...(backPath ? [backPath] : [])],
    });
  };
}
