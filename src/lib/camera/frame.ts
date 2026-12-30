// Prendre une image dans un flux ou dans une photo, pour la montrer, la lire ou l'envoyer.

interface Size {
  width: number;
  height: number;
}

function drawing(width: number, height: number): [HTMLCanvasElement, CanvasRenderingContext2D] {
  const canvas = document.createElement("canvas");
  canvas.width = Math.max(1, Math.round(width));
  canvas.height = Math.max(1, Math.round(height));
  return [canvas, canvas.getContext("2d", { willReadFrequently: true })!];
}

const sizeOf = (source: HTMLVideoElement | HTMLImageElement): Size =>
  source instanceof HTMLVideoElement
    ? { width: source.videoWidth, height: source.videoHeight }
    : { width: source.naturalWidth, height: source.naturalHeight };

/** Ce que l'écran montre du flux, rien de plus : l'IA voit exactement ce qui est cadré. */
export function visibleFrame(video: HTMLVideoElement, screen: Size): HTMLCanvasElement {
  const film = sizeOf(video);
  const scale = Math.max(screen.width / film.width, screen.height / film.height);
  const width = screen.width / scale;
  const height = screen.height / scale;
  const [canvas, ctx] = drawing(width, height);
  const left = (film.width - width) / 2;
  const top = (film.height - height) / 2;
  ctx.drawImage(video, left, top, width, height, 0, 0, canvas.width, canvas.height);
  return canvas;
}

/** Une copie réduite. `turned` : tournée d'un quart, pour lire aussi un code-barres couché. */
export function smallCopy(
  source: HTMLVideoElement | HTMLImageElement,
  maxSide: number,
  turned = false,
): HTMLCanvasElement {
  const { width, height } = sizeOf(source);
  const scale = Math.min(1, maxSide / Math.max(width, height, 1));
  const [w, h] = [width * scale, height * scale];
  const [canvas, ctx] = turned ? drawing(h, w) : drawing(w, h);
  if (turned) {
    ctx.translate(canvas.width, 0);
    ctx.rotate(Math.PI / 2);
  }
  ctx.drawImage(source, 0, 0, w, h);
  return canvas;
}

export const toPhoto = (canvas: HTMLCanvasElement): Promise<Blob> =>
  new Promise((resolve, reject) =>
    canvas.toBlob(
      (blob) => (blob ? resolve(blob) : reject(new Error("La photo n'a pas pu être prise."))),
      "image/jpeg",
      0.9,
    ),
  );
