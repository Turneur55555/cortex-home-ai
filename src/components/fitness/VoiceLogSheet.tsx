import { useEffect, useMemo, useRef, useState } from "react";
import { Loader2, Mic, MicOff, Plus, Sparkles } from "lucide-react";
import { toast } from "sonner";
import { useMutation } from "@tanstack/react-query";
import { supabase } from "@/integrations/supabase/client";
import { FullscreenSheet as Sheet } from "@/components/shared/FormComponents";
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

interface ParseResult {
  items: AiMealItem[];
  meal?: string;
  confidence?: number;
  details?: string;
}

// Vérifie si SpeechRecognition est disponible (Chrome iOS / Safari 17+).
const hasSpeechRecognition =
  typeof window !== "undefined" &&
  (typeof window.SpeechRecognition !== "undefined" ||
    typeof (window as { webkitSpeechRecognition?: unknown }).webkitSpeechRecognition !==
      "undefined");

type SpeechRecognitionType = typeof SpeechRecognition;

function getSpeechRecognition(): SpeechRecognitionType | null {
  if (typeof window === "undefined") return null;
  // eslint-disable-next-line @typescript-eslint/no-explicit-any
  return window.SpeechRecognition ?? (window as any).webkitSpeechRecognition ?? null;
}

interface VoiceLogSheetProps {
  date: string;
  onClose: () => void;
  /** Créneau d'où le joueur est parti (ex. « Dîner ») : il prime sur tout le reste. */
  initialMeal?: MealSlug | null;
}

