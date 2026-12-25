import { useEffect, useRef, useState } from "react";
import { Loader2, Mic, MicOff, Plus, Sparkles } from "lucide-react";
import { toast } from "sonner";
import { useMutation } from "@tanstack/react-query";
import { FullscreenSheet as Sheet } from "@/components/shared/FormComponents";
import { callFunction } from "@/lib/callFunction";
import type { MealSlug } from "@/lib/nutrition/meals";
import { useAiMealReview, type AiMealAnalysis } from "@/hooks/useAiMealReview";
import { MealSelect } from "@/components/fitness/MealSelect";
import { AiMealItemsReview } from "@/components/fitness/AiMealItemsReview";
import { AiSaveAsMealOption } from "@/components/fitness/AiSaveAsMealOption";

// Absent de certains navigateurs : la saisie au clavier reste alors le seul moyen.
const SpeechRecognitionApi: typeof SpeechRecognition | undefined =
  typeof window === "undefined"
    ? undefined
    : (window.SpeechRecognition ??
      (window as { webkitSpeechRecognition?: typeof SpeechRecognition }).webkitSpeechRecognition);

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
  const recognitionRef = useRef<SpeechRecognition | null>(null);
  const review = useAiMealReview({ date, source: "ai_voice", initialMeal, onSaved: onClose });
  const { analysis, items } = review;

  const parse = useMutation({
    mutationFn: (text: string) =>
      callFunction<AiMealAnalysis>(
        "parse-meal-text",
        { text, ...review.knownFoodsBody },
        "Erreur de connexion au service IA. Vérifie ta connexion.",
      ),
    // Le texte dicté peut dire le repas (« ce midi… ») : l'IA est crue,
    // après le créneau ouvert et avant l'heure.
    onSuccess: (result) => review.show(result, "identifié", true),
    onError: (e: Error) => toast.error(e.message),
  });

  const startRecording = () => {
    if (!SpeechRecognitionApi) return;
    const recognition = new SpeechRecognitionApi();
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
    review.clear();
    parse.mutate(text);
  };

  const reset = () => {
    setTranscript("");
    setManualText("");
    review.clear();
    stopRecording();
  };

  return (
    <Sheet title="Saisie vocale" onClose={onClose}>
      <div className="space-y-4">
        {/* Mic button */}
        {SpeechRecognitionApi && (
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
        {analysis && !parse.isPending && items.length > 0 && (
          <>
            {analysis.details && (
              <p className="text-[11px] italic text-muted-foreground">{analysis.details}</p>
            )}

            <AiMealItemsReview {...review.itemsProps} />
            <AiSaveAsMealOption {...review.saveAsMealProps} />
            <MealSelect {...review.mealProps} />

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
                onClick={review.save}
                disabled={review.isSaving || review.isEditing}
                className="inline-flex h-12 flex-[2] items-center justify-center gap-1.5 rounded-xl bg-gradient-primary text-sm font-semibold text-primary-foreground shadow-glow disabled:opacity-60"
              >
                {review.isSaving && <Loader2 className="h-4 w-4 animate-spin" />}
                <Plus className="h-4 w-4" />
                Ajouter {items.length} aliment{items.length > 1 ? "s" : ""}
              </button>
            </div>
          </>
        )}

        {/* All removed */}
        {analysis && !parse.isPending && items.length === 0 && (
          <p className="text-center text-sm text-muted-foreground">
            Tous les aliments ont été retirés.
          </p>
        )}
      </div>
    </Sheet>
  );
}
