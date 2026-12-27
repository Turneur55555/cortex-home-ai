import { useState } from "react";
import { AlertTriangle, CloudCheck, CloudUpload, WifiOff, type LucideIcon } from "lucide-react";
import { SyncQueueSheet } from "@/components/shared/SyncQueueSheet";
import { Row, type RowTone } from "@/components/shared/Rows";
import { useOfflineSync } from "@/hooks/useOfflineSync";
import { summarizeSyncQueue, type SyncSummaryTone } from "@/lib/offline/syncQueueSummary";

/**
 * Ligne « Synchronisation » des Réglages — SEUL point d'accès au panneau détaillé (`SyncQueueSheet`)
 * depuis l'audit UI du 01/09/2026 : avant, un indicateur flottant s'affichait par-dessus n'importe
 * quel écran après presque chaque geste. La synchronisation est une fonctionnalité SECONDAIRE, elle
 * n'interrompt jamais.
 *
 * Aucune logique de synchronisation ici : on lit `useOfflineSync()` (source unique) et on réutilise
 * `SyncQueueSheet` tel quel — opérations, erreurs, « Réessayer », « Retirer de la file », conflits.
 */
const TONES: Record<SyncSummaryTone, { icon: LucideIcon; tone: RowTone }> = {
  ok: { icon: CloudCheck, tone: "ok" },
  syncing: { icon: CloudUpload, tone: "plain" },
  pending: { icon: CloudUpload, tone: "plain" },
  offline: { icon: WifiOff, tone: "plain" },
  warning: { icon: AlertTriangle, tone: "plain" },
  attention: { icon: AlertTriangle, tone: "attention" },
};

export function SyncStatusCard() {
  const sync = useOfflineSync();
  const [open, setOpen] = useState(false);
  const { label, detail, tone } = summarizeSyncQueue({
    isOnline: sync.isOnline,
    isSyncing: sync.isSyncing,
    pendingCount: sync.pendingCount,
    failedCount: sync.failedCount,
    blockedCount: sync.blockedCount,
    conflictCount: sync.conflicts.length,
  });
  const calm = tone === "ok" || tone === "syncing";

  return (
    <>
      <Row
        icon={TONES[tone].icon}
        title="Synchronisation"
        // Tout va bien : un mot suffit. Sinon la phrase entière, jamais coupée.
        detail={calm ? undefined : [label, detail].filter(Boolean).join(". ")}
        value={
          calm ? (
            label
          ) : tone === "attention" ? (
            <span
              data-testid="sync-attention-dot"
              className="block h-2 w-2 rounded-full bg-destructive"
            />
          ) : undefined
        }
        tone={TONES[tone].tone}
        onClick={() => setOpen(true)}
      />
      {open && <SyncQueueSheet onClose={() => setOpen(false)} sync={sync} />}
    </>
  );
}
