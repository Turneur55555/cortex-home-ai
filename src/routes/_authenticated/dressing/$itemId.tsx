import { useEffect, useState } from "react";
import { createFileRoute, Link, useNavigate } from "@tanstack/react-router";
import { ChevronLeft, ImageOff, Loader2, TriangleAlert } from "lucide-react";
import {
  WARDROBE_ADD_CATEGORIES,
  useUpdateWardrobeItem,
  useWardrobeItem,
  type WardrobeItemDetail,
} from "@/hooks/useWardrobe";
import { WardrobeItemForm } from "@/components/wardrobe/WardrobeItemForm";
import { draftToItemFields, type WardrobeItemDraft } from "@/lib/wardrobe/itemDraft";
import { supabase } from "@/integrations/supabase/client";
import { pickDisplayStoragePath } from "@/lib/wardrobe/imageProcessing";

export const Route = createFileRoute("/_authenticated/dressing/$itemId")({
  head: () => ({
    meta: [{ title: "Modifier une pièce — ICORTEX" }],
  }),
  component: EditWardrobeItemPage,
});

function EditWardrobeItemPage() {
  const { itemId } = Route.useParams();
  const { data: item, isLoading, isError } = useWardrobeItem(itemId);

  if (isLoading) {
    return (
      <main className="flex flex-1 flex-col items-center justify-center px-5 py-24">
        <Loader2 className="h-6 w-6 animate-spin text-muted-foreground" />
      </main>
    );
  }

  if (isError || !item) {
    return (
      <main className="flex flex-1 flex-col px-5 pb-32 pt-[max(2.5rem,calc(env(safe-area-inset-top)+0.5rem))]">
        <Link
          to="/dressing"
          className="mb-3 inline-flex items-center gap-1 text-xs font-medium text-muted-foreground"
        >
          <ChevronLeft className="h-3.5 w-3.5" />
          Mon dressing
        </Link>
        <div className="rounded-2xl border border-destructive/30 bg-destructive/5 p-6 text-center">
          <TriangleAlert className="mx-auto h-7 w-7 text-destructive" />
          <p className="mt-2 text-sm font-medium">Pièce introuvable</p>
          <p className="mt-1 text-xs text-muted-foreground">
            Elle a peut-être été supprimée, ou n'est plus accessible.
          </p>
        </div>
      </main>
    );
  }

  return <EditForm key={item.id} item={item} />;
}

function toDraft(item: WardrobeItemDetail): WardrobeItemDraft {
  return {
    category: WARDROBE_ADD_CATEGORIES.find((c) => c.dbCategory === item.category)?.key ?? null,
    subcategory: item.subcategory,
    name: item.name ?? "",
    brand: item.brand ?? "",
    size: item.size ?? "",
    primaryColor: item.primary_color ?? "",
    sleeveLength: item.sleeve_length as WardrobeItemDraft["sleeveLength"],
    fit: item.fit as WardrobeItemDraft["fit"],
    material: item.material ?? "",
    pattern: item.pattern as WardrobeItemDraft["pattern"],
    usage: (item.usage as WardrobeItemDraft["usage"] | null) ?? [],
  };
}

function EditForm({ item }: { item: WardrobeItemDetail }) {
  const navigate = useNavigate();
  const updateItem = useUpdateWardrobeItem();
  const [draft, setDraft] = useState(() => toDraft(item));
  const [detailsOpen, setDetailsOpen] = useState(true);
  const [previewUrl, setPreviewUrl] = useState<string | null>(null);

  useEffect(() => {
    let cancelled = false;
    const path = pickDisplayStoragePath(item);
    if (!path) {
      setPreviewUrl(null);
      return;
    }
    void supabase.storage
      .from("wardrobe")
      .createSignedUrl(path, 60 * 60)
      .then(({ data }) => {
        if (!cancelled) setPreviewUrl(data?.signedUrl ?? null);
      });
    return () => {
      cancelled = true;
    };
  }, [item]);

  function handleSubmit() {
    if (!draft.category) return;
    updateItem.mutate(
      { id: item.id, ...draftToItemFields(draft, draft.category) },
      { onSuccess: () => void navigate({ to: "/dressing" }) },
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
        <h1 className="text-2xl font-bold tracking-tight">Modifier la pièce</h1>
      </header>

      <section className="space-y-5">
        {/* Photo — lecture seule pour cette première version (§ édition photo hors périmètre) */}
        <div>
          <p className="mb-1.5 text-[10px] font-semibold uppercase tracking-wider text-muted-foreground">
            Photo
          </p>
          {previewUrl ? (
            <img
              src={previewUrl}
              alt={item.name ?? "Pièce du dressing"}
              className="h-40 w-32 rounded-2xl border border-border object-cover"
            />
          ) : (
            <div className="flex h-40 w-32 items-center justify-center rounded-2xl border border-border bg-muted/30 text-muted-foreground">
              <ImageOff className="h-6 w-6" />
            </div>
          )}
          <p className="mt-1.5 text-[11px] text-muted-foreground">
            La photo n'est pas modifiable pour l'instant.
          </p>
        </div>

        <WardrobeItemForm
          draft={draft}
          onChange={(patch) => setDraft((prev) => ({ ...prev, ...patch }))}
          detailsOpen={detailsOpen}
          onDetailsOpenChange={setDetailsOpen}
        />
      </section>

      <button
        type="button"
        onClick={handleSubmit}
        disabled={!draft.category || updateItem.isPending}
        className="mt-6 flex items-center justify-center rounded-2xl bg-primary px-4 py-3.5 text-sm font-semibold text-primary-foreground shadow-card transition-opacity active:opacity-80 disabled:opacity-50"
      >
        {updateItem.isPending ? "Enregistrement…" : "Enregistrer les modifications"}
      </button>
    </main>
  );
}