export function VoiceLogSheet({ date, onClose, initialMeal }: VoiceLogSheetProps) {
  const [recording, setRecording] = useState(false);
  const [transcript, setTranscript] = useState("");
  const [manualText, setManualText] = useState("");
  const [items, setItems] = useState<AiMealItem[]>([]);
  const [parseResult, setParseResult] = useState<ParseResult | null>(null);
  const [meal, setMeal] = useState<MealSlug>(() => initialMeal ?? detectMealFromHour());
  const [editingIdx, setEditingIdx] = useState<number | null>(null);
  const recognitionRef = useRef<SpeechRecognition | null>(null);
  const addBatch = useAddNutritionBatch();
  const createSavedMeal = useCreateSavedMeal();
  // Un plat qu'on refait se rajoute ensuite depuis « Mes repas », sans nouvelle analyse.
  const [saveAsMeal, setSaveAsMeal] = useState(false);
  const [savedMealName, setSavedMealName] = useState("");

  // Aliments déjà dans le journal : l'IA réutilise leur nom, et leurs macros
  // sont recalculés depuis LEURS valeurs /100 g (voir aiMealGrounding.ts).
  const { data: history } = useNutritionHabitsHistory();
  const knownFoods = useMemo(() => buildKnownFoods(history ?? []), [history]);

  const parse = useMutation({
    mutationFn: async (text: string) => {
      const { data, error } = await supabase.functions.invoke("parse-meal-text", {
        body: {
          text,
          ...(knownFoods.length > 0 ? { known_foods: knownFoodsPayload(knownFoods) } : {}),
        },
      });
      if (error) throw new Error("Erreur de connexion au service IA. Vérifie ta connexion.");
      if (data?.error) throw new Error(data.error as string);
      return data as ParseResult;
    },
    onSuccess: (d) => {
      setParseResult(d);
      const grounded = groundAiItems(d.items ?? [], knownFoods);
      setItems(grounded);
      setSaveAsMeal(false);
      setSavedMealName(defaultSavedMealName(grounded));
      setEditingIdx(null);
      // Le texte dicté peut dire le repas (« ce midi… ») : l'IA est crue,
      // après le créneau ouvert et avant l'heure.
      setMeal(
        resolveAnalyzedMeal<MealSlug>({
          fromSlot: initialMeal,
          aiGuess: isMealSlug(d.meal ?? "") ? (d.meal as MealSlug) : null,
          byHour: detectMealFromHour(),
          trustAiGuess: true,
        }),
      );
      const n = grounded.length;
      const fromJournal = grounded.filter((i) => i.groundedOn).length;
      toast.success(
        `${n} aliment${n > 1 ? "s" : ""} identifié${n > 1 ? "s" : ""}` +
          (fromJournal > 0
            ? ` · ${fromJournal} reconnu${fromJournal > 1 ? "s" : ""} dans ton journal`
            : ""),
      );
    },
    onError: (e: Error) => toast.error(e.message),
  });

  const startRecording = () => {
    const SR = getSpeechRecognition();
    if (!SR) return;
    const recognition = new SR();
    recognition.lang = "fr-FR";
    recognition.continuous = false;
    recognition.interimResults = true;
    recognition.maxAlternatives = 1;

    recognition.onstart = () => setRecording(true);
    recognition.onend = () => {
      setRecording(false);
      recognitionRef.current = null;
    };
    recognition.onerror = (e) => {
      setRecording(false);
      recognitionRef.current = null;
      if (e.error !== "aborted" && e.error !== "no-speech") {
        toast.error("Erreur micro : " + e.error);
      }
    };
    recognition.onresult = (e) => {
      let interim = "";
      let final = "";
      for (let i = e.resultIndex; i < e.results.length; i++) {
        const t = e.results[i][0].transcript;
        if (e.results[i].isFinal) final += t;
        else interim += t;
      }
      const combined = (final || interim).trim();
      if (combined) setTranscript(combined);
      // Auto-parse when speech ends (final result)
      if (final.trim()) {
        setTranscript(final.trim());
        parse.mutate(final.trim());
      }
    };

    recognitionRef.current = recognition;
    recognition.start();
  };

  const stopRecording = () => {
    recognitionRef.current?.stop();
  };

  // Clean up on unmount
  useEffect(() => {
    return () => {
      recognitionRef.current?.abort();
    };
  }, []);

  const handleManualParse = () => {
    const text = manualText.trim();
    if (!text) return;
    setTranscript(text);
    setItems([]);
    setParseResult(null);
    parse.mutate(text);
  };

  const confirm = () => {
    if (items.length === 0) return;
    addBatch.mutate(
      items.map((item) => {
        // B9 : borne aux contraintes DB avant insertion (l'IA peut halluciner).
        const m = clampMacroSet(item);
        // Même contrat que MealScanSheet : le poids estimé par l'IA devient
        // le poids de référence du journal (consumed_quantity/consumed_unit),
        // base_* dérivé pour 100 g à partir de ce même poids.
        return {
          date,
          meal,
          ...buildAiMealLogEntry({ ...item, ...m }),
          entry_source: "ai_voice",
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

  const reset = () => {
    setTranscript("");
    setManualText("");
    setItems([]);
    setParseResult(null);
    setEditingIdx(null);
    stopRecording();
  };

  return (
    <Sheet title="Saisie vocale" onClose={onClose}>
      <div className="space-y-4">
        {/* Mic button */}
        {hasSpeechRecognition && (
          <div className="flex flex-col items-center gap-3 py-2">
            <button
              type="button"
              onPointerDown={startRecording}
              onPointerUp={stopRecording}
              onPointerCancel={stopRecording}
              disabled={parse.isPending}
              className={
                "relative flex h-20 w-20 items-center justify-center rounded-full transition-all active:scale-95 disabled:opacity-60 " +
                (recording
                  ? "bg-destructive text-white shadow-[0_0_0_12px_hsl(var(--destructive)/0.15)]"
                  : "bg-gradient-primary text-primary-foreground shadow-glow")
              }
              aria-label={recording ? "Relâcher pour analyser" : "Maintenir pour parler"}
            >
              {recording ? <MicOff className="h-8 w-8" /> : <Mic className="h-8 w-8" />}
              {recording && (
                <span className="absolute inset-0 animate-ping rounded-full bg-destructive/30" />
              )}
            </button>
            <p className="text-center text-xs text-muted-foreground">
              {recording ? "Parle… relâche quand tu as fini" : "Maintiens le bouton et parle"}
            </p>
          </div>
        )}

        {/* Live transcript */}
        {transcript && (
          <div className="rounded-xl border border-border bg-surface px-3 py-2.5">
            <p className="text-[11px] font-semibold uppercase tracking-wider text-muted-foreground">
              Transcription
            </p>
            <p className="mt-1 text-sm">{transcript}</p>
          </div>
        )}

        {/* Parsing spinner */}
        {parse.isPending && (
          <div className="flex flex-col items-center gap-2 py-2 text-sm text-muted-foreground">
            <Loader2 className="h-5 w-5 animate-spin" />
            Analyse en cours…
          </div>
        )}

        {/* Error */}
        {parse.isError && !parse.isPending && (
          <div className="rounded-xl border border-destructive/30 bg-destructive/5 p-3 text-center text-sm text-destructive">
            {(parse.error as Error).message}
          </div>
        )}

        {/* Divider */}
        <div className="flex items-center gap-2">
          <div className="h-px flex-1 bg-border" />
          <span className="text-[10px] uppercase tracking-wider text-muted-foreground">
            ou tape
          </span>
          <div className="h-px flex-1 bg-border" />
        </div>

        {/* Text fallback */}
        <div className="flex gap-2">
          <textarea
            value={manualText}
            onChange={(e) => setManualText(e.target.value)}
            placeholder="Ex : 100 g de saumon, 100 g de noix de cajou"
            rows={2}
            className="min-h-[44px] flex-1 resize-none rounded-xl border border-border bg-surface px-3 py-2.5 text-base outline-none focus:border-foreground/30"
            autoComplete="off"
          />
          <button
            type="button"
            onClick={handleManualParse}
            disabled={!manualText.trim() || parse.isPending}
            className="flex h-11 w-11 shrink-0 items-center justify-center rounded-xl bg-foreground text-background disabled:opacity-40"
            aria-label="Analyser"
          >
            <Sparkles className="h-4 w-4" />
          </button>
        </div>

        {/* Results */}
        {parseResult && !parse.isPending && items.length > 0 && (
          <>
            {parseResult.details && (
              <p className="text-[11px] italic text-muted-foreground">{parseResult.details}</p>
            )}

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

            {/* Meal selector */}
            <MealSelect value={meal} onChange={setMeal} disabled={editingIdx != null} />

            <div className="flex gap-2">
              <button
                type="button"
                onClick={reset}
                className="inline-flex h-12 flex-1 items-center justify-center gap-1.5 rounded-xl border border-border bg-surface text-sm font-semibold text-foreground"
              >
                Recommencer
              </button>
              <button
                type="button"
                onClick={confirm}
                disabled={addBatch.isPending || editingIdx != null}
                className="inline-flex h-12 flex-[2] items-center justify-center gap-1.5 rounded-xl bg-gradient-primary text-sm font-semibold text-primary-foreground shadow-glow disabled:opacity-60"
              >
                {addBatch.isPending && <Loader2 className="h-4 w-4 animate-spin" />}
                <Plus className="h-4 w-4" />
                Ajouter {items.length} aliment{items.length > 1 ? "s" : ""}
              </button>
            </div>
          </>
        )}

        {/* All removed */}
        {parseResult && !parse.isPending && items.length === 0 && (
          <p className="text-center text-sm text-muted-foreground">
            Tous les aliments ont été retirés.
          </p>
        )}
      </div>
    </Sheet>
  );
}
