/** Client Upload-Post (docs.upload-post.com), limité aux posts texte. */

const API = "https://api.upload-post.com/api";
const POLLS = 30;

export type Network = "x" | "linkedin";

/** `rejected` : le service a refusé avant tout envoi, on peut réessayer. Sinon l'issue est incertaine. */
export class UploadPostError extends Error {
  rejected: boolean;
  constructor(message: string, rejected: boolean) {
    super(message);
    this.rejected = rejected;
  }
}

export interface UploadPostOptions {
  apiKey: string;
  fetcher?: typeof fetch;
  pause?: (ms: number) => Promise<void>;
}

type Json = Record<string, unknown>;
const isJson = (v: unknown): v is Json => typeof v === "object" && v !== null && !Array.isArray(v);

async function call(path: string, { apiKey, fetcher = fetch }: UploadPostOptions, init: RequestInit = {}) {
  let res: Response;
  try {
    res = await fetcher(`${API}${path}`, {
      ...init,
      headers: { ...init.headers, Authorization: `Apikey ${apiKey}` },
      signal: AbortSignal.timeout(90_000),
    });
  } catch (e) {
    throw new UploadPostError(`Upload-Post injoignable : ${String(e)}`, false);
  }
  const text = await res.text();
  if (!res.ok)
    throw new UploadPostError(`Upload-Post a répondu ${res.status} : ${text.slice(0, 400)}`, res.status < 500);
  try {
    const body: unknown = JSON.parse(text);
    if (isJson(body)) return body;
  } catch {
    // traité juste après
  }
  throw new UploadPostError(`Réponse illisible d'Upload-Post : ${text.slice(0, 200)}`, false);
}

/** Le seul profil du compte où ce réseau est connecté. */
export async function findProfile(network: Network, options: UploadPostOptions) {
  const { profiles } = await call("/uploadposts/users", options);
  const names = (Array.isArray(profiles) ? profiles : [])
    .filter((p) => isJson(p) && isJson(p.social_accounts) && Boolean(p.social_accounts[network]))
    .map((p) => String(p.username));
  if (names.length !== 1)
    throw new UploadPostError(`${names.length} profil(s) Upload-Post avec ${network} connecté, il en faut un seul.`, true);
  return names[0];
}

/** Résultat final d'un réseau : l'URL du post, ou null si le service ne l'a pas rendue. */
function settle(network: Network, result: Json) {
  const detail = JSON.stringify(result).slice(0, 400);
  if (result.skipped === true || detail.includes("x_daily_budget_reached"))
    throw new UploadPostError(`Rien n'est parti sur ${network} : ${detail}`, true);
  if (result.success !== true) throw new UploadPostError(`Échec sur ${network} : ${detail}`, false);
  const url = result.post_url ?? result.url;
  return typeof url === "string" ? url : null;
}

/** Publie un texte sur un réseau et attend le résultat final. `key` rend l'appel idempotent. */
export async function uploadText(
  post: { network: Network; user: string; text: string; link?: string; key: string },
  options: UploadPostOptions,
) {
  const { network, user, text, link, key } = post;
  const pause = options.pause ?? ((ms: number) => new Promise<void>((r) => setTimeout(r, ms)));
  const form = new FormData();
  form.set("user", user);
  form.set("platform[]", network);
  form.set("title", text);
  form.set("request_id", key);
  if (network === "linkedin" && link) form.set("linkedin_link_url", link);

  const sent = await call("/upload_text", options, {
    method: "POST",
    headers: { "Idempotency-Key": key },
    body: form,
  });
  if (isJson(sent.results) && isJson(sent.results[network])) return settle(network, sent.results[network]);

  // Au-delà de 59 secondes, le service finit en arrière-plan.
  const id = typeof sent.request_id === "string" ? sent.request_id : key;
  for (let i = 0; i < POLLS; i++) {
    await pause(10_000);
    let status: Json;
    try {
      status = await call(`/uploadposts/status?request_id=${encodeURIComponent(id)}`, options);
    } catch {
      continue; // l'envoi est parti : une erreur de lecture ne dit rien de son issue
    }
    if (!["completed", "failed", "retryable"].includes(String(status.status))) continue;
    const results = Array.isArray(status.results) ? status.results : [];
    const mine = results.find((r) => isJson(r) && r.platform === network);
    if (isJson(mine)) return settle(network, mine);
    throw new UploadPostError(`Aucun résultat pour ${network} : ${JSON.stringify(status).slice(0, 400)}`, false);
  }
  throw new UploadPostError(`Pas de résultat final pour ${network} après 5 minutes (${id}).`, false);
}
