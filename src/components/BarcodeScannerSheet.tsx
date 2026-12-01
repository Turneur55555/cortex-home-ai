import { useState, useEffect, useRef, useCallback, useMemo } from "react";
import {
  Camera,
  Loader2,
  History,
  ChevronRight,
  AlertCircle,
  Package,
  Apple,
  PackagePlus,
  RotateCcw,
} from "lucide-react";
import type { BrowserMultiFormatReader } from "@zxing/browser";
import type { Result } from "@zxing/library";
import { toast } from "sonner";
// useAddStockItem removed: Maison/stocks module deleted.
import { useAddNutrition } from "@/hooks/use-fitness";
import { useCreateCustomFoodWithBarcode } from "@/hooks/useCreateCustomFoodWithBarcode";
import { FullscreenSheet as Sheet } from "@/components/shared/FormComponents";
import { computeMacros, type ProductNutriments } from "@/lib/nutrition/macros";
import { lookupBarcode } from "@/services/foodCatalog";
import { WeightSelector } from "@/components/fitness/WeightSelector";
import {
  calculateNutritionFromGrams,
  formatDecimal,
  parseDecimal,
  per100FromFood,
} from "@/lib/nutrition/weight";
import { detectMealFromHour } from "@/lib/nutrition/meals";
import { MealSelect } from "@/components/fitness/MealSelect";
import type { FoodSuggestion } from "@/services/foodSuggestion";

/** Unités proposées pour la quantité du produit à la création — "pièce" n'a pas de conversion en grammes. */
const SERVING_UNITS = [
  { value: "g", label: "g" },
  { value: "ml", label: "ml" },
  { value: "piece", label: "pièce" },
] as const;

interface CustomFoodForm {
  name: string;
  brand: string;
  category: string;
  quantity: string;
  unit: (typeof SERVING_UNITS)[number]["value"];
  calories: string;
  fats: string;
  carbs: string;
  proteins: string;
}

const EMPTY_CUSTOM_FOOD_FORM: CustomFoodForm = {
  name: "",
  brand: "",
  category: "",
  quantity: "",
  unit: "g",
  calories: "",
  fats: "",
  carbs: "",
  proteins: "",
};

// ─── Types ────────────────────────────────────────────────────────────────────

interface Product {
  barcode: string;
  product_name?: string;
  brands?: string;
  image_front_small_url?: string;
  nutrition_grades?: string;
  quantity?: string;
  serving_size?: string;
  nutriments?: ProductNutriments;
  nova_group?: number;
}

// ─── Constantes ───────────────────────────────────────────────────────────────

const NUTRISCORES: Record<string, { color: string }> = {
  a: { color: "#1a9851" },
  b: { color: "#91cf60" },
  c: { color: "#fee08b" },
  d: { color: "#fc8d59" },
  e: { color: "#d73027" },
};

/**
 * Grammage suggéré à l'ouverture d'un produit — dérivé de la mention
 * fabricant (« 330 ml », « 500 g », « 6 x 33 cl »…). Purement une valeur de
 * départ pour le sélecteur de poids ; jamais une unité proposée à l'utilisateur.
 */
function suggestInitialGrams(raw: string | undefined): number {
  if (!raw) return 100;
  const cleaned = raw.replace(/^\d+\s*[x×]\s*/i, "").trim();
  const m = cleaned.match(/^([\d.,]+)\s*(ml|g|cl|l|kg|oz)?/i);
  if (!m) return 100;
  const num = parseFloat(m[1].replace(",", "."));
  if (!Number.isFinite(num) || num <= 0) return 100;
  const unit = (m[2] ?? "g").toLowerCase();
  switch (unit) {
    case "l":
      return Math.round(num * 1000);
    case "kg":
      return Math.round(num * 1000);
    case "cl":
      return Math.round(num * 10);
    default:
      return Math.round(num);
  }
}

