import { useState, type ReactNode } from "react";
import { ChevronDown, Copy } from "lucide-react";
import { toast } from "sonner";
import {
  KICKER,
  MAIN_BUTTON,
  PLAIN_CARD,
  SOFT_BUTTON,
  SOFT_TEXT,
} from "@/components/shared/noteStyles";
import { Skeleton } from "@/components/ui/skeleton";
import { useWeighInLink } from "@/hooks/useWeighInLink";

const when = (iso: string) =>
  new Date(iso).toLocaleString("fr-FR", {
    day: "numeric",
    month: "long",
    hour: "2-digit",
    minute: "2-digit",
  });

/**
 * « Pesées automatiques » : la balance RENPHO écrit dans Santé, un raccourci de l'iPhone envoie le
 * poids à Icortex. Le réglage se fait une fois, dans l'app Raccourcis ; ici, les étapes et l'adresse.
 */
export function WeighInLinkCard() {
  const { link, isLoading, address, create, remove } = useWeighInLink();
  const [stepsOpen, setStepsOpen] = useState<boolean | null>(null);
  const [confirming, setConfirming] = useState(false);

  if (isLoading) return <Skeleton className="mb-4 h-36 w-full rounded-3xl" aria-busy="true" />;

  if (!link) {
    return (
      <section aria-label="Pesées automatiques" className={`mb-4 ${PLAIN_CARD}`}>
        <p className={KICKER}>Pesées automatiques</p>
        <h3 className="mt-2 text-base font-bold leading-snug">Pèse-toi, c'est noté</h3>
        <p className={`mt-0.5 ${SOFT_TEXT}`}>
          Ton iPhone envoie ici le poids de ta balance RENPHO. Un réglage de 5 minutes, une seule
          fois.
        </p>
        <button
          type="button"
          disabled={create.isPending}
          onClick={() => create.mutate()}
          className={`${MAIN_BUTTON} mt-3 w-full`}
        >
          Commencer
        </button>
      </section>
    );
  }

  // Tant qu'aucune pesée n'est passée, les étapes restent sous les yeux.
  const open = stepsOpen ?? link.last_sample_at === null;
  return (
    <section aria-label="Pesées automatiques" className={`mb-4 ${PLAIN_CARD}`}>
      <p className={KICKER}>Pesées automatiques</p>
      <div role="status">
        <h3 className="mt-2 text-base font-bold leading-snug">
          {link.last_received_at
            ? `Dernier envoi le ${when(link.last_received_at)}`
            : "En attente de ta première pesée"}
        </h3>
        <p className={`mt-0.5 ${SOFT_TEXT}`}>
          {link.last_message ?? "Suis ces étapes sur ton iPhone, puis reviens ici."}
        </p>
      </div>

      <button
        type="button"
        aria-expanded={open}
        onClick={() => setStepsOpen(!open)}
        className="mt-1 flex min-h-[44px] w-full items-center justify-between text-[13.5px] font-bold"
      >
        Les étapes
        <ChevronDown
          aria-hidden
          className={`h-4 w-4 text-[#a9a9b8] transition-transform ${open ? "rotate-180" : ""}`}
        />
      </button>

      {open && (
        <>
          <ol className="flex flex-col gap-3.5 pb-1">
            <Step n={1} title="Vérifie l'app Santé">
              Cherche « Poids » : ta dernière pesée RENPHO doit y être. Sinon, touche ta photo,
              Apps, RENPHO, et active tout.
            </Step>
            <Step n={2} title="Crée l'automatisation">
              App Raccourcis, onglet Automatisation, <B>+</B>, puis <B>App</B>. Choisis RENPHO,
              coche seulement <B>Est fermé</B>, puis <B>Exécuter immédiatement</B>. Continue avec
              une automatisation vide.
            </Step>
            <Step n={3} title="Première action : tes poids">
              <B>Rechercher des échantillons de Santé</B>. Type : <B>Poids</B>. Filtre : Date de
              début, dans les <B>7 derniers jours</B>.
            </Step>
            <Step n={4} title="Deuxième action : l'envoi">
              <B>Obtenir le contenu de l'URL</B>. Colle ton adresse dans l'URL, à la place de la
              bulle s'il y en a une. Déplie la flèche : méthode <B>POST</B>, corps <B>JSON</B>.
              {address ? (
                <button
                  type="button"
                  onClick={() =>
                    navigator.clipboard.writeText(address).then(
                      () => toast.success("Adresse copiée"),
                      () => toast.error("Copie refusée par l'iPhone. Réessaie."),
                    )
                  }
                  className={`${MAIN_BUTTON} mt-2 w-full gap-2`}
                >
                  <Copy aria-hidden className="h-4 w-4" />
                  Copier mon adresse
                </button>
              ) : (
                <>
                  <button
                    type="button"
                    disabled={create.isPending}
                    onClick={() => create.mutate()}
                    className={`${SOFT_BUTTON} mt-2 w-full`}
                  >
                    Créer une adresse pour cet appareil
                  </button>
                  <span className="mt-1.5 block text-xs text-[#a9a9b8]">
                    L'ancienne ne marchera plus : remplace-la dans le raccourci.
                  </span>
                </>
              )}
            </Step>
            <Step n={5} title="Ajoute deux champs Texte au JSON">
              <Field name="poids">
                insère Échantillons de Santé, touche la bulle, choisis <B>Valeur</B>
              </Field>
              <Field name="date">
                la même bulle, avec <B>Date de début</B>
              </Field>
            </Step>
            <Step n={6} title="Essaie">
              Touche <B>▶</B> et réponds <B>Toujours autoriser</B>. Ta pesée s'affiche ici.
            </Step>
          </ol>
          <p className="mt-3 border-t border-white/[0.09] pt-2.5 text-xs leading-snug text-[#a9a9b8]">
            Avec la masse grasse : ajoute la même recherche pour « Pourcentage de graisse corporelle
            », puis deux champs, <Code>graisse</Code> (Valeur) et <Code>date_graisse</Code> (Date de
            début).
          </p>
          <button
            type="button"
            disabled={remove.isPending}
            onClick={() => {
              if (confirming) remove.mutate();
              setConfirming(!confirming);
            }}
            className="mt-1 min-h-[44px] text-xs font-semibold text-[#a9a9b8] underline"
          >
            {confirming ? "Confirmer : l'adresse ne marchera plus" : "Couper la réception"}
          </button>
        </>
      )}
    </section>
  );
}

const B = ({ children }: { children: ReactNode }) => (
  <strong className="font-semibold text-foreground">{children}</strong>
);

const Code = ({ children }: { children: ReactNode }) => (
  <code className="rounded bg-white/[0.09] px-1.5 py-0.5 font-mono text-[12px] text-foreground">
    {children}
  </code>
);

function Step({ n, title, children }: { n: number; title: string; children: ReactNode }) {
  return (
    <li className="flex gap-3">
      <span
        aria-hidden
        className="flex h-6 w-6 shrink-0 items-center justify-center rounded-full bg-white/[0.09] text-xs font-bold tabular-nums text-primary-bright"
      >
        {n}
      </span>
      <div className="min-w-0 flex-1">
        <h4 className="text-[13.5px] font-bold leading-6">{title}</h4>
        <div className={SOFT_TEXT}>{children}</div>
      </div>
    </li>
  );
}

const Field = ({ name, children }: { name: string; children: ReactNode }) => (
  <p className="mt-1">
    <Code>{name}</Code> : {children}
  </p>
);
