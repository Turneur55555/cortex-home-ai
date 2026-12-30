// Appels aux modèles d'IA : Gemini 2.5 Flash, GPT-4o en secours pour les photos.
import { UserError } from "./edge.ts";

export interface AiTool {
  type: string;
  function: { name: string; description?: string; parameters: Record<string, unknown> };
}

export interface AiRequest {
  messages: Array<{ role: "system" | "user"; content: unknown }>;
  /** Outil par lequel le modèle est obligé de répondre. */
  tool?: AiTool;
  /** Réponse en JSON libre. */
  json?: boolean;
  temperature?: number;
  maxTokens?: number;
  timeoutMs?: number;
  model?: string;
}

interface AiMessage {
  content?: string | null;
  tool_calls?: Array<{ function: { arguments: string } }>;
}

const GEMINI = {
  name: "Gemini",
  url: "https://generativelanguage.googleapis.com/v1beta/openai/chat/completions",
  model: "gemini-2.5-flash",
  key: "GEMINI_API_KEY",
};

const OPENAI: typeof GEMINI = {
  name: "OpenAI",
  url: "https://api.openai.com/v1/chat/completions",
  model: "gpt-4o",
  key: "OPENAI_API_KEY",
};

function post(provider: typeof GEMINI, apiKey: string, request: AiRequest): Promise<Response> {
  const { tool } = request;
  return fetch(provider.url, {
    method: "POST",
    headers: { Authorization: `Bearer ${apiKey}`, "Content-Type": "application/json" },
    signal: AbortSignal.timeout(request.timeoutMs ?? 45_000),
    body: JSON.stringify({
      model: request.model ?? provider.model,
      messages: request.messages,
      ...(tool && {
        tools: [tool],
        tool_choice: { type: "function", function: { name: tool.function.name } },
      }),
      ...(request.json && { response_format: { type: "json_object" } }),
      temperature: request.temperature,
      max_tokens: request.maxTokens,
    }),
  });
}

/** Un modèle débordé (503) répond souvent l'instant d'après : délais conseillés par Google. */
const RETRY_DELAYS_MS = [1_000, 2_000, 4_000];

/** Seule une panne du service se retente : un quota atteint ou une demande refusée se répéterait. */
async function postUntilServed(...call: Parameters<typeof post>): Promise<Response> {
  for (const delay of RETRY_DELAYS_MS) {
    const res = await post(...call);
    if (res.status < 500) return res;
    console.error(`[ai] ${call[0].name} ${res.status}, nouvel essai dans ${delay} ms`);
    await res.body?.cancel();
    await new Promise((resolve) => setTimeout(resolve, delay));
  }
  return post(...call);
}

/** Requête brute à Gemini, pour les appelants qui traitent eux-mêmes les échecs. */
export const postGemini = (apiKey: string, request: AiRequest) => post(GEMINI, apiKey, request);

/** Statut de la `UserError` levée quand le modèle n'a pas répondu à temps. */
export const AI_TIMEOUT = 504;

const UNAVAILABLE = "Le service d'analyse IA est temporairement indisponible. Réessaie.";

async function ask(
  provider: typeof GEMINI,
  request: AiRequest,
  apiKey = Deno.env.get(provider.key),
): Promise<AiMessage> {
  if (!apiKey) throw new UserError("Service IA indisponible.", 500, `${provider.key} absente`);

  const res = await postUntilServed(provider, apiKey, request).catch((e) => {
    throw e?.name === "TimeoutError"
      ? new UserError("L'analyse IA a pris trop de temps. Réessaie.", AI_TIMEOUT, e)
      : new UserError(UNAVAILABLE, 502, e);
  });
  if (!res.ok) {
    const detail = `${provider.name} ${res.status} : ${(await res.text()).slice(0, 500)}`;
    if (res.status === 429) {
      throw new UserError(
        "Limite d'utilisation IA atteinte. Réessaie dans un instant.",
        429,
        detail,
      );
    }
    if (res.status === 402) throw new UserError("Crédits IA épuisés.", 402, detail);
    throw new UserError(UNAVAILABLE, 502, detail);
  }
  return (await res.json())?.choices?.[0]?.message ?? {};
}

/** Interroge Gemini. Lève une `UserError` lisible en cas d'échec. */
export const askGemini = (request: AiRequest, apiKey?: string) => ask(GEMINI, request, apiKey);

/** Comme `askGemini`, avec GPT-4o en secours si Gemini échoue et que sa clé est configurée. */
export async function askGeminiOrOpenAi(
  request: AiRequest,
  openAiMaxTokens: number,
): Promise<AiMessage> {
  try {
    return await ask(GEMINI, request);
  } catch (e) {
    if (!Deno.env.get(OPENAI.key)) throw e;
    console.error("[ai] Gemini en échec, essai OpenAI :", e instanceof UserError ? e.detail : e);
    return ask(OPENAI, { ...request, maxTokens: openAiMaxTokens });
  }
}

/** Arguments avec lesquels le modèle a appelé l'outil imposé ; `null` s'ils manquent ou sont illisibles. */
export function toolArguments(message: AiMessage): Record<string, unknown> | null {
  try {
    const args = JSON.parse(message.tool_calls?.[0]?.function.arguments ?? "null");
    return args && typeof args === "object" ? args : null;
  } catch {
    return null;
  }
}
