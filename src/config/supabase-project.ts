/**
 * SOURCE DE VÉRITÉ UNIQUE — la SEULE base autorisée est `bcwfvpwxzlmkxobvbtzp`
 * (décision produit du 31/07/2026).
 *
 * Valeurs épinglées volontairement : Lovable Cloud injecte à chaque build des variables
 * `VITE_SUPABASE_*` qui pointent vers une AUTRE instance, dans un `.env` généré et gitignoré,
 * impossible à corriger durablement. Aperçu, publication et CI parlent ainsi à la même base.
 *
 * Ce ne sont pas des secrets : URL publique et clé anon publiable (la sécurité repose sur le RLS).
 */

export const SUPABASE_PROJECT_REF = "bcwfvpwxzlmkxobvbtzp";

export const SUPABASE_URL = `https://${SUPABASE_PROJECT_REF}.supabase.co`;

export const SUPABASE_PUBLISHABLE_KEY =
  "eyJhbGciOiJIUzI1NiIsInR5cCI6IkpXVCJ9.eyJpc3MiOiJzdXBhYmFzZSIsInJlZiI6ImJjd2Z2cHd4emxta3hvYnZidHpwIiwicm9sZSI6ImFub24iLCJpYXQiOjE3Nzg5MjU5NzgsImV4cCI6MjA5NDUwMTk3OH0.wYsoYUMaYDuEv91TbpFBz3fAGTAXO6eh3vHuWrLbsek";

/** Clé de stockage de session, dérivée du projet officiel. */
export const SUPABASE_AUTH_STORAGE_KEY = `sb-${SUPABASE_PROJECT_REF}-auth-token`;
