import { useRef, useState } from "react";
import { createFileRoute, Link, useNavigate } from "@tanstack/react-router";
import { Camera, ChevronLeft, ImagePlus, Loader2, Sparkles, TriangleAlert, X } from "lucide-react";
import { toast } from "sonner";
import {
  buildWardrobePrefill,
  useAnalyzeWardrobePhoto,
  useCreateWardrobeItem,
  validateWardrobePhotoFile,
  type WardrobeAnalysisResult,
} from "@/hooks/useWardrobe";
import { WardrobeItemForm } from "@/components/wardrobe/WardrobeItemForm";
import {
  EMPTY_WARDROBE_DRAFT,
  draftToItemFields,
  type WardrobeItemDraft,
} from "@/lib/wardrobe/itemDraft";
import { findSubcategory } from "@/lib/wardrobe/taxonomy";
import { fileToBase64Compressed } from "@/lib/nutrition/utils";
import { processWardrobePhoto } from "@/lib/wardrobe/backgroundRemoval";
import type { Json } from "@/integrations/supabase/types";

export const Route = createFileRoute("/_authenticated/dressing/ajouter")({
  head: () => ({
    meta: [
      { title: "Ajouter une pièce — ICORTEX" },
      {
        name: "description",
        content: "Ajoute une pièce à ton dressing ICORTEX avec une photo.",
      },
      { property: "og:title", content: "Ajouter une pièce — ICORTEX" },
      {
        property: "og:description",
        content: "Ajoute une pièce à ton dressing ICORTEX avec une photo.",
      },
      { property: "og:type", content: "website" },
      { name: "twitter:card", content: "summary" },
    ],
  }),
  component: AddWardrobeItemPage,
});

type AnalysisStatus = "idle" | "loading" | "done" | "error";
type CutoutStatus = "idle" | "processing" | "done" | "error";

