import { useState } from "react";
import { Camera, Loader2, X } from "lucide-react";
import { Facts } from "@/components/corps/Facts";
import { Field, Sheet } from "@/components/shared/FormComponents";
import { MAIN_BUTTON, SOFT_BUTTON, SOFT_TEXT } from "@/components/shared/noteStyles";
import {
  useEstimateBodyFatFromPhotos,
  useSaveBodyPhotoAnalysis,
  type PhotoPayload,
} from "@/hooks/useBodyPhotoEstimate";
import { localDateYMD } from "@/lib/dates";
import {
  computeFatMassRange,
  computeLeanMassRange,
  type PhotoBodyFatEstimate,
} from "@/lib/fitness/bodyFatPhotoEstimate";
import { formatWeightKg, parseWeightKg } from "@/lib/fitness/weightLog";
import { photoToBase64 } from "@/lib/image";

const VIEWS = { front: "De face", side: "De profil", back: "De dos, si tu veux" } as const;
type View = keyof typeof VIEWS;

const range = (min: number, max: number) => `${formatWeightKg(min)} à ${formatWeightKg(max)}`;

/**
 * La masse grasse estimée en photos : toujours une fourchette. Rien ne part avant « Analyser mes
 * photos », rien n'est gardé avant « Enregistrer ».
 */
export function EstimatePhotoBodyFatSheet({
  onClose,
  latestWeightKg,
}: {
  onClose: () => void;
  latestWeightKg: number | null;
}) {
  const analyze = useEstimateBodyFatFromPhotos();
  const save = useSaveBodyPhotoAnalysis();
  const today = localDateYMD();
  const [photos, setPhotos] = useState<Partial<Record<View, PhotoPayload>>>({});
  const [date, setDate] = useState(today);
  const [weight, setWeight] = useState(
    latestWeightKg === null ? "" : formatWeightKg(latestWeightKg),
  );
  const [estimate, setEstimate] = useState<PhotoBodyFatEstimate | null>(null);
  const { front, side, back = null } = photos;

  const pick = async (view: View, file: File) => {
    const photo = await photoToBase64(file);
    setPhotos((known) => ({ ...known, [view]: photo }));
  };
  const restart = () => {
    setPhotos({});
    setEstimate(null);
  };

  if (estimate && estimate.status !== "success") {
    return (
      <Sheet title="En photos" onClose={onClose}>
        <p role="alert" className="text-[15px] font-bold">
          {estimate.status === "insufficient_quality"
            ? "Ces photos ne suffisent pas pour une estimation."
            : "L'analyse n'a pas abouti."}
        </p>
        {estimate.warnings[0] && <p className={`mt-1.5 ${SOFT_TEXT}`}>{estimate.warnings[0]}</p>}
        <button type="button" onClick={restart} className={`${SOFT_BUTTON} mt-4 w-full`}>
          Reprendre les photos
        </button>
      </Sheet>
    );
  }

  if (estimate && front && side) {
    const weightKg = parseWeightKg(weight);
    const { minPercent, maxPercent, warnings } = estimate;
    const fat = computeFatMassRange(weightKg, minPercent, maxPercent);
    const lean = computeLeanMassRange(weightKg, minPercent, maxPercent);
    return (
      <Sheet title="En photos" onClose={onClose}>
        <p className="font-card text-[46px] font-extrabold leading-[0.95] text-primary-glow">
          {range(minPercent!, maxPercent!)} %
        </p>
        <p className={`mt-2 ${SOFT_TEXT}`}>
          Une fourchette à l'œil, moins sûre que le mètre ou un examen. {warnings.join(" ")}
        </p>
        {fat.minKg !== null && lean.minKg !== null && (
          <div className="mt-2">
            <Facts
              facts={[
                { label: "Gras", value: `${range(fat.minKg, fat.maxKg!)} kg` },
                {
                  label: "Le reste",
                  detail: "Muscle, os, eau",
                  value: `${range(lean.minKg, lean.maxKg!)} kg`,
                },
              ]}
            />
          </div>
        )}
        <div className="mt-3 grid grid-cols-2 gap-3">
          <Field
            id="photos-poids"
            label="Poids ce jour-là (kg)"
            inputMode="decimal"
            value={weight}
            onChange={setWeight}
          />
          <Field
            id="photos-date"
            label="Date"
            type="date"
            value={date}
            max={today}
            onChange={setDate}
            required
          />
        </div>
        <div className="mt-4 flex gap-2">
          <button type="button" onClick={restart} className={`${SOFT_BUTTON} flex-1`}>
            Recommencer
          </button>
          <button
            type="button"
            disabled={save.isPending}
            onClick={() =>
              save.mutate({ date, weightKg, estimate, front, side, back }, { onSuccess: onClose })
            }
            className={`${MAIN_BUTTON} flex-[1.6]`}
          >
            Enregistrer
          </button>
        </div>
      </Sheet>
    );
  }

  return (
    <Sheet title="En photos" onClose={onClose}>
      <p className={SOFT_TEXT}>
        Le corps en entier, bien éclairé, l'appareil à hauteur du torse. L'IA donne une fourchette,
        jamais un chiffre exact.
      </p>
      <ul className="mt-4 grid grid-cols-3 gap-2">
        {(Object.keys(VIEWS) as View[]).map((view) => (
          <PhotoTile
            key={view}
            label={VIEWS[view]}
            photo={photos[view]}
            onPick={(file) => void pick(view, file)}
            onRemove={() => setPhotos(({ [view]: _removed, ...others }) => others)}
          />
        ))}
      </ul>
      <button
        type="button"
        disabled={!front || !side || analyze.isPending}
        onClick={() => {
          if (front && side) analyze.mutate({ front, side, back }, { onSuccess: setEstimate });
        }}
        className={`${MAIN_BUTTON} mt-4 h-12 w-full gap-2`}
      >
        {analyze.isPending && <Loader2 aria-hidden className="h-4 w-4 animate-spin" />}
        {analyze.isPending ? "L'IA regarde tes photos" : "Analyser mes photos"}
      </button>
      <p className="mt-3 text-[12.5px] leading-snug text-[#a3a3b3]">
        Tes photos ne partent qu'à l'IA qui les analyse, et ne sont gardées que si tu enregistres.
        Personne d'autre n'y a accès.
      </p>
    </Sheet>
  );
}

