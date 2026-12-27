// Photos choisies par le joueur, réduites dans le navigateur avant envoi. Le navigateur applique
// lui-même la rotation EXIF au décodage : ne jamais la corriger une seconde fois.

/** Décode une image ; abandonne au bout de 15 s (HEIC très lourd sur iPhone). */
export async function loadImage(source: Blob): Promise<HTMLImageElement> {
  const url = URL.createObjectURL(source);
  try {
    return await new Promise((resolve, reject) => {
      const img = new Image();
      const fail = () => reject(new Error("Image invalide ou format non supporté"));
      setTimeout(fail, 15_000);
      img.onload = () => resolve(img);
      img.onerror = fail;
      img.src = url;
    });
  } finally {
    URL.revokeObjectURL(url);
  }
}

/** Dimensions réduites pour que le plus grand côté tienne dans `maxSize` ; jamais d'agrandissement. */
export function computeDownscaleDimensions(
  width: number,
  height: number,
  maxSize: number,
): { width: number; height: number } {
  const scale = Math.min(1, maxSize / Math.max(width, height, 1));
  return { width: Math.round(width * scale), height: Math.round(height * scale) };
}

/**
 * Dimensions réduites pour que le plus PETIT côté fasse `side` ; jamais d'agrandissement. Une photo
 * tout en hauteur reste nette une fois montrée dans un carré : bornée par sa hauteur, elle tombait à
 * 235 pixels de large.
 */
export function computeCoverDimensions(
  width: number,
  height: number,
  side: number,
): { width: number; height: number } {
  const scale = Math.min(1, side / Math.max(Math.min(width, height), 1));
  return { width: Math.round(width * scale), height: Math.round(height * scale) };
}

/** Dessine dans un canvas et l'exporte. */
export function renderImage(
  size: { width: number; height: number },
  draw: (ctx: CanvasRenderingContext2D) => void,
  type: string,
  quality: number,
): Promise<Blob> {
  const canvas = document.createElement("canvas");
  canvas.width = size.width;
  canvas.height = size.height;
  draw(canvas.getContext("2d")!);
  return new Promise((resolve, reject) => {
    canvas.toBlob(
      (blob) => (blob ? resolve(blob) : reject(new Error("Compression échouée"))),
      type,
      quality,
    );
  });
}

const toJpeg = (
  img: HTMLImageElement,
  size: { width: number; height: number },
  quality: number,
): Promise<Blob> =>
  renderImage(
    size,
    (ctx) => ctx.drawImage(img, 0, 0, size.width, size.height),
    "image/jpeg",
    quality,
  );

/** Réduit une photo en JPEG, plus grand côté limité à `maxSize` pixels. */
export async function shrinkPhoto(file: Blob, maxSize: number, quality = 0.85): Promise<Blob> {
  const img = await loadImage(file);
  return toJpeg(
    img,
    computeDownscaleDimensions(img.naturalWidth, img.naturalHeight, maxSize),
    quality,
  );
}

/** Réduit une photo qui sera montrée dans un carré de `side` pixels. */
export async function shrinkPhotoForSquare(file: Blob, side: number): Promise<Blob> {
  const img = await loadImage(file);
  return toJpeg(img, computeCoverDimensions(img.naturalWidth, img.naturalHeight, side), 0.85);
}

/**
 * Photo prête pour une fonction IA. Un format que ce navigateur ne sait pas lire (HEIC hors Safari)
 * part tel quel : les modèles le lisent.
 */
export async function photoToBase64(file: File): Promise<{ b64: string; mime: string }> {
  const photo = await shrinkPhoto(file, 1280, 0.82).catch(() => file);
  const dataUrl = await new Promise<string>((resolve, reject) => {
    const reader = new FileReader();
    reader.onload = () => resolve(reader.result as string);
    reader.onerror = () => reject(new Error("Impossible de lire le fichier image"));
    reader.readAsDataURL(photo);
  });
  return {
    b64: dataUrl.split(",")[1] ?? "",
    mime: photo.type.startsWith("image/") ? photo.type : "image/jpeg",
  };
}
