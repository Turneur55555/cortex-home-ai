import { useState, type FormEvent } from "react";
import { Pause, Play, Trash2 } from "lucide-react";
import { longDate } from "@/components/corps/chartAxis";
import { ConfirmDialog } from "@/components/shared/ConfirmDialog";
import { DragSheet } from "@/components/shared/DragSheet";
import { Field, SubmitButton } from "@/components/shared/FormComponents";
import { SOFT_BUTTON } from "@/components/shared/noteStyles";
import {
  useAllSupplements,
  useCreateSupplement,
  useDeleteSupplement,
  useSetIntake,
  useSupplementIntakes,
  useUpdateSupplement,
  type Supplement,
} from "@/hooks/use-supplements";
import { useLocalToday } from "@/hooks/useLocalToday";
import { addDaysYMD } from "@/lib/dates";
import { cn } from "@/lib/utils";

const DAYS = 30;

/** Un complément : ses trente derniers jours, sa dose, la pause, la suppression. Sans `id` : un nouveau. */
export function SupplementSheet({
  target,
  onClose,
}: {
  /** `undefined` : fermée. */
  target: { id: string | null } | undefined;
  onClose: () => void;
}) {
  const { data } = useAllSupplements();
  const supplement = data?.find(({ id }) => id === target?.id) ?? null;
  return (
    <DragSheet
      open={target !== undefined}
      title={supplement?.name ?? "Nouveau complément"}
      onClose={onClose}
    >
      {target !== undefined && (
        <div className="pb-4">
          {supplement && <LastDays supplement={supplement} />}
          <SupplementForm key={target.id} supplement={supplement} onSaved={onClose} />
          {supplement && <Actions supplement={supplement} onDone={onClose} />}
        </div>
      )}
    </DragSheet>
  );
}

/** Trente cases, une par jour : on touche celle qu'on a oubliée. */
function LastDays({ supplement }: { supplement: Supplement }) {
  const today = useLocalToday();
  const { data: intakes } = useSupplementIntakes();
  const setIntake = useSetIntake();
  const taken = new Set(
    (intakes ?? []).filter((i) => i.supplement_id === supplement.id).map((i) => i.date),
  );
  const dates = Array.from({ length: DAYS }, (_, index) => addDaysYMD(today, index - DAYS + 1));
  const count = dates.filter((date) => taken.has(date)).length;
  return (
    <div className="mb-5">
      <p className="text-[14px] text-[#c3c3cf]">
        <b className="font-card text-[25px] font-extrabold text-foreground">
          {intakes ? count : "?"}
        </b>{" "}
        jour{count > 1 ? "s" : ""} sur les {DAYS} derniers
      </p>
      <div className="mt-2.5 grid grid-cols-10 gap-1.5">
        {dates.map((date) => {
          const isTaken = taken.has(date);
          return (
            <button
              key={date}
              type="button"
              aria-pressed={isTaken}
              aria-label={longDate(date)}
              disabled={intakes === undefined}
              onClick={() =>
                setIntake.mutate({ supplement_id: supplement.id, date, taken: !isTaken })
              }
              className={cn(
                "flex h-9 items-center justify-center rounded-[9px] text-[11.5px] font-bold tabular-nums active:scale-95",
                isTaken
                  ? "bg-[linear-gradient(120deg,var(--primary),var(--primary-glow))] text-[#191204]"
                  : "bg-[#25242d] text-[#8f8f9e]",
                date === today && !isTaken && "ring-1 ring-inset ring-white/30",
              )}
            >
              {Number(date.slice(-2))}
            </button>
          );
        })}
      </div>
    </div>
  );
}

function SupplementForm({
  supplement,
  onSaved,
}: {
  supplement: Supplement | null;
  onSaved: () => void;
}) {
  const create = useCreateSupplement();
  const update = useUpdateSupplement();
  const [form, setForm] = useState({
    name: supplement?.name ?? "",
    dosage: supplement?.dosage ?? "",
    unit: supplement?.unit ?? "",
    notes: supplement?.notes ?? "",
  });
  const set = (key: keyof typeof form) => (value: string) =>
    setForm((known) => ({ ...known, [key]: value }));

  const submit = (event: FormEvent) => {
    event.preventDefault();
    const name = form.name.trim();
    if (!name) return;
    const values = {
      name,
      dosage: form.dosage.trim() || null,
      unit: form.unit.trim() || null,
      notes: form.notes.trim() || null,
    };
    if (supplement) update.mutate({ id: supplement.id, patch: values }, { onSuccess: onSaved });
    else create.mutate(values, { onSuccess: onSaved });
  };

  return (
    <form onSubmit={submit} className="flex flex-col gap-3">
      <Field
        id="complement-nom"
        label="Nom"
        value={form.name}
        onChange={set("name")}
        placeholder="Ex : Créatine"
        required
      />
      <div className="grid grid-cols-2 gap-3">
        <Field
          id="complement-dose"
          label="Dose"
          value={form.dosage}
          onChange={set("dosage")}
          placeholder="5"
        />
        <Field
          id="complement-unite"
          label="Unité"
          value={form.unit}
          onChange={set("unit")}
          placeholder="g, mg, gélule"
        />
      </div>
      <Field
        id="complement-notes"
        label="Notes"
        value={form.notes}
        onChange={set("notes")}
        placeholder="Après le petit-déjeuner"
      />
      <SubmitButton pending={create.isPending || update.isPending}>
        {supplement ? "Enregistrer" : "Ajouter"}
      </SubmitButton>
    </form>
  );
}

function Actions({ supplement, onDone }: { supplement: Supplement; onDone: () => void }) {
  const update = useUpdateSupplement();
  const remove = useDeleteSupplement();
  const [confirming, setConfirming] = useState(false);
  const { id, name, is_active: isActive } = supplement;
  const Icon = isActive ? Pause : Play;
  return (
    <div className="mt-2 flex gap-2">
      <button
        type="button"
        disabled={update.isPending}
        onClick={() =>
          update.mutate({ id, patch: { is_active: !isActive } }, { onSuccess: onDone })
        }
        className={`${SOFT_BUTTON} flex-1 gap-2`}
      >
        <Icon aria-hidden className="h-4 w-4" />
        {isActive ? "Mettre en pause" : "Reprendre"}
      </button>
      <button
        type="button"
        onClick={() => setConfirming(true)}
        className={cn(SOFT_BUTTON, "flex-1 gap-2 text-destructive")}
      >
        <Trash2 aria-hidden className="h-4 w-4" />
        Supprimer
      </button>
      {confirming && (
        <ConfirmDialog
          title={`Supprimer « ${name} » ?`}
          message="Toutes ses prises notées seront effacées avec."
          confirmLabel="Supprimer"
          pending={remove.isPending}
          onCancel={() => setConfirming(false)}
          onConfirm={() => {
            setConfirming(false);
            remove.mutate(id, { onSuccess: onDone });
          }}
        />
      )}
    </div>
  );
}
