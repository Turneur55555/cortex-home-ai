/**
 * Exécution réelle du détourage (Phase 5) — nécessite le navigateur
 * (canvas, Image, Web Worker/WASM via `@imgly/background-removal`).
 * La géométrie pure (recadrage, dimensions) vit dans imageProcessing.ts et
 * est testée indépendamment ; ce fichier orchestre les appels DOM/WASM et
 * n'est volontairement pas couvert par des tests unitaires (comme
 * le reste de src/lib/image.ts).
 *
 * `@imgly/background-removal` : bibliothèque open-source (MIT), inférence
 * ONNX/WASM 100% dans le navigateur — aucune clé API, aucun coût par appel,
 * aucune photo envoyée à un serveur tiers. Les poids du modèle sont
 * récupérés depuis le CDN public du projet (staticimgly.com) au premier
 * usage puis mis en cache par le navigateur — ce n'est pas un fournisseur
 * IA au sens de la mission (pas de facturation, pas de compte, pas de clé).
 */
import {
  WARDROBE_NORMALIZED_CANVAS_SIZE,
  WARDROBE_NORMALIZED_MARGIN_RATIO,
  WARDROBE_PROCESSING_MAX_DIMENSION,
  computeCenteredFit,
} from "./imageProcessing";
import { loadImage, renderImage, shrinkPhoto } from "@/lib/image";

/** Réduit l'image avant détourage — évite d'envoyer l'original en pleine résolution (§6). */
async function downscaleForProcessing(file: File): Promise<Blob> {
  const { naturalWidth, naturalHeight } = await loadImage(file);
  return Math.max(naturalWidth, naturalHeight) <= WARDROBE_PROCESSING_MAX_DIMENSION
    ? file
    : shrinkPhoto(file, WARDROBE_PROCESSING_MAX_DIMENSION, 0.9);
}

/**
 * Recadre/centre une image détourée (fond transparent) dans un canvas carré
 * avec marge régulière, sans jamais étirer ni recadrer le vêtement (§3).
 */
async function normalizeCutout(cutout: Blob): Promise<Blob> {
  const img = await loadImage(cutout);
  const size = WARDROBE_NORMALIZED_CANVAS_SIZE;
  const rect = computeCenteredFit(
    img.naturalWidth,
    img.naturalHeight,
    size,
    WARDROBE_NORMALIZED_MARGIN_RATIO,
  );
  // Pas de fond : le canvas reste transparent.
  return renderImage(
    { width: size, height: size },
    (ctx) => ctx.drawImage(img, rect.x, rect.y, rect.width, rect.height),
    "image/webp",
    0.92,
  );
}

/**
 * Pipeline complet : réduction → détourage (`@imgly/background-removal`) →
 * normalisation (canvas carré, vêtement centré, fond transparent).
 * Ne bloque JAMAIS l'ajout : lève une erreur explicite en cas d'échec, à
 * charge de l'appelant de conserver l'original (cf. src/routes/.../ajouter.tsx).
 */
export async function processWardrobePhoto(file: File): Promise<Blob> {
  const { removeBackground } = await import("@imgly/background-removal");
  const resized = await downscaleForProcessing(file);
  const cutout = await removeBackground(resized, {
    model: "isnet_quint8",
    output: { format: "image/webp", quality: 0.92 },
  });
  return normalizeCutout(cutout);
}
