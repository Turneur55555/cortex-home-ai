import { useMemo, useRef, useState } from "react";
import { toast } from "sonner";
import { useMutation } from "@tanstack/react-query";
import { Camera, ImageIcon, Loader2, Sparkles } from "lucide-react";
import { supabase } from "@/integrations/supabase/client";
import { FullscreenSheet as Sheet } from "@/components/shared/FormComponents";
import { fileToBase64Compressed } from "@/lib/nutrition/utils";
import {
  clampMacroSet,
  detectMealFromHour,
  isMealSlug,
  type MealSlug,
} from "@/lib/nutrition/meals";
import { buildAiMealLogEntry } from "@/lib/nutrition/weight";
import {
  buildKnownFoods,
  defaultSavedMealName,
  groundAiItems,
  knownFoodsPayload,
  resolveAnalyzedMeal,
  savedMealItemsFromAi,
  type AiMealItem,
} from "@/lib/nutrition/aiMealGrounding";
import { useAddNutritionBatch } from "@/hooks/use-fitness";
import { useCreateSavedMeal } from "@/hooks/use-saved-meals";
import { useNutritionHabitsHistory } from "@/hooks/useNutritionHabits";
import { MealSelect } from "@/components/fitness/MealSelect";
import { AiMealItemsReview } from "@/components/fitness/AiMealItemsReview";
import { AiSaveAsMealOption } from "@/components/fitness/AiSaveAsMealOption";

interface ScanResponse {
  items: AiMealItem[];
  meal?: string;
  confidence?: number;
}

interface MealScanSheetProps {
  onClose: () => void;
  date: string;
  /** Créneau d'où le joueur est parti (ex. « Dîner ») : il prime sur tout le reste. */
  initialMeal?: MealSlug | null;
}

