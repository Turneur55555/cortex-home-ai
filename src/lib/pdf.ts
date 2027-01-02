/**
 * Montre un morceau d'un PDF, tel qu'il est imprimé. pdf.js (Mozilla, licence Apache-2.0) pèse un
 * demi-mégaoctet : il n'est chargé qu'au premier PDF ouvert. Sa version « legacy » accepte les iPhone
 * qui n'ont pas le dernier Safari.
 */

import type { PDFDocumentProxy } from "pdfjs-dist";

/** Un morceau de page, en points depuis son coin haut gauche. */
export interface PageFrame {
  left: number;
  top: number;
  width: number;
  height: number;
}

export async function openPdf(file: Blob): Promise<PDFDocumentProxy> {
  // Cette ligne garde la librairie hors du programme du serveur, qui ne dessine rien.
  if (import.meta.env.SSR) throw new Error("Un PDF ne s'ouvre que dans le navigateur.");
  const [{ getDocument, GlobalWorkerOptions }, { default: PdfWorker }] = await Promise.all([
    import("pdfjs-dist/legacy/build/pdf.mjs"),
    import("pdfjs-dist/legacy/build/pdf.worker.mjs?worker"),
  ]);
  GlobalWorkerOptions.workerPort ??= new PdfWorker();
  return getDocument({ data: await file.arrayBuffer() }).promise;
}

/** Dessine ce morceau sur toute la largeur du canvas. `signal` interrompt un dessin devenu inutile. */
export async function drawPageFrame(
  pdf: PDFDocumentProxy,
  pageNumber: number,
  frame: PageFrame,
  canvas: HTMLCanvasElement,
  signal: AbortSignal,
): Promise<void> {
  const page = await pdf.getPage(pageNumber);
  if (signal.aborted) return;
  const scale = (canvas.clientWidth * window.devicePixelRatio) / frame.width;
  canvas.width = Math.round(frame.width * scale);
  canvas.height = Math.round(frame.height * scale);
  const viewport = page.getViewport({
    scale,
    offsetX: -frame.left * scale,
    offsetY: -frame.top * scale,
  });
  const drawing = page.render({ canvas, viewport });
  signal.addEventListener("abort", () => drawing.cancel(), { once: true });
  await drawing.promise.catch((error: Error) => {
    if (!signal.aborted) throw error;
  });
}