function PhotoTile({
  label,
  photo,
  onPick,
  onRemove,
}: {
  label: string;
  photo: PhotoPayload | undefined;
  onPick: (file: File) => void;
  onRemove: () => void;
}) {
  return (
    <li className="relative">
      <label className="flex aspect-[3/4] cursor-pointer items-center justify-center overflow-hidden rounded-2xl border border-dashed border-white/20 bg-white/[0.04] focus-within:border-primary-glow/60">
        <span className="sr-only">Photo {label.toLowerCase()}</span>
        {photo ? (
          <img
            src={`data:${photo.mime};base64,${photo.b64}`}
            alt=""
            className="h-full w-full object-cover"
          />
        ) : (
          <Camera aria-hidden className="h-6 w-6 text-primary-bright" />
        )}
        {/* Sans `capture` : le téléphone propose l'appareil photo ET la photothèque. */}
        <input
          type="file"
          accept="image/*"
          className="sr-only"
          onChange={(event) => {
            const file = event.target.files?.[0];
            event.target.value = "";
            if (file) onPick(file);
          }}
        />
      </label>
      {photo && (
        <button
          type="button"
          onClick={onRemove}
          aria-label={`Retirer la photo ${label.toLowerCase()}`}
          className="absolute right-1.5 top-1.5 flex h-8 w-8 items-center justify-center rounded-full bg-black/70 after:absolute after:-inset-1.5"
        >
          <X aria-hidden className="h-4 w-4" />
        </button>
      )}
      <p aria-hidden className="mt-1.5 text-center text-[12.5px] leading-tight text-[#c3c3cf]">
        {label}
      </p>
    </li>
  );
}
