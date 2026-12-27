import { useState } from "react";
import { KeyRound, LogOut, Mail } from "lucide-react";
import { toast } from "sonner";
import { useNavigate } from "@tanstack/react-router";
import { useQueryClient } from "@tanstack/react-query";
import { useAuth } from "@/hooks/use-auth";
import { supabase } from "@/integrations/supabase/client";
import { AppSheet } from "@/components/profile/AppSheet";
import { OneFieldForm } from "@/components/profile/OneFieldForm";
import { SignOutSyncGuardDialog } from "@/components/profile/SignOutSyncGuardDialog";
import { Row, Rows } from "@/components/shared/Rows";
import {
  attemptSyncBeforeSignOut,
  getOfflineSignOutSummary,
  hasUnresolvedOfflineWork,
  type OfflineSignOutSummary,
} from "@/lib/offline/signOutGuard";

const EMAIL = /^[^@\s]+@[^@\s]+\.[^@\s]+$/;
const PASSWORD_MIN = 8;

/** Réglages › Ton compte. */
export function SecurityPanel() {
  const { user, signOut } = useAuth();
  const navigate = useNavigate();
  const qc = useQueryClient();
  const [sheet, setSheet] = useState<"email" | "password" | null>(null);
  const close = () => setSheet(null);
  // CHANTIER 4 (MAJ-04) — non-`null` quand `signOut()` purgerait des
  // opérations/conflits non résolus : le dialogue de confirmation est alors
  // affiché AVANT tout appel à `signOut()` (qui, lui, n'a pas changé — il
  // continue de purger `syncQueue`/`conflicts`, cf. `hooks/use-auth.tsx`).
  const [signOutGuard, setSignOutGuard] = useState<OfflineSignOutSummary | null>(null);
  const [syncingBeforeSignOut, setSyncingBeforeSignOut] = useState(false);

  const changePassword = async (password: string) => {
    const { error } = await supabase.auth.updateUser({ password });
    if (error) return "Impossible de changer le mot de passe. Essaie-en un autre.";
    toast.success("Mot de passe changé");
    close();
  };

  const changeEmail = async (email: string) => {
    const { error } = await supabase.auth.updateUser({ email: email.toLowerCase() });
    if (error) return `Impossible de changer l'adresse : ${error.message}`;
    toast.success("Un lien de confirmation est parti aux deux adresses");
    close();
  };

  const performSignOut = async () => {
    await qc.cancelQueries();
    qc.clear();
    await signOut();
    toast.success("Déconnecté");
    navigate({ to: "/login", replace: true });
  };

  /**
   * Point d'entrée du bouton « Se déconnecter ». Ne purge JAMAIS
   * silencieusement : cas 1 (aucune opération) et cas 2 (opérations déjà
   * résolues) partent directement, tout le reste ouvre la confirmation
   * (section 3 du chantier).
   */
  const handleSignOut = async () => {
    const userId = user?.id ?? null;
    if (!userId) {
      await performSignOut();
      return;
    }
    const summary = await getOfflineSignOutSummary(userId);
    if (!hasUnresolvedOfflineWork(summary)) {
      await performSignOut();
      return;
    }
    setSignOutGuard(summary);
  };

  /** « Synchroniser d'abord » : réutilise le moteur existant, ne déconnecte
   * que si tout est effectivement résolu après la passe. */
  const handleSyncFirst = async () => {
    const userId = user?.id ?? null;
    if (!userId) return;
    setSyncingBeforeSignOut(true);
    const remaining = await attemptSyncBeforeSignOut(userId);
    setSyncingBeforeSignOut(false);
    if (!hasUnresolvedOfflineWork(remaining)) {
      setSignOutGuard(null);
      await performSignOut();
      return;
    }
    // Toujours quelque chose en attente (bloqué / conflit / échec persistant) :
    // on reste connecté et on explique pourquoi, avec l'état à jour.
    setSignOutGuard(remaining);
    toast.info("Certaines actions restent en attente : tu es toujours connecté.");
  };

  /** « Se déconnecter quand même », après confirmation explicite dans le dialogue. */
  const handleSignOutAnyway = async () => {
    setSignOutGuard(null);
    await performSignOut();
  };

  return (
    <>
      <Rows title="Ton compte">
        <Row
          icon={Mail}
          title="Adresse email"
          detail={<span className="block truncate">{user?.email}</span>}
          onClick={() => setSheet("email")}
        />
        <Row icon={KeyRound} title="Mot de passe" onClick={() => setSheet("password")} />
        <Row icon={LogOut} title="Se déconnecter" danger onClick={() => void handleSignOut()} />
      </Rows>

      <AppSheet
        open={sheet === "email"}
        onOpenChange={close}
        title="Adresse email"
        description="Un lien de confirmation part à l'ancienne et à la nouvelle adresse. Rien ne change avant."
        size="compact"
      >
        <OneFieldForm
          label="Ta nouvelle adresse"
          type="email"
          autoComplete="email"
          placeholder="nouvelle@adresse.fr"
          action="Envoyer la confirmation"
          check={(text) =>
            !EMAIL.test(text)
              ? "Cette adresse n'est pas complète."
              : text.toLowerCase() === user?.email
                ? "C'est déjà ton adresse."
                : null
          }
          onSave={changeEmail}
        />
      </AppSheet>
      <AppSheet
        open={sheet === "password"}
        onOpenChange={close}
        title="Mot de passe"
        size="compact"
      >
        <OneFieldForm
          label={`Ton nouveau mot de passe, ${PASSWORD_MIN} caractères au moins`}
          type="password"
          autoComplete="new-password"
          check={(text) =>
            text.length < PASSWORD_MIN ? `Il faut ${PASSWORD_MIN} caractères au moins.` : null
          }
          onSave={changePassword}
        />
      </AppSheet>

      {signOutGuard && (
        <SignOutSyncGuardDialog
          summary={signOutGuard}
          busy={syncingBeforeSignOut}
          onSyncFirst={handleSyncFirst}
          onSignOutAnyway={handleSignOutAnyway}
          onCancel={() => setSignOutGuard(null)}
        />
      )}
    </>
  );
}
