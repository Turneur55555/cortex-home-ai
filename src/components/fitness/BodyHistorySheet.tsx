import { useMemo, useState } from "react";
import { format, parseISO } from "date-fns";
import { fr } from "date-fns/locale";
import { Pencil, Trash2, X } from "lucide-react";
import { useBodyMeasurements, useDeleteBodyMeasurement } from "@/hooks/use-fitness";
import { BodyMeasurementSheet } from "@/components/fitness/BodyMeasurementSheet";
import { Portal } from "@/components/Portal";
import { BODY_FAT_METHOD_LABELS, isKnownBodyFatMethod } from "@/lib/fitness/bodyComposition";
import { useBodyPhotoAnalyses, useDeleteBodyPhotoAnalysis } from "@/hooks/useBodyPhotoEstimate";

type Row = NonNullable<ReturnType<typeof useBodyMeasurements>["data"]>[number];

const FIELDS: Array<{ key: keyof Row; label: string; unit: string }> = [
  { key: "weight", label: "Poids", unit: "kg" },
  { key: "muscle_mass", label: "Masse musc.", unit: "kg" },
  { key: "body_fat", label: "MG", unit: "%" },
  { key: "chest", label: "Poitrine", unit: "cm" },
  { key: "waist", label: "Taille", unit: "cm" },
  { key: "hips", label: "Hanches", unit: "cm" },
  { key: "left_arm", label: "Bras G.", unit: "cm" },
  { key: "right_arm", label: "Bras D.", unit: "cm" },
  { key: "left_thigh", label: "Cuisse G.", unit: "cm" },
  { key: "right_thigh", label: "Cuisse D.", unit: "cm" },
];