/**
 * CHANTIER FINAL (AUD-07) — `@zxing` est chargé À LA DEMANDE.
 *
 * La bibliothèque de décodage pèse à elle seule ~1,4 Mo de source dans le
 * graphe : importée statiquement, elle atterrissait dans le chunk d'entrée,
 * c'est-à-dire dans le SHELL OFFLINE PRÉCACHÉ — donc téléchargée et stockée
 * sur l'appareil de tout le monde, y compris de qui n'ouvre jamais le
 * scanner.
 *
 * La sortir du précache ne retire AUCUNE capacité hors ligne : ce scanner ne
 * peut de toute façon pas fonctionner sans réseau, puisque le code-barres
 * lu est résolu par une edge function (`lookupBarcode`, services/foodCatalog).
 * Il n'y a donc rien à conserver hors connexion ici, et l'échec de
 * chargement est traité explicitement ci-dessous plutôt qu'assimilé à un
 * refus de caméra.
 */
async function loadBarcodeReader(): Promise<BrowserMultiFormatReader> {
  const { BrowserMultiFormatReader: Reader } = await import("@zxing/browser");
  return new Reader();
}

// ─── Main component ────────────────────────────────────────────────────────────

export function BarcodeScannerSheet({ date, onClose }: { date: string; onClose: () => void }) {
  const videoRef = useRef<HTMLVideoElement>(null);
  const readerRef = useRef<BrowserMultiFormatReader | null>(null);
  const controlsRef = useRef<{ stop: () => void } | null>(null);
  const fetchAbortRef = useRef<AbortController | null>(null);

  const [scanning, setScanning] = useState(false);
  const [loading, setLoading] = useState(false);
  const [product, setProduct] = useState<Product | null>(null);
  const [error, setError] = useState<string | null>(null);
  const [manualCode, setManualCode] = useState("");
  const [history, setHistory] = useState<Product[]>([]);
  const [camStatus, setCamStatus] = useState<"idle" | "active" | "denied">("idle");

  // Code-barres introuvable dans OpenFoodFacts/USDA — propose la création.
  const [notFoundCode, setNotFoundCode] = useState<string | null>(null);
  const [creatingFood, setCreatingFood] = useState(false);
  const [customFoodForm, setCustomFoodForm] = useState<CustomFoodForm>(EMPTY_CUSTOM_FOOD_FORM);
  const createCustomFood = useCreateCustomFoodWithBarcode();

  // Poids courant — unique source de vérité pour la quantité consommée.
  const [weightText, setWeightText] = useState("");
  // Repas — même sélecteur que "Nouvel aliment" (NutritionSheet).
  const [meal, setMeal] = useState(detectMealFromHour());

  const addNutrition = useAddNutrition();

  // Référence /100 g — toujours correcte quel que soit le poids consommé
  // (corrige l'ancien bug où base_* dépendait de la portion sélectionnée).
  const per100 = useMemo(
    () => (product ? computeMacros(product.nutriments, 100) : null),
    [product],
  );

  const pseudoFood: FoodSuggestion | null = useMemo(() => {
    if (!product || !per100) return null;
    const initialGrams = suggestInitialGrams(product.quantity ?? product.serving_size);
    return {
      id: product.barcode,
      name: product.product_name || "Produit",
      calories: per100.calories,
      proteins: per100.proteins,
      carbs: per100.carbs,
      fats: per100.fats,
      source: "custom",
      default_serving:
        initialGrams !== 100 ? { label: "", unit: "g", quantity: 1, grams: initialGrams } : null,
    };
  }, [product, per100]);

  // Poids/macros dérivés de weightText — jamais stockés séparément.
  const calc = pseudoFood
    ? calculateNutritionFromGrams(weightText, per100FromFood(pseudoFood))
    : null;

  const stopCamera = useCallback(() => {
    try {
      controlsRef.current?.stop();
    } catch {
      /* ignore */
    }
    controlsRef.current = null;
    const stream = videoRef.current?.srcObject as MediaStream | null;
    stream?.getTracks()?.forEach((t) => t.stop());
    if (videoRef.current) videoRef.current.srcObject = null;
    setScanning(false);
    setCamStatus("idle");
  }, []);

  const fetchProduct = useCallback(async (barcode: string) => {
    const code = barcode.trim();
    if (!code) return;

    // Annuler tout fetch précédent encore en cours
    fetchAbortRef.current?.abort();
    const controller = new AbortController();
    fetchAbortRef.current = controller;

    setError(null);
    setProduct(null);
    setNotFoundCode(null);
    setLoading(true);
    try {
      const result = await lookupBarcode(code);
      if (controller.signal.aborted) return;
      if (!result) {
        setNotFoundCode(code);
      } else {
        const p: Product = {
          barcode: code,
          product_name: result.name,
          brands: result.brand,
          image_front_small_url: result.image_url,
          nutriments: result.nutriments as ProductNutriments | undefined,
        };
        setProduct(p);
        setWeightText(formatDecimal(suggestInitialGrams(p.quantity ?? p.serving_size)));
        setHistory((h) => {
          const filtered = h.filter((x) => x.barcode !== code);
          return [p, ...filtered].slice(0, 8);
        });
      }
    } catch (e) {
      if (e instanceof Error && e.name === "AbortError") return;
      setError("Erreur réseau");
      toast.error("Erreur lors de la récupération du produit");
    } finally {
      if (!controller.signal.aborted) {
        setLoading(false);
      }
    }
  }, []);

  const handleManual = () => {
    if (manualCode.trim()) {
      stopCamera();
      fetchProduct(manualCode.trim());
      setManualCode("");
    }
  };

  const startCamera = useCallback(async () => {
    setError(null);
    setProduct(null);
    setNotFoundCode(null);
    setCreatingFood(false);

    // AUD-07 — le décodeur est chargé À LA DEMANDE, et son échec a son PROPRE
    // message : le confondre avec le `catch` ci-dessous afficherait « Accès
    // caméra refusé » alors que la caméra n'a même pas été sollicitée. Le seul
    // cas réaliste d'échec est le démarrage à froid hors connexion, où ce
    // scanner ne pourrait de toute façon rien résoudre (voir
    // `loadBarcodeReader`). La saisie manuelle du code, elle, reste offerte.
    if (!readerRef.current) {
      try {
        readerRef.current = await loadBarcodeReader();
      } catch {
        setCamStatus("idle");
        setScanning(false);
        setError("Scanner indisponible — vérifiez votre connexion");
        toast.error("Scanner indisponible — vérifiez votre connexion");
        return;
      }
    }

    try {
      setCamStatus("active");
      setScanning(true);
      const stream = await navigator.mediaDevices.getUserMedia({
        video: {
          facingMode: { ideal: "environment" },
          width: { ideal: 1280 },
          height: { ideal: 720 },
        },
      });
      if (!videoRef.current) return;
      videoRef.current.srcObject = stream;
      videoRef.current.setAttribute("playsinline", "true");
      await videoRef.current.play();
      controlsRef.current = await readerRef.current.decodeFromStream(
        stream,
        videoRef.current,
        (result: Result | undefined) => {
          if (result) {
            const code = result.getText();
            stopCamera();
            fetchProduct(code);
          }
        },
      );
    } catch {
      setCamStatus("denied");
      setScanning(false);
      setError("Accès caméra refusé");
      toast.error("Accès caméra refusé");
    }
  }, [fetchProduct, stopCamera]);

  useEffect(() => {
    // AUD-07 : plus d'instanciation à l'ouverture de la fiche — le décodeur
    // est construit au premier démarrage de caméra (`startCamera`), en même
    // temps que le chargement paresseux de `@zxing`. Rien d'autre ne change :
    // le nettoyage au démontage reste identique.
    return () => {
      stopCamera();
      fetchAbortRef.current?.abort(); // Annuler tout fetch en cours au démontage
    };
  }, [stopCamera]);

  // handleAddToStock removed: Maison/stocks module deleted.

  const handleAddToNutrition = async () => {
    if (!product || !per100 || !calc || calc.error) return;
    try {
      await addNutrition.mutateAsync({
        entry_source: "barcode",
        date,
        name: `${product.product_name || "Produit"} (${Math.round(calc.totalGrams)} g)`,
        meal,
        calories: calc.calories,
        proteins: calc.proteins,
        carbs: calc.carbs,
        fats: calc.fats,
        base_calories: per100.calories,
        base_proteins: per100.proteins,
        base_carbs: per100.carbs,
        base_fats: per100.fats,
        consumed_quantity: calc.totalGrams,
        consumed_unit: "g",
        consumed_grams_per_unit: null,
        serving_count: 1,
        percentage_consumed: 100,
      });
      toast.success("Ajouté à la nutrition");
      onClose();
    } catch {
      // error handled via toast in mutateAsync
    }
  };

  const openCreateForm = () => {
    setCustomFoodForm(EMPTY_CUSTOM_FOOD_FORM);
    setCreatingFood(true);
  };

  const handleCancelCreate = () => {
    setCreatingFood(false);
    setCustomFoodForm(EMPTY_CUSTOM_FOOD_FORM);
  };

  const handleRetryScan = () => {
    setNotFoundCode(null);
    setCreatingFood(false);
    setError(null);
    startCamera();
  };

  const handleCreateFood = async () => {
    if (!notFoundCode) return;
    const name = customFoodForm.name.trim();
    if (!name) {
      toast.error("Le nom du produit est requis");
      return;
    }
    const caloriesNum = parseDecimal(customFoodForm.calories);
    const fatsNum = parseDecimal(customFoodForm.fats);
    const carbsNum = parseDecimal(customFoodForm.carbs);
    const proteinsNum = parseDecimal(customFoodForm.proteins);
    const qtyNum = parseDecimal(customFoodForm.quantity);
    const servingGrams =
      qtyNum != null && qtyNum > 0 && customFoodForm.unit !== "piece" ? qtyNum : null;
    const brand = customFoodForm.brand.trim();
    const category = customFoodForm.category.trim();

    try {
      await createCustomFood.mutateAsync({
        barcode: notFoundCode,
        name,
        brand: brand || undefined,
        category: category || undefined,
        calories: caloriesNum,
        proteins: proteinsNum,
        carbs: carbsNum,
        fats: fatsNum,
        servingGrams,
        servingUnit: customFoodForm.unit,
      });

      const p: Product = {
        barcode: notFoundCode,
        product_name: name,
        brands: brand || undefined,
        nutriments: {
          "energy-kcal_100g": caloriesNum ?? undefined,
          proteins_100g: proteinsNum ?? undefined,
          carbohydrates_100g: carbsNum ?? undefined,
          fat_100g: fatsNum ?? undefined,
        },
      };
      setProduct(p);
      setWeightText(formatDecimal(servingGrams ?? 100));
      setHistory((h) => [p, ...h.filter((x) => x.barcode !== notFoundCode)].slice(0, 8));
      setNotFoundCode(null);
      setCreatingFood(false);
      setCustomFoodForm(EMPTY_CUSTOM_FOOD_FORM);
      toast.success("Produit créé — disponible pour tous vos futurs scans");
    } catch (e) {
      const msg = e instanceof Error ? e.message : "";
      if (msg.includes("barcode_exists")) {
        toast.error("Ce code-barres existe déjà dans le catalogue");
      } else {
        toast.error("Erreur lors de la création du produit");
      }
    }
  };

  const scoreKey = product?.nutrition_grades?.toLowerCase() ?? "";

  return (
    <Sheet title="Scanner un code-barres" onClose={onClose}>
      <div className="flex flex-col gap-5">
        {/* Camera viewport */}
        <div className="relative aspect-[4/3] overflow-hidden rounded-2xl border border-border bg-black">
          {scanning ? (
            <>
              <video ref={videoRef} className="h-full w-full object-cover" muted playsInline />
              <div className="absolute inset-x-[10%] top-1/2 h-0.5 animate-[scan_2s_ease-in-out_infinite] bg-primary shadow-[0_0_8px_var(--color-primary)]" />
              <div className="absolute inset-4 rounded-lg border-2 border-primary/30 pointer-events-none" />
              <p className="absolute inset-x-0 bottom-4 text-center text-[10px] uppercase tracking-widest text-white/70">
                Pointez le code-barres
              </p>
            </>
          ) : (
            <div className="flex h-full flex-col items-center justify-center gap-3 text-muted-foreground">
              <div className="flex h-16 w-16 items-center justify-center rounded-full bg-surface-elevated">
                <Camera className="h-8 w-8" />
              </div>
              <p className="text-sm font-medium">
                {camStatus === "denied" ? "Caméra non autorisée" : "Caméra inactive"}
              </p>
              <button
                onClick={startCamera}
                className="mt-2 rounded-xl bg-gradient-primary px-5 py-2.5 text-sm font-semibold text-primary-foreground shadow-glow active:scale-95 transition-transform"
              >
                Activer le scan
              </button>
            </div>
          )}
        </div>

        {/* Manual entry */}
        <div className="flex gap-2">
          <input
            type="text"
            inputMode="numeric"
            placeholder="Saisie manuelle (ex: 3017624010701)"
            value={manualCode}
            onChange={(e) => setManualCode(e.target.value)}
            onKeyDown={(e) => e.key === "Enter" && handleManual()}
            className="flex-1 rounded-xl border border-border bg-surface px-3 py-2 text-sm outline-none focus:border-primary"
          />
          <button
            onClick={handleManual}
            className="rounded-xl border border-border bg-surface-elevated px-4 py-2 text-xs font-bold hover:bg-muted"
          >
            OK
          </button>
        </div>

        {/* Loading */}
        {loading && (
          <div className="flex flex-col items-center gap-3 py-6 text-muted-foreground">
            <Loader2 className="h-6 w-6 animate-spin text-primary" />
            <p className="text-sm">Recherche du produit…</p>
          </div>
        )}

        {/* Error */}
        {error && !loading && (
          <div className="flex items-center gap-3 rounded-2xl border border-destructive/20 bg-destructive/10 p-4 text-destructive">
            <AlertCircle className="h-5 w-5 shrink-0" />
            <p className="text-sm font-medium">{error}</p>
          </div>
        )}

        {/* Produit introuvable — proposer sa création */}
        {notFoundCode && !creatingFood && !loading && (
          <div className="animate-in fade-in slide-in-from-bottom-4 duration-300 space-y-4 rounded-2xl border border-border bg-surface p-5 shadow-elevated">
            <div className="flex flex-col items-center gap-3 text-center">
              <div className="flex h-14 w-14 items-center justify-center rounded-full bg-destructive/10 text-destructive">
                <PackagePlus className="h-7 w-7" />
              </div>
              <h3 className="text-base font-bold">Produit introuvable</h3>
              <p className="text-sm text-muted-foreground">
                Ce produit n'existe pas encore dans votre base de données. Vous pouvez le créer une
                seule fois afin qu'il soit disponible pour tous vos futurs scans.
              </p>
              <p className="text-[11px] font-mono text-muted-foreground">{notFoundCode}</p>
            </div>
            <div className="flex flex-col gap-2">
              <button
                onClick={openCreateForm}
                className="flex items-center justify-center gap-2 rounded-xl bg-gradient-primary py-3 text-sm font-bold text-primary-foreground shadow-glow active:scale-95 transition-transform"
              >
                <PackagePlus className="h-4 w-4" />
                Créer le produit
              </button>
              <button
                onClick={handleRetryScan}
                className="flex items-center justify-center gap-2 rounded-xl border border-border bg-surface-elevated py-2.5 text-sm font-semibold hover:bg-muted"
              >
                <RotateCcw className="h-4 w-4" />
                Réessayer le scan
              </button>
              <button
                onClick={onClose}
                className="py-2 text-sm font-semibold text-muted-foreground hover:text-foreground"
              >
                Annuler
              </button>
            </div>
          </div>
        )}

        {/* Création du produit personnalisé */}
        {creatingFood && notFoundCode && (
          <div className="animate-in fade-in slide-in-from-bottom-4 duration-300 space-y-4 rounded-2xl border border-border bg-surface p-4 shadow-elevated">
            <div>
              <h3 className="text-sm font-bold">Créer le produit</h3>
              <p className="text-[11px] text-muted-foreground font-mono">{notFoundCode}</p>
            </div>

            <div className="space-y-3">
              <div>
                <label className="mb-1 block text-[11px] font-semibold uppercase tracking-wider text-muted-foreground">
                  Nom du produit *
                </label>
                <input
                  type="text"
                  value={customFoodForm.name}
                  onChange={(e) => setCustomFoodForm((f) => ({ ...f, name: e.target.value }))}
                  placeholder="ex. Yaourt nature"
                  className="w-full rounded-xl border border-border bg-card px-3 py-2.5 text-sm outline-none focus:border-primary"
                  autoFocus
                />
              </div>

              <div className="grid grid-cols-2 gap-2">
                <div>
                  <label className="mb-1 block text-[11px] font-semibold uppercase tracking-wider text-muted-foreground">
                    Marque
                  </label>
                  <input
                    type="text"
                    value={customFoodForm.brand}
                    onChange={(e) => setCustomFoodForm((f) => ({ ...f, brand: e.target.value }))}
                    className="w-full rounded-xl border border-border bg-card px-3 py-2.5 text-sm outline-none focus:border-primary"
                  />
                </div>
                <div>
                  <label className="mb-1 block text-[11px] font-semibold uppercase tracking-wider text-muted-foreground">
                    Catégorie
                  </label>
                  <input
                    type="text"
                    value={customFoodForm.category}
                    onChange={(e) => setCustomFoodForm((f) => ({ ...f, category: e.target.value }))}
                    className="w-full rounded-xl border border-border bg-card px-3 py-2.5 text-sm outline-none focus:border-primary"
                  />
                </div>
              </div>

              <div className="grid grid-cols-2 gap-2">
                <div>
                  <label className="mb-1 block text-[11px] font-semibold uppercase tracking-wider text-muted-foreground">
                    Quantité
                  </label>
                  <input
                    type="text"
                    inputMode="decimal"
                    value={customFoodForm.quantity}
                    onChange={(e) => setCustomFoodForm((f) => ({ ...f, quantity: e.target.value }))}
                    placeholder="ex. 330"
                    className="w-full rounded-xl border border-border bg-card px-3 py-2.5 text-sm outline-none focus:border-primary"
                  />
                </div>
                <div>
                  <label className="mb-1 block text-[11px] font-semibold uppercase tracking-wider text-muted-foreground">
                    Unité
                  </label>
                  <select
                    value={customFoodForm.unit}
                    onChange={(e) =>
                      setCustomFoodForm((f) => ({
                        ...f,
                        unit: e.target.value as CustomFoodForm["unit"],
                      }))
                    }
                    className="w-full rounded-xl border border-border bg-card px-3 py-2.5 text-sm outline-none focus:border-primary"
                  >
                    {SERVING_UNITS.map((u) => (
                      <option key={u.value} value={u.value}>
                        {u.label}
                      </option>
                    ))}
                  </select>
                </div>
              </div>

              <p className="text-[11px] font-semibold uppercase tracking-wider text-muted-foreground">
                Valeurs nutritionnelles pour 100 g
              </p>
              <div className="grid grid-cols-2 gap-2">
                <div>
                  <label className="mb-1 block text-[11px] text-muted-foreground">Calories</label>
                  <input
                    type="text"
                    inputMode="decimal"
                    value={customFoodForm.calories}
                    onChange={(e) => setCustomFoodForm((f) => ({ ...f, calories: e.target.value }))}
                    placeholder="kcal"
                    className="w-full rounded-xl border border-border bg-card px-3 py-2.5 text-sm outline-none focus:border-primary"
                  />
                </div>
                <div>
                  <label className="mb-1 block text-[11px] text-muted-foreground">Lipides</label>
                  <input
                    type="text"
                    inputMode="decimal"
                    value={customFoodForm.fats}
                    onChange={(e) => setCustomFoodForm((f) => ({ ...f, fats: e.target.value }))}
                    placeholder="g"
                    className="w-full rounded-xl border border-border bg-card px-3 py-2.5 text-sm outline-none focus:border-primary"
                  />
                </div>
                <div>
                  <label className="mb-1 block text-[11px] text-muted-foreground">Glucides</label>
                  <input
                    type="text"
                    inputMode="decimal"
                    value={customFoodForm.carbs}
                    onChange={(e) => setCustomFoodForm((f) => ({ ...f, carbs: e.target.value }))}
                    placeholder="g"
                    className="w-full rounded-xl border border-border bg-card px-3 py-2.5 text-sm outline-none focus:border-primary"
                  />
                </div>
                <div>
                  <label className="mb-1 block text-[11px] text-muted-foreground">Protéines</label>
                  <input
                    type="text"
                    inputMode="decimal"
                    value={customFoodForm.proteins}
                    onChange={(e) => setCustomFoodForm((f) => ({ ...f, proteins: e.target.value }))}
                    placeholder="g"
                    className="w-full rounded-xl border border-border bg-card px-3 py-2.5 text-sm outline-none focus:border-primary"
                  />
                </div>
              </div>
            </div>

            <div className="flex gap-2">
              <button
                onClick={handleCancelCreate}
                className="flex-1 rounded-xl border border-border bg-surface-elevated py-3 text-sm font-semibold hover:bg-muted"
              >
                Annuler
              </button>
              <button
                onClick={handleCreateFood}
                disabled={createCustomFood.isPending || !customFoodForm.name.trim()}
                className="flex flex-1 items-center justify-center gap-2 rounded-xl bg-gradient-primary py-3 text-sm font-bold text-primary-foreground shadow-glow disabled:opacity-60"
              >
                {createCustomFood.isPending ? (
                  <Loader2 className="h-4 w-4 animate-spin" />
                ) : (
                  <PackagePlus className="h-4 w-4" />
                )}
                Créer
              </button>
            </div>
          </div>
        )}

        {/* Product card */}
        {product && !loading && pseudoFood && (
          <div className="animate-in fade-in slide-in-from-bottom-4 duration-300 space-y-3">
            {/* Header produit */}
            <div className="rounded-2xl border border-border bg-surface p-4 shadow-elevated">
              <div className="flex gap-4">
                {product.image_front_small_url ? (
                  <img
                    src={product.image_front_small_url}
                    alt={product.product_name}
                    className="h-16 w-16 rounded-xl border border-border bg-white object-contain"
                  />
                ) : (
                  <div className="flex h-16 w-16 items-center justify-center rounded-xl border border-border bg-muted">
                    <Package className="h-8 w-8 text-muted-foreground" />
                  </div>
                )}
                <div className="flex-1 min-w-0">
                  <p className="font-bold leading-tight truncate">
                    {product.product_name || "Nom inconnu"}
                  </p>
                  <p className="text-xs text-muted-foreground truncate">
                    {product.brands || "Marque inconnue"}
                  </p>
                  <div className="mt-2 flex flex-wrap gap-2">
                    {scoreKey && NUTRISCORES[scoreKey] && (
                      <span
                        className="inline-flex h-6 items-center px-2 rounded-md text-[10px] font-black text-white uppercase"
                        style={{ background: NUTRISCORES[scoreKey].color }}
                      >
                        Nutri-Score {product.nutrition_grades!.toUpperCase()}
                      </span>
                    )}
                    {product.nova_group && (
                      <span className="inline-flex h-6 items-center px-2 rounded-md bg-secondary text-[10px] font-bold text-secondary-foreground uppercase">
                        Nova {product.nova_group}
                      </span>
                    )}
                  </div>
                </div>
              </div>
            </div>

            {/* Sélecteur de poids — même moteur que la saisie manuelle */}
            <WeightSelector food={pseudoFood} value={weightText} onChange={setWeightText} />

            {/* Repas — même composant que "Nouvel aliment" (MealSelect) */}
            <MealSelect value={meal} onChange={setMeal} />

            {/* Référence 100g */}
            {per100?.calories != null && (
              <p className="text-center text-[10px] text-muted-foreground">
                Référence : {per100.calories} kcal · {per100.fats}g lip · {per100.carbs}g gluc ·{" "}
                {per100.proteins}g prot pour 100 g
              </p>
            )}

            {/* Macros recalculées */}
            {calc && !calc.error && (
              <div className="overflow-hidden rounded-2xl border border-border bg-surface shadow-elevated">
                <p className="px-4 pt-3 text-[11px] font-bold uppercase tracking-wider text-muted-foreground">
                  Valeurs pour {Math.round(calc.totalGrams)} g
                </p>
                <div className="mt-2 grid grid-cols-4 gap-px bg-border">
                  {[
                    { label: "Kcal", val: calc.calories, color: "text-orange-400" },
                    { label: "Lip", val: calc.fats, color: "text-yellow-400" },
                    { label: "Gluc", val: calc.carbs, color: "text-emerald-400" },
                    { label: "Prot", val: calc.proteins, color: "text-blue-400" },
                  ].map((m, i) => (
                    <div key={i} className="bg-surface py-3 text-center">
                      <span className={`block text-lg font-black tabular-nums ${m.color}`}>
                        {m.val != null ? m.val : "—"}
                      </span>
                      <span className="text-[9px] uppercase tracking-wider text-muted-foreground">
                        {m.label}
                      </span>
                    </div>
                  ))}
                </div>
              </div>
            )}

            {/* Actions */}
            <div>
              <button
                onClick={handleAddToNutrition}
                disabled={addNutrition.isPending || !calc || !!calc.error}
                className="flex w-full items-center justify-center gap-2 rounded-xl bg-gradient-primary py-3 text-xs font-bold text-primary-foreground shadow-glow disabled:opacity-60"
              >
                {addNutrition.isPending ? (
                  <Loader2 className="h-4 w-4 animate-spin" />
                ) : (
                  <Apple className="h-4 w-4" />
                )}
                + Ajouter à la nutrition
              </button>
            </div>
          </div>
        )}

        {/* History */}
        {history.length > 0 && (
          <div className="mt-2">
            <div className="mb-2 flex items-center gap-2 px-1">
              <History className="h-3.5 w-3.5 text-muted-foreground" />
              <h3 className="text-[11px] font-bold uppercase tracking-widest text-muted-foreground">
                Historique récent
              </h3>
            </div>
            <div className="space-y-2">
              {history.map((item, idx) => (
                <button
                  key={idx}
                  onClick={() => {
                    setProduct(item);
                    setWeightText(
                      formatDecimal(suggestInitialGrams(item.quantity ?? item.serving_size)),
                    );
                  }}
                  className="flex w-full items-center gap-3 rounded-xl border border-border bg-surface/50 p-2 text-left hover:border-primary/50 transition-colors"
                >
                  <div className="h-10 w-10 shrink-0 overflow-hidden rounded-lg border border-border bg-white">
                    {item.image_front_small_url ? (
                      <img
                        src={item.image_front_small_url}
                        alt=""
                        className="h-full w-full object-contain"
                      />
                    ) : (
                      <div className="flex h-full w-full items-center justify-center bg-muted">
                        <Package className="h-5 w-5 text-muted-foreground" />
                      </div>
                    )}
                  </div>
                  <div className="flex-1 min-w-0">
                    <p className="text-xs font-bold truncate">{item.product_name || "Produit"}</p>
                    <p className="text-[10px] text-muted-foreground truncate">{item.barcode}</p>
                  </div>
                  <ChevronRight className="h-4 w-4 text-muted-foreground" />
                </button>
              ))}
            </div>
          </div>
        )}
      </div>

      <style>{`
        @keyframes scan {
          0%   { top: 20%; }
          50%  { top: 80%; }
          100% { top: 20%; }
        }
      `}</style>
    </Sheet>
  );
}
