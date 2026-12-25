import { useRef, useState } from "react";
import { toast } from "sonner";
import { useMutation } from "@tanstack/react-query";
import { Camera, ImageIcon, Loader2, Sparkles } from "lucide-react";
import { FullscreenSheet as Sheet } from "@/components/shared/FormComponents";
import { callFunction } from "@/lib/callFunction";
import { photoToBase64 } from "@/lib/image";
import type { MealSlug } from "@/lib/nutrition/meals";
import { useAiMealReview, type AiMealAnalysis } from "@/hooks/useAiMealReview";
import { MealSelect } from "@/components/fitness/MealSelect";
import { AiMealItemsReview } from "@/components/fitness/AiMealItemsReview";
import { AiSaveAsMealOption } from "@/components/fitness/AiSaveAsMealOption";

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
  const [context, setContext] = useState("");
  const review = useAiMealReview({ date, source: "ai_photo", initialMeal, onSaved: onClose });
  const { analysis, items } = review;

  const scan = useMutation({
    mutationFn: async (file: File) => {
      const { b64, mime } = await photoToBase64(file);
      setPreview(`data:${mime};base64,${b64}`);
      if (!b64 || b64.length < 100) throw new Error("Image vide ou illisible. Réessaie.");
      const userContext = context.trim();
      return callFunction<AiMealAnalysis>(
        "scan-meal",
        {
          image_base64: b64,
          mime_type: mime,
          ...(userContext && { user_context: userContext }),
          ...review.knownFoodsBody,
        },
        "Erreur de connexion au service IA. Vérifie ta connexion et réessaie.",
      );
    },
    // Une photo ne dit rien de l'heure du repas : le créneau ouvert, sinon
    // l'heure, l'emportent sur la devinette du modèle.
    onSuccess: (result) => review.show(result, "détecté", false),
    onError: (e: Error) => toast.error(e.message),
  });

  const onPick = (f: File | null | undefined) => {
    if (!f) return;
    lastFileRef.current = f;
    review.clear();
    scan.mutate(f);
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
        {analysis && !scan.isPending && items.length > 0 && (
          <>
            <div className="flex items-center gap-2">
              <p className="flex-1 text-[11px] text-muted-foreground">
                Vérifiez les aliments détectés avant l'enregistrement.
              </p>
              {analysis.confidence != null && (
                <span
                  className={`shrink-0 rounded-full px-2 py-0.5 text-[10px] font-semibold ${
                    analysis.confidence >= 0.75
                      ? "bg-green-500/15 text-green-600"
                      : analysis.confidence >= 0.5
                        ? "bg-yellow-500/15 text-yellow-600"
                        : "bg-red-500/15 text-red-600"
                  }`}
                >
                  {Math.round(analysis.confidence * 100)}% confiance
                </span>
              )}
            </div>

            {/* Meal selector — l'utilisateur choisit avant validation */}
            <MealSelect {...review.mealProps} />
            <AiMealItemsReview {...review.itemsProps} />
            <AiSaveAsMealOption {...review.saveAsMealProps} />

            <button
              type="button"
              onClick={review.save}
              disabled={review.isSaving || review.isEditing}
              className="inline-flex h-12 w-full items-center justify-center gap-1.5 rounded-xl bg-gradient-primary text-sm font-semibold text-primary-foreground shadow-glow disabled:opacity-60"
            >
              {review.isSaving && <Loader2 className="h-4 w-4 animate-spin" />}
              Ajouter {items.length} aliment{items.length > 1 ? "s" : ""}
            </button>
          </>
        )}

        {/* All items removed */}
        {analysis && !scan.isPending && items.length === 0 && (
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
            disabled={scan.isPending || review.isEditing}
            placeholder="Ex : Curry vert au cabillaud, restaurant thaï"
            rows={2}
            className="w-full resize-none rounded-xl border border-border bg-surface px-3 py-2 text-sm outline-none focus:border-primary disabled:opacity-60"
          />
        </div>

        {/* Photo / Gallery buttons */}
        <div className="flex gap-2">
          <button
            type="button"
            disabled={scan.isPending || review.isEditing}
            onClick={() => camRef.current?.click()}
            className="inline-flex h-11 flex-1 items-center justify-center gap-1.5 rounded-xl bg-gradient-primary text-sm font-semibold text-primary-foreground shadow-glow disabled:opacity-60"
          >
            <Camera className="h-4 w-4" />
            {analysis ? "Nouvelle photo" : "Photo"}
          </button>
          <button
            type="button"
            disabled={scan.isPending || review.isEditing}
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
