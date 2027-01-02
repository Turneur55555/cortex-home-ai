// Socle commun des fonctions serveur : CORS, réponses JSON, erreurs lisibles, utilisateur connecté,
// limite horaire.
import { createClient, type SupabaseClient } from "@supabase/supabase-js";
import { checkRateLimit, recordRateLimit } from "./rate-limit.ts";

/** Erreur dont le message s'affiche dans l'application ; `detail` reste dans les journaux. */
export class UserError extends Error {
  constructor(
    message: string,
    readonly status = 400,
    readonly detail?: unknown,
  ) {
    super(message);
  }
}

function corsHeaders(req: Request): Record<string, string> {
  const origin = req.headers.get("origin") ?? "";
  const isAllowed =
    /^https:\/\/[a-z0-9-]+\.lovable\.app$/.test(origin) ||
    /^https:\/\/[a-z0-9-]+\.lovableproject\.com$/.test(origin) ||
    /^http:\/\/localhost(:\d+)?$/.test(origin);
  return {
    "Access-Control-Allow-Origin": isAllowed ? origin : "https://cortex-home-ai.lovable.app",
    "Access-Control-Allow-Methods": "POST, OPTIONS",
    "Access-Control-Allow-Headers": "authorization, x-client-info, apikey, content-type",
    Vary: "Origin",
  };
}

interface ServeOptions {
  /** Message renvoyé quand une erreur imprévue survient. Par défaut : celui de l'erreur. */
  crash?: string;
  /** Répond toujours 200 : l'application lit le champ `error`. Sinon, le statut de l'erreur. */
  alwaysOk?: boolean;
  /** Champs joints à toute réponse d'erreur. */
  errorFields?: Record<string, unknown>;
  /** Répond une phrase au lieu de JSON : un raccourci de l'iPhone l'affiche telle quelle. */
  asText?: boolean;
}

/** Démarre la fonction : `handler` renvoie le corps de la réponse, ou lève une `UserError`. */
export function serve(
  name: string,
  options: ServeOptions,
  handler: (req: Request) => Promise<unknown>,
): void {
  Deno.serve(async (req) => {
    const headers = corsHeaders(req);
    if (req.method === "OPTIONS") return new Response(null, { headers });
    const sentence = (text: unknown, status = 200) =>
      new Response(String(text), {
        headers: { ...headers, "Content-Type": "text/plain; charset=utf-8" },
        status,
      });
    try {
      const body = await handler(req);
      return options.asText ? sentence(body) : Response.json(body, { headers });
    } catch (e) {
      const known = e instanceof UserError;
      const message = known
        ? e.message
        : (options.crash ?? (e instanceof Error ? e.message : "Erreur inconnue"));
      console.error(`[${name}]`, message, known ? (e.detail ?? "") : e);
      const status = options.alwaysOk ? 200 : known ? e.status : 500;
      return options.asText
        ? sentence(message, status)
        : Response.json({ ...options.errorFields, error: message }, { headers, status });
    }
  });
}

/** L'utilisateur connecté : son client (soumis à la RLS) et son identifiant. */
export async function requireUser(
  req: Request,
): Promise<{ supa: SupabaseClient; userId: string; email: string }> {
  const supa = createClient(
    Deno.env.get("SUPABASE_URL")!,
    Deno.env.get("SUPABASE_PUBLISHABLE_KEY") ?? Deno.env.get("SUPABASE_ANON_KEY")!,
    { global: { headers: { Authorization: req.headers.get("Authorization") ?? "" } } },
  );
  const { data, error } = await supa.auth.getUser();
  if (error || !data.user) {
    throw new UserError("Non authentifié — reconnecte-toi.", 401, error?.message);
  }
  return { supa, userId: data.user.id, email: data.user.email ?? "" };
}

/** Client service_role : contourne la RLS, réservé aux écritures que l'utilisateur n'a pas le droit de faire. */
export function adminClient(): SupabaseClient {
  return createClient(Deno.env.get("SUPABASE_URL")!, Deno.env.get("SUPABASE_SERVICE_ROLE_KEY")!);
}

/**
 * L'empreinte de la clé que porte l'adresse appelée par un raccourci de l'iPhone, qui n'a pas de session.
 * La base ne connaît qu'elle (`weigh_in_links`, `scan_links`).
 */
export async function addressKeyHash(req: Request): Promise<string> {
  const key = new URL(req.url).pathname.split("/").pop() ?? "";
  const digest = await crypto.subtle.digest("SHA-256", new TextEncoder().encode(key));
  return Array.from(new Uint8Array(digest), (b) => b.toString(16).padStart(2, "0")).join("");
}

/** Corps JSON de la requête. */
export async function readBody(req: Request): Promise<Record<string, unknown>> {
  try {
    return (await req.json()) ?? {};
  } catch (e) {
    throw new UserError("Corps invalide (JSON attendu).", 400, e);
  }
}

/**
 * Refuse l'appel au-delà de `max` par heure. Renvoie la fonction qui compte celui-ci, à appeler une
 * fois l'opération réussie (un échec n'est pas décompté).
 */
export async function limitPerHour(
  supa: SupabaseClient,
  userId: string,
  action: string,
  max: number,
): Promise<() => Promise<void>> {
  const { ok } = await checkRateLimit(supa, userId, action, max);
  if (!ok) throw new UserError(`Limite atteinte (${max} par heure). Réessaie plus tard.`, 429);
  return () => recordRateLimit(supa, userId, action);
}

/** Image envoyée en base64 par l'application, vérifiée, en data-URI. */
export function imageDataUri(b64: unknown, mime: unknown, label = "Image"): string {
  if (typeof b64 !== "string" || b64.length < 100) {
    throw new UserError(`${label} manquante ou invalide.`);
  }
  if (b64.length > 12_000_000) {
    throw new UserError(`${label} trop volumineuse (max ~9 Mo). Réduis la qualité.`);
  }
  const type = typeof mime === "string" && mime.startsWith("image/") ? mime : "image/jpeg";
  return `data:${type};base64,${b64}`;
}

/** Texte libre de l'utilisateur, débarrassé de ce qui pourrait détourner un prompt, et borné. */
export function promptText(value: unknown, max: number): string {
  if (typeof value !== "string") return "";
  // eslint-disable-next-line no-control-regex -- plage de contrôle volontaire (anti-injection)
  const text = value.replace(/[\u0000-\u001F\u007F<>]/g, " ");
  return text.trim().slice(0, max);
}