export function BodyHistorySheet({ onClose }: { onClose: () => void }) {
  const { data, isLoading } = useBodyMeasurements();
  const del = useDeleteBodyMeasurement();
  const { data: photoAnalyses } = useBodyPhotoAnalyses();
  const deletePhotoAnalysis = useDeleteBodyPhotoAnalysis();
  const [editing, setEditing] = useState<Row | null>(null);
  const [confirmId, setConfirmId] = useState<string | null>(null);

  const rows = useMemo(() => data ?? [], [data]);

  return (
    <Portal>
      <div
        className="fixed inset-0 z-50 flex items-end justify-center bg-black/60 backdrop-blur-sm"
        onClick={onClose}
      >
        <div
          className="flex max-h-[92dvh] w-full max-w-[430px] flex-col rounded-t-3xl border-t border-border bg-card shadow-elevated"
          style={{ paddingBottom: "calc(0.5rem + env(safe-area-inset-bottom))" }}
          onClick={(e) => e.stopPropagation()}
        >
          <div className="flex items-center justify-between border-b border-border/60 px-5 pb-3 pt-5">
            <div>
              <h2 className="text-lg font-bold">Historique des mesures</h2>
              <p className="text-[11px] text-muted-foreground">
                {rows.length} entrée{rows.length > 1 ? "s" : ""}
              </p>
            </div>
            <button
              type="button"
              onClick={onClose}
              className="flex h-11 w-11 items-center justify-center rounded-full bg-surface text-muted-foreground active:scale-95"
              aria-label="Fermer"
            >
              <X className="h-4 w-4" />
            </button>
          </div>

          <div className="flex-1 overflow-y-auto px-5 py-4">
            {isLoading ? (
              <p className="py-10 text-center text-xs text-muted-foreground">Chargement…</p>
            ) : rows.length === 0 ? (
              <p className="py-10 text-center text-xs text-muted-foreground">
                Aucune mesure enregistrée pour le moment.
              </p>
            ) : (
              <ul className="space-y-3">
                {rows.map((r) => {
                  const filled = FIELDS.filter((f) => {
                    const v = r[f.key];
                    return typeof v === "number" && Number.isFinite(v);
                  });
                  const time = format(new Date(r.created_at), "HH:mm", { locale: fr });
                  return (
                    <li
                      key={r.id}
                      className="rounded-2xl border border-border bg-card/60 p-3 shadow-card"
                    >
                      <div className="mb-2 flex items-center justify-between gap-2">
                        <div>
                          <p className="text-sm font-semibold capitalize">
                            {format(parseISO(r.date), "EEE d MMM yyyy", { locale: fr })}
                          </p>
                          <p className="text-[10px] text-muted-foreground">Enregistré à {time}</p>
                        </div>
                        <div className="flex items-center gap-1">
                          <button
                            type="button"
                            onClick={() => setEditing(r)}
                            className="flex h-9 w-9 items-center justify-center rounded-full bg-primary/10 text-primary active:scale-95"
                            aria-label="Modifier"
                          >
                            <Pencil className="h-3.5 w-3.5" />
                          </button>
                          <button
                            type="button"
                            onClick={() => setConfirmId(r.id)}
                            className="flex h-9 w-9 items-center justify-center rounded-full bg-destructive/10 text-destructive active:scale-95"
                            aria-label="Supprimer"
                          >
                            <Trash2 className="h-3.5 w-3.5" />
                          </button>
                        </div>
                      </div>

                      {filled.length === 0 ? (
                        <p className="text-[11px] text-muted-foreground">
                          Aucune valeur numérique.
                        </p>
                      ) : (
                        <div className="grid grid-cols-3 gap-1.5">
                          {filled.map((f) => (
                            <div
                              key={String(f.key)}
                              className="rounded-lg border border-border/60 bg-background/40 px-2 py-1.5"
                            >
                              <p className="text-[9px] font-medium uppercase tracking-wider text-muted-foreground">
                                {f.label}
                              </p>
                              <p className="text-xs font-semibold tabular-nums">
                                {r[f.key] as number}
                                <span className="ml-0.5 text-[9px] font-normal text-muted-foreground">
                                  {f.unit}
                                </span>
                              </p>
                            </div>
                          ))}
                        </div>
                      )}

                      {isKnownBodyFatMethod(r.body_fat_method) &&
                        typeof r.body_fat === "number" && (
                          <p className="mt-2 text-[10px] font-medium text-muted-foreground">
                            {typeof r.body_fat_min_percent === "number" &&
                            typeof r.body_fat_max_percent === "number"
                              ? `MG estimée ${r.body_fat_min_percent}–${r.body_fat_max_percent} % (${BODY_FAT_METHOD_LABELS[r.body_fat_method].toLowerCase()}, indicatif)`
                              : `MG mesurée via ${BODY_FAT_METHOD_LABELS[r.body_fat_method].toLowerCase()}`}
                          </p>
                        )}

                      {r.notes && (
                        <p className="mt-2 text-[11px] italic text-muted-foreground">
                          « {r.notes} »
                        </p>
                      )}
                    </li>
                  );
                })}
              </ul>
            )}
          </div>
        </div>

        {editing && <BodyMeasurementSheet row={editing} onClose={() => setEditing(null)} />}

        {confirmId && (
          <div
            className="fixed inset-0 z-[60] flex items-end justify-center bg-black/60 backdrop-blur-sm"
            onClick={() => setConfirmId(null)}
          >
            <div
              className="mb-20 w-full max-w-sm rounded-2xl border border-border bg-card p-5 shadow-elevated"
              onClick={(e) => e.stopPropagation()}
            >
              <p className="mb-1 text-sm font-semibold">Supprimer cette mesure ?</p>
              <p className="mb-4 text-xs text-muted-foreground">Cette action est irréversible.</p>
              <div className="flex gap-3">
                <button
                  onClick={() => setConfirmId(null)}
                  className="flex-1 rounded-xl border border-border py-2.5 text-sm font-medium"
                >
                  Annuler
                </button>
                <button
                  onClick={async () => {
                    const id = confirmId;
                    setConfirmId(null);
                    // Une mesure issue d'une analyse photo doit d'abord
                    // supprimer les fichiers Storage (§37 du brief Phase
                    // 6C) — jamais d'orphelins. Sinon, suppression simple
                    // de la ligne (comportement inchangé Phase 6A/6B).
                    const analysis = photoAnalyses?.find((a) => a.bodyTrackingId === id);
                    if (analysis) {
                      await deletePhotoAnalysis.mutateAsync({
                        bodyTrackingId: id,
                        paths: [
                          analysis.frontPath,
                          analysis.sidePath,
                          ...(analysis.backPath ? [analysis.backPath] : []),
                        ],
                      });
                    } else {
                      await del.mutateAsync(id);
                    }
                  }}
                  className="flex-1 rounded-xl bg-destructive py-2.5 text-sm font-semibold text-white"
                >
                  Supprimer
                </button>
              </div>
            </div>
          </div>
        )}
      </div>
    </Portal>
  );
}