function AddWardrobeItemPage() {
  const navigate = useNavigate();
  const createItem = useCreateWardrobeItem();
  const analyzePhoto = useAnalyzeWardrobePhoto();

  const cameraInputRef = useRef<HTMLInputElement>(null);
  const galleryInputRef = useRef<HTMLInputElement>(null);

  const [file, setFile] = useState<File | null>(null);
  const [previewUrl, setPreviewUrl] = useState<string | null>(null);

  const [draft, setDraft] = useState(EMPTY_WARDROBE_DRAFT);
  const [detailsOpen, setDetailsOpen] = useState(false);

  // Champs conservés en arrière-plan pour le futur Outfit Engine, jamais affichés.
  const [analysisResult, setAnalysisResult] = useState<WardrobeAnalysisResult | null>(null);

  const [analysisStatus, setAnalysisStatus] = useState<AnalysisStatus>("idle");
  const [analysisError, setAnalysisError] = useState<string | null>(null);
  const [suggested, setSuggested] = useState<Partial<Record<keyof WardrobeItemDraft, boolean>>>({});

  // Détourage / normalisation (Phase 5) — jamais bloquant, jamais obligatoire.
  const [cutoutStatus, setCutoutStatus] = useState<CutoutStatus>("idle");
  const [cutoutBlob, setCutoutBlob] = useState<Blob | null>(null);
  const [cutoutPreviewUrl, setCutoutPreviewUrl] = useState<string | null>(null);
  const [useProcessedPhoto, setUseProcessedPhoto] = useState(true);

  /** Saisie de l'utilisateur : ce qu'il modifie n'est plus « proposé par Cortex ». */
  function edit(patch: Partial<WardrobeItemDraft>) {
    const defaultUsage = findSubcategory(patch.subcategory ?? null)?.defaultUsage;
    setDraft((prev) => ({
      ...prev,
      ...patch,
      ...(defaultUsage && prev.usage.length === 0 && { usage: defaultUsage }),
    }));
    setSuggested((prev) => ({
      ...prev,
      ...Object.fromEntries(Object.keys(patch).map((key) => [key, false])),
    }));
  }

  function resetAnalysisState() {
    setAnalysisStatus("idle");
    setAnalysisError(null);
    setAnalysisResult(null);
    setSuggested({});
  }

  function resetCutoutState() {
    if (cutoutPreviewUrl) URL.revokeObjectURL(cutoutPreviewUrl);
    setCutoutStatus("idle");
    setCutoutBlob(null);
    setCutoutPreviewUrl(null);
    setUseProcessedPhoto(true);
  }

  async function runAnalysis(selected: File) {
    setAnalysisStatus("loading");
    setAnalysisError(null);
    try {
      const { b64, mime } = await fileToBase64Compressed(selected);
      const analysis = await analyzePhoto.mutateAsync({ base64: b64, mime });
      const prefill = buildWardrobePrefill(analysis);
      const found = Object.entries(prefill).filter(([, field]) => field.value);
      // Pas d'usage détecté par Cortex : celui du type précis, s'il en a un (maillot de bain…).
      const usage = prefill.usage.value ?? findSubcategory(prefill.subcategory.value)?.defaultUsage;
      const values: Partial<WardrobeItemDraft> = {
        ...Object.fromEntries(found.map(([key, field]) => [key, field.value])),
        ...(usage && { usage }),
      };

      setDraft((prev) => ({ ...prev, ...values }));
      setSuggested(Object.fromEntries(found.map(([key, field]) => [key, field.suggested])));
      setAnalysisResult(analysis);
      setAnalysisStatus("done");
      if (values.sleeveLength || values.fit || values.material || values.pattern || values.usage) {
        setDetailsOpen(true);
      }
    } catch (err) {
      setAnalysisStatus("error");
      setAnalysisError(err instanceof Error ? err.message : "Analyse impossible.");
    }
  }

  async function runCutout(selected: File) {
    setCutoutStatus("processing");
    try {
      const processed = await processWardrobePhoto(selected);
      setCutoutBlob(processed);
      setCutoutPreviewUrl(URL.createObjectURL(processed));
      setUseProcessedPhoto(true);
      setCutoutStatus("done");
    } catch (err) {
      // Ne bloque jamais l'ajout : l'original reste utilisable tel quel (§2).
      console.error("[dressing] détourage impossible, original conservé :", err);
      setCutoutStatus("error");
    }
  }

  function handlePick(selected: File | undefined) {
    if (!selected) return;
    const validation = validateWardrobePhotoFile(selected);
    if (!validation.ok) {
      toast.error(validation.message);
      return;
    }
    if (previewUrl) URL.revokeObjectURL(previewUrl);
    setFile(selected);
    setPreviewUrl(URL.createObjectURL(selected));
    resetAnalysisState();
    resetCutoutState();
    void runAnalysis(selected);
    void runCutout(selected);
  }

  function clearPhoto() {
    if (previewUrl) URL.revokeObjectURL(previewUrl);
    setFile(null);
    setPreviewUrl(null);
    resetAnalysisState();
    resetCutoutState();
  }

  function handleSubmit() {
    if (!file || !draft.category) return;
    createItem.mutate(
      {
        file,
        ...draftToItemFields(draft, draft.category),
        secondaryColors: analysisResult?.secondary_colors ?? [],
        // Champs conservés en arrière-plan pour le futur Outfit Engine —
        // jamais exposés dans ce formulaire.
        formality: analysisResult?.formality ?? null,
        seasons: analysisResult?.seasons ?? [],
        aiDescription: analysisResult?.description ?? null,
        aiMetadata: analysisResult ? (JSON.parse(JSON.stringify(analysisResult)) as Json) : null,
        processedFile: useProcessedPhoto && cutoutStatus === "done" ? cutoutBlob : null,
      },
      {
        onSuccess: () => {
          void navigate({ to: "/dressing" });
        },
      },
    );
  }

  return (
    <main className="flex flex-1 flex-col px-5 pb-32 pt-[max(2.5rem,calc(env(safe-area-inset-top)+0.5rem))]">
      <header className="mb-6">
        <Link
          to="/dressing"
          className="mb-3 inline-flex items-center gap-1 text-xs font-medium text-muted-foreground transition-colors hover:text-foreground"
        >
          <ChevronLeft className="h-3.5 w-3.5" />
          Mon dressing
        </Link>
        <h1 className="text-2xl font-bold tracking-tight">Ajouter une pièce</h1>
      </header>

      <section className="space-y-5">
        {/* Photo */}
        <div>
          <p className="mb-1.5 text-[10px] font-semibold uppercase tracking-wider text-muted-foreground">
            Photo
          </p>
          {previewUrl ? (
            <>
              <div className="flex items-start gap-3">
                <div className="relative w-32 shrink-0">
                  <img
                    src={previewUrl}
                    alt="Aperçu de la pièce"
                    className="h-40 w-32 rounded-2xl border border-border object-cover"
                  />
                  <button
                    type="button"
                    onClick={clearPhoto}
                    aria-label="Retirer la photo"
                    className="absolute -right-2 -top-2 flex h-7 w-7 items-center justify-center rounded-full bg-destructive text-white shadow"
                  >
                    <X className="h-3.5 w-3.5" />
                  </button>
                </div>

                <div className="flex-1 pt-1">
                  {analysisStatus === "loading" && (
                    <div className="flex items-center gap-2 text-xs font-medium text-muted-foreground">
                      <Loader2 className="h-3.5 w-3.5 animate-spin" />
                      Cortex analyse ta pièce…
                    </div>
                  )}
                  {analysisStatus === "error" && (
                    <div className="space-y-2">
                      <div className="flex items-start gap-1.5 text-xs text-muted-foreground">
                        <TriangleAlert className="mt-0.5 h-3.5 w-3.5 shrink-0 text-amber-500" />
                        <span>
                          {analysisError ?? "Analyse impossible."} Tu peux compléter les
                          informations manuellement.
                        </span>
                      </div>
                      <button
                        type="button"
                        onClick={() => void runAnalysis(file!)}
                        className="text-xs font-semibold text-primary"
                      >
                        Réessayer l'analyse
                      </button>
                    </div>
                  )}
                  {analysisStatus === "done" && analysisResult && (
                    <div className="flex items-start gap-1.5 text-xs text-muted-foreground">
                      <Sparkles className="mt-0.5 h-3.5 w-3.5 shrink-0 text-primary" />
                      <span>Cortex propose : {analysisResult.description}</span>
                    </div>
                  )}
                  {cutoutStatus === "processing" && (
                    <div className="mt-2 flex items-center gap-2 text-xs font-medium text-muted-foreground">
                      <Loader2 className="h-3.5 w-3.5 animate-spin" />
                      Cortex détoure ta pièce…
                    </div>
                  )}
                </div>
              </div>

              {cutoutStatus === "done" && cutoutPreviewUrl && (
                <div className="mt-3 rounded-2xl border border-border bg-card/40 p-3">
                  <p className="mb-2 text-[10px] font-semibold uppercase tracking-wider text-muted-foreground">
                    Détourage
                  </p>
                  <div className="flex items-center gap-3">
                    <img
                      src={cutoutPreviewUrl}
                      alt="Aperçu détouré"
                      className="h-24 w-24 shrink-0 rounded-xl border border-border bg-muted/30 object-contain"
                    />
                    <div className="flex flex-1 flex-col gap-1.5">
                      <button
                        type="button"
                        onClick={() => setUseProcessedPhoto(true)}
                        className={`rounded-xl border px-3 py-2 text-left text-xs font-semibold transition-colors ${
                          useProcessedPhoto
                            ? "border-primary/40 bg-primary/15 text-primary"
                            : "border-border bg-card text-muted-foreground"
                        }`}
                      >
                        Utiliser cette image
                      </button>
                      <button
                        type="button"
                        onClick={() => setUseProcessedPhoto(false)}
                        className={`rounded-xl border px-3 py-2 text-left text-xs font-semibold transition-colors ${
                          !useProcessedPhoto
                            ? "border-primary/40 bg-primary/15 text-primary"
                            : "border-border bg-card text-muted-foreground"
                        }`}
                      >
                        Utiliser l'original
                      </button>
                    </div>
                  </div>
                </div>
              )}
            </>
          ) : (
            <div className="flex gap-2">
              <button
                type="button"
                onClick={() => cameraInputRef.current?.click()}
                className="flex flex-1 items-center justify-center gap-1.5 rounded-xl border border-border bg-card/50 py-3.5 text-xs font-semibold text-muted-foreground hover:text-foreground"
              >
                <Camera className="h-4 w-4" /> Photo
              </button>
              <button
                type="button"
                onClick={() => galleryInputRef.current?.click()}
                className="flex flex-1 items-center justify-center gap-1.5 rounded-xl border border-border bg-card/50 py-3.5 text-xs font-semibold text-muted-foreground hover:text-foreground"
              >
                <ImagePlus className="h-4 w-4" /> Photothèque
              </button>
              <input
                ref={cameraInputRef}
                type="file"
                accept="image/jpeg,image/png,image/webp,image/heic,image/heif"
                capture="environment"
                className="hidden"
                onChange={(e) => handlePick(e.target.files?.[0])}
              />
              <input
                ref={galleryInputRef}
                type="file"
                accept="image/jpeg,image/png,image/webp,image/heic,image/heif"
                className="hidden"
                onChange={(e) => handlePick(e.target.files?.[0])}
              />
            </div>
          )}
        </div>

        <WardrobeItemForm
          draft={draft}
          onChange={edit}
          suggested={suggested}
          detailsOpen={detailsOpen}
          onDetailsOpenChange={setDetailsOpen}
        />
      </section>

      <button
        type="button"
        onClick={handleSubmit}
        disabled={!file || !draft.category || createItem.isPending}
        className="mt-6 flex items-center justify-center rounded-2xl bg-primary px-4 py-3.5 text-sm font-semibold text-primary-foreground shadow-card transition-opacity active:opacity-80 disabled:opacity-50"
      >
        {createItem.isPending ? "Enregistrement…" : "Ajouter au dressing"}
      </button>
    </main>
  );
}