export function MealScanSheet({ onClose, date, initialMeal }: MealScanSheetProps) {
  const camRef = useRef<HTMLInputElement>(null);
  const fileRef = useRef<HTMLInputElement>(null);
  const lastFileRef = useRef<File | null>(null);
  const [preview, setPreview] = useState<string | null>(null);
  const [scanResult, setScanResult] = useState<ScanResponse | null>(null);
  const [items, setItems] = useState<AiMealItem[]>([]);
  const [meal, setMeal] = useState<MealSlug>(() => initialMeal ?? detectMealFromHour());
  const [editingIdx, setEditingIdx] = useState<number | null>(null);
  const [context, setContext] = useState("");
  const addBatch = useAddNutritionBatch();
  const createSavedMeal = useCreateSavedMeal();
  // Un plat qu'on refait se rajoute ensuite depuis « Mes repas », sans nouvelle analyse.
  const [saveAsMeal, setSaveAsMeal] = useState(false);
  const [savedMealName, setSavedMealName] = useState("");

  // Aliments déjà dans le journal : l'IA réutilise leur nom, et leurs macros
  // sont recalculés depuis LEURS valeurs /100 g (voir aiMealGrounding.ts).
  const { data: history } = useNutritionHabitsHistory();
  const knownFoods = useMemo(() => buildKnownFoods(history ?? []), [history]);

  const scan = useMutation({
    mutationFn: async (file: File) => {
      const { b64, mime } = await fileToBase64Compressed(file);
      setPreview(`data:${mime};base64,${b64}`);
      if (!b64 || b64.length < 100) throw new Error("Image vide ou illisible. Réessaie.");
      const trimmedContext = context.trim();
      const { data, error } = await supabase.functions.invoke("scan-meal", {
        body: {
          image_base64: b64,
          mime_type: mime,
          ...(trimmedContext ? { user_context: trimmedContext } : {}),
          ...(knownFoods.length > 0 ? { known_foods: knownFoodsPayload(knownFoods) } : {}),
        },
      });
      if (error) {
        let detail = "";
        try {
          // eslint-disable-next-line @typescript-eslint/no-explicit-any
          const ctx = (error as any).context;
          if (ctx && typeof ctx.json === "function") {
            const body = await ctx.json();
            detail = body?.error ?? "";
          }
        } catch {
          /* ignore */
        }
        throw new Error(
          detail || "Erreur de connexion au service IA. Vérifie ta connexion et réessaie.",
        );
      }
      if (data?.error) throw new Error(data.error as string);
      return data as ScanResponse;
    },
    onSuccess: (d) => {
      setScanResult(d);
      const grounded = groundAiItems(d.items ?? [], knownFoods);
      setItems(grounded);
      setSaveAsMeal(false);
      setSavedMealName(defaultSavedMealName(grounded));
      // Une photo ne dit rien de l'heure du repas : le créneau ouvert, sinon
      // l'heure, l'emportent sur la devinette du modèle.
      setMeal(
        resolveAnalyzedMeal<MealSlug>({
          fromSlot: initialMeal,
          aiGuess: isMealSlug(d.meal ?? "") ? (d.meal as MealSlug) : null,
          byHour: detectMealFromHour(),
          trustAiGuess: false,
        }),
      );
      const n = grounded.length;
      const fromJournal = grounded.filter((i) => i.groundedOn).length;
      const conf = d.confidence != null ? ` (${Math.round(d.confidence * 100)}%)` : "";
      toast.success(
        `${n} aliment${n > 1 ? "s" : ""} détecté${n > 1 ? "s" : ""}${conf}` +
          (fromJournal > 0
            ? ` · ${fromJournal} reconnu${fromJournal > 1 ? "s" : ""} dans ton journal`
            : ""),
      );
    },
    onError: (e: Error) => toast.error(e.message),
  });

  const onPick = (f: File | null | undefined) => {
    if (!f) return;
    lastFileRef.current = f;
    setScanResult(null);
    setItems([]);
    setEditingIdx(null);
    scan.mutate(f);
  };

  const confirm = () => {
    if (items.length === 0) return;
    addBatch.mutate(
      items.map((item) => {
        // B9 : borne aux contraintes DB avant insertion (l'IA peut halluciner).
        const m = clampMacroSet(item);
        // Le poids estimé par l'IA devient le poids de référence du journal
        // (consumed_quantity/consumed_unit) tant que l'utilisateur ne le
        // modifie pas — base_* dérivé pour 100 g à partir de ce même poids
        // par buildAiMealLogEntry, pour que la réouverture (WeightEditModal)
        // retrouve exactement cette valeur. Même contrat que VoiceLogSheet.
        return {
          date,
          meal,
          ...buildAiMealLogEntry({ ...item, ...m }),
          entry_source: "ai_photo",
          food_id: item.foodId ?? null,
        };
      }),
      {
        onSuccess: () => {
          if (saveAsMeal) {
            createSavedMeal.mutate({
              name: savedMealName.trim() || defaultSavedMealName(items),
              meal,
              items: savedMealItemsFromAi(items),
            });
          }
          onClose();
        },
      },
    );
  };

  return (
    <Sheet title="Scanner mon repas" onClose={onClose}>
      <div className="space-y-4">
        {/* Preview image */}
        {preview && (
          <div className="overflow-hidden rounded-2xl border border-border">
            <img src={preview} alt="Aperçu" className="max-h-64 w-full object-cover" />
          </div>
        )}

        {/* Spinner while scanning */}
        {scan.isPending && (
          <div className="flex flex-col items-center gap-2 py-3 text-sm text-muted-foreground">
            <Loader2 className="h-5 w-5 animate-spin" />
            Analyse en cours…
          </div>
        )}

        {/* Erreur + retry */}
        {scan.isError && !scan.isPending && (
          <div className="flex flex-col items-center gap-3 rounded-2xl border border-destructive/30 bg-destructive/5 p-4 text-center">
            <p className="text-sm text-destructive">{(scan.error as Error).message}</p>
            {lastFileRef.current && (
              <button
                type="button"
                onClick={() => {
                  if (lastFileRef.current) scan.mutate(lastFileRef.current);
                }}
                className="inline-flex h-11 items-center gap-2 rounded-xl bg-destructive/10 px-4 text-sm font-semibold text-destructive active:scale-95"
              >
                Réessayer
              </button>
            )}
          </div>
        )}

        {/* Initial state — no preview yet */}
        {!preview && !scan.isPending && (
          <div className="flex flex-col items-center gap-3 py-4 text-center">
            <div className="flex h-16 w-16 items-center justify-center rounded-full bg-gradient-primary text-primary-foreground shadow-glow">
              <Sparkles className="h-7 w-7" />
            </div>
            <p className="text-xs text-muted-foreground">
              L'IA identifie chaque aliment séparément et estime ses macros.
            </p>
          </div>
        )}

        {/* Review panel — detected items */}
        {scanResult && !scan.isPending && items.length > 0 && (
          <>
            <div className="flex items-center gap-2">
              <p className="flex-1 text-[11px] text-muted-foreground">
                Vérifiez les aliments détectés avant l'enregistrement.
              </p>
              {scanResult.confidence != null && (
                <span
                  className={`shrink-0 rounded-full px-2 py-0.5 text-[10px] font-semibold ${
                    scanResult.confidence >= 0.75
                      ? "bg-green-500/15 text-green-600"
                      : scanResult.confidence >= 0.5
                        ? "bg-yellow-500/15 text-yellow-600"
                        : "bg-red-500/15 text-red-600"
                  }`}
                >
                  {Math.round(scanResult.confidence * 100)}% confiance
                </span>
              )}
            </div>

            {/* Meal selector — l'utilisateur choisit avant validation */}
            <MealSelect value={meal} onChange={setMeal} disabled={editingIdx != null} />

            <AiMealItemsReview
              items={items}
              onItemsChange={setItems}
              editingIdx={editingIdx}
              onEditingIdxChange={setEditingIdx}
            />

            <AiSaveAsMealOption
              checked={saveAsMeal}
              onCheckedChange={setSaveAsMeal}
              name={savedMealName}
              onNameChange={setSavedMealName}
              disabled={editingIdx != null}
            />

            {/* Confirm */}

            <button
              type="button"
              onClick={confirm}
              disabled={addBatch.isPending || editingIdx != null}
              className="inline-flex h-12 w-full items-center justify-center gap-1.5 rounded-xl bg-gradient-primary text-sm font-semibold text-primary-foreground shadow-glow disabled:opacity-60"
            >
              {addBatch.isPending && <Loader2 className="h-4 w-4 animate-spin" />}
              Ajouter {items.length} aliment{items.length > 1 ? "s" : ""}
            </button>
          </>
        )}

        {/* All items removed */}
        {scanResult && !scan.isPending && items.length === 0 && (
          <p className="text-center text-sm text-muted-foreground">
            Tous les aliments ont été retirés.
          </p>
        )}

        {/* Hidden file inputs */}
        <input
          ref={camRef}
          type="file"
          accept="image/*"
          capture="environment"
          className="hidden"
          onChange={(e) => onPick(e.target.files?.[0])}
        />
        <input
          ref={fileRef}
          type="file"
          accept="image/*"
          className="hidden"
          onChange={(e) => onPick(e.target.files?.[0])}
        />

        {/* Contexte facultatif — prioritaire sur la détection visuelle */}
        <div>
          <label
            htmlFor="meal-scan-context"
            className="mb-1 block text-xs font-semibold text-muted-foreground"
          >
            Décris ton plat (facultatif)
          </label>
          <textarea
            id="meal-scan-context"
            value={context}
            onChange={(e) => setContext(e.target.value)}
            disabled={scan.isPending || editingIdx != null}
            placeholder="Ex : Curry vert au cabillaud, restaurant thaï"
            rows={2}
            className="w-full resize-none rounded-xl border border-border bg-surface px-3 py-2 text-sm outline-none focus:border-primary disabled:opacity-60"
          />
        </div>

        {/* Photo / Gallery buttons */}
        <div className="flex gap-2">
          <button
            type="button"
            disabled={scan.isPending || editingIdx != null}
            onClick={() => camRef.current?.click()}
            className="inline-flex h-11 flex-1 items-center justify-center gap-1.5 rounded-xl bg-gradient-primary text-sm font-semibold text-primary-foreground shadow-glow disabled:opacity-60"
          >
            <Camera className="h-4 w-4" />
            {scanResult ? "Nouvelle photo" : "Photo"}
          </button>
          <button
            type="button"
            disabled={scan.isPending || editingIdx != null}
            onClick={() => fileRef.current?.click()}
            className="inline-flex h-11 flex-1 items-center justify-center gap-1.5 rounded-xl border border-border bg-surface text-xs font-semibold disabled:opacity-60"
          >
            <ImageIcon className="h-4 w-4" />
            Galerie
          </button>
        </div>
      </div>
    </Sheet>
  );
}
