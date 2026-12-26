// Copie les animations de la bibliothèque d'exercices dans NOTRE stockage, avec une vignette fixe
// pour chaque liste : l'app ne dépend pas du dépôt d'un tiers, et une image vue reste hors connexion.
//
// Lancé par .github/workflows/exercise-images.yml quand ce fichier change ; rejouable sans risque
// (mêmes fichiers, remplacés). `--out <dossier>` écrit les images ici au lieu de les envoyer.
//
// Source : Open Exercises Dataset, Laurent Wu, CC BY 4.0 (docs/architecture/exercise-library.md).
import { mkdir, readFile, writeFile } from "node:fs/promises";
import { resolve } from "node:path";

const SOURCE =
  "https://raw.githubusercontent.com/laurentwu/open-exercises-dataset/02e4fd1a676455a4a7624d8d2d96cb8e2fd59e70/media";
const DATA_FILE = "src/lib/fitness/exerciseLibrary.data.ts";
const BUCKET = "exercise-catalog";
const THUMBNAIL = 240;
const AT_ONCE = 8;

/** Les animations que l'app affiche : la deuxième colonne de chaque ligne. */
export function imageNames(dataFile) {
  return [...new Set([...dataFile.matchAll(/^[^|\n]+\|([a-z0-9-]+)(?:\||$)/gm)].map((m) => m[1]))];
}

/** Le carré qui contient tout le mouvement, avec un peu d'air. Il peut dépasser de l'image. */
export function squareAround({ left, top, right, bottom }) {
  const side = Math.ceil(Math.max(right - left, bottom - top) * 1.08);
  return {
    left: Math.round((left + right - side) / 2),
    top: Math.round((top + bottom - side) / 2),
    side,
  };
}

/** L'instant le plus loin du départ : c'est lui qui fait reconnaître le geste. */
export function farthestPage(grey, pageSize, pages) {
  let best = { page: 0, distance: -1 };
  for (let page = 0; page < pages; page += 1) {
    let distance = 0;
    for (let i = 0; i < pageSize; i += 5) distance += Math.abs(grey[page * pageSize + i] - grey[i]);
    if (distance > best.distance) best = { page, distance };
  }
  return best.page;
}

function inkBox(grey, width, height) {
  const box = { left: width, top: height, right: 0, bottom: 0 };
  for (let y = 0; y < height; y += 1) {
    for (let x = 0; x < width; x += 1) {
      if (grey[y * width + x] >= 205) continue;
      box.left = Math.min(box.left, x);
      box.right = Math.max(box.right, x + 1);
      box.top = Math.min(box.top, y);
      box.bottom = Math.max(box.bottom, y + 1);
    }
  }
  return box;
}

async function thumbnailOf(sharp, animation) {
  const white = { background: "#ffffff" };
  const { width, pageHeight: height, pages } = await sharp(animation, { pages: -1 }).metadata();
  const grey = await sharp(animation, { pages: -1 })
    .flatten(white)
    .toColourspace("b-w")
    .raw()
    .toBuffer();
  const size = width * height;
  const page = farthestPage(grey, size, pages);
  const { left, top, side } = squareAround(
    inkBox(grey.subarray(page * size, (page + 1) * size), width, height),
  );
  const framed = await sharp(animation, { page })
    .flatten(white)
    // Certains fonds sont gris très clair : ici comme à l'écran, le blanc redevient blanc.
    .linear(1.176, -15)
    .extend({
      left: Math.max(0, -left),
      top: Math.max(0, -top),
      right: Math.max(0, left + side - width),
      bottom: Math.max(0, top + side - height),
      ...white,
    })
    .png()
    .toBuffer();
  return sharp(framed)
    .extract({ left: Math.max(0, left), top: Math.max(0, top), width: side, height: side })
    .resize(THUMBNAIL, THUMBNAIL)
    .webp({ quality: 80 })
    .toBuffer();
}

async function twice(action) {
  try {
    return await action();
  } catch {
    await new Promise((done) => setTimeout(done, 2_000));
    return action();
  }
}

async function main() {
  const { default: sharp } = await import("sharp");
  const names = imageNames(await readFile(DATA_FILE, "utf8"));
  const out = process.argv.includes("--out") && process.argv[process.argv.indexOf("--out") + 1];

  let send;
  if (out) {
    for (const folder of ["animations", "thumbnails"]) {
      await mkdir(resolve(out, folder), { recursive: true });
    }
    send = (path, body) => writeFile(resolve(out, path), body);
  } else {
    const { createClient } = await import("@supabase/supabase-js");
    const { SUPABASE_URL, SUPABASE_SERVICE_ROLE_KEY } = process.env;
    const bucket = createClient(SUPABASE_URL, SUPABASE_SERVICE_ROLE_KEY, {
      auth: { persistSession: false },
    }).storage.from(BUCKET);
    send = async (path, body) => {
      const options = { upsert: true, contentType: "image/webp", cacheControl: "31536000" };
      const { error } = await bucket.upload(path, body, options);
      if (error) throw error;
    };
  }

  const failed = [];
  let done = 0;
  const queue = [...names];
  const worker = async () => {
    for (let name = queue.pop(); name; name = queue.pop()) {
      try {
        const response = await twice(async () => {
          const answer = await fetch(`${SOURCE}/${name}.webp`);
          if (!answer.ok) throw new Error(`HTTP ${answer.status}`);
          return answer;
        });
        let animation = Buffer.from(await response.arrayBuffer());
        // Un fond transparent deviendrait noir sur l'écran de l'app.
        if (!(await sharp(animation).stats()).isOpaque) {
          animation = await sharp(animation, { animated: true })
            .flatten({ background: "#ffffff" })
            .webp({ quality: 85 })
            .toBuffer();
        }
        const thumbnail = await thumbnailOf(sharp, animation);
        await twice(() => send(`animations/${name}.webp`, animation));
        await twice(() => send(`thumbnails/${name}.webp`, thumbnail));
        done += 1;
        if (done % 100 === 0) console.log(`${done} / ${names.length}`);
      } catch (error) {
        failed.push(`${name} : ${error.message}`);
      }
    }
  };
  await Promise.all(Array.from({ length: AT_ONCE }, worker));
  console.log(`${done} exercices copiés sur ${names.length}.`);
  if (failed.length > 0) {
    console.error(failed.join("\n"));
    process.exit(1);
  }
}

if (import.meta.url === `file://${process.argv[1]}`) await main();
