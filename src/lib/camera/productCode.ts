import type { BrowserMultiFormatReader } from "@zxing/browser";

/**
 * Le code-barres d'un produit. La bibliothèque qui les lit pèse lourd : elle ne se charge qu'à l'ouverture du
 * viseur, jamais avec l'app. Hors connexion elle manque, et le produit ne se trouverait pas non plus.
 */
let loading: Promise<BrowserMultiFormatReader> | null = null;

export function loadCodeReader(): Promise<BrowserMultiFormatReader> {
  loading ??= import("@zxing/browser")
    .then(({ BrowserMultiFormatReader: Reader, BarcodeFormat }) => {
      const reader = new Reader();
      // Les codes des produits, et eux seuls : les autres se devinent dans n'importe quelle texture.
      reader.possibleFormats = [
        BarcodeFormat.EAN_13,
        BarcodeFormat.EAN_8,
        BarcodeFormat.UPC_A,
        BarcodeFormat.UPC_E,
      ];
      return reader;
    })
    .catch((error: unknown) => {
      loading = null;
      throw error;
    });
  return loading;
}

/** Le code lu dans l'image, ou `null`. */
export async function readProductCode(image: HTMLCanvasElement): Promise<string | null> {
  const reader = await loadCodeReader();
  try {
    return reader.decodeFromCanvas(image).getText();
  } catch {
    return null;
  }
}
