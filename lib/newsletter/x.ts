import { createHmac, randomBytes } from "node:crypto";

export interface XKeys {
  apiKey: string;
  apiSecret: string;
  accessToken: string;
  accessTokenSecret: string;
}

const encode = (s: string) =>
  encodeURIComponent(s).replace(/[!'()*]/g, (c) => `%${c.charCodeAt(0).toString(16).toUpperCase()}`);

/** Signature OAuth 1.0a. `params` : paramètres de requête ou de formulaire ; un corps JSON n'est pas signé. */
export function oauthHeader(
  method: string,
  url: string,
  keys: XKeys,
  params: Record<string, string> = {},
  nonce = randomBytes(16).toString("hex"),
  timestamp = Math.floor(Date.now() / 1000).toString(),
) {
  const oauth: Record<string, string> = {
    oauth_consumer_key: keys.apiKey,
    oauth_nonce: nonce,
    oauth_signature_method: "HMAC-SHA1",
    oauth_timestamp: timestamp,
    oauth_token: keys.accessToken,
    oauth_version: "1.0",
  };
  const joined = Object.entries({ ...params, ...oauth })
    .map(([k, v]) => `${encode(k)}=${encode(v)}`)
    .sort()
    .join("&");
  const base = [method.toUpperCase(), encode(url), encode(joined)].join("&");
  oauth.oauth_signature = createHmac("sha1", `${encode(keys.apiSecret)}&${encode(keys.accessTokenSecret)}`)
    .update(base)
    .digest("base64");
  return `OAuth ${Object.keys(oauth)
    .sort()
    .map((k) => `${encode(k)}="${encode(oauth[k])}"`)
    .join(", ")}`;
}

/** Erreur d'envoi. `posted` : ids déjà en ligne ; `rejected` : X a répondu non, donc rien de plus n'est parti. */
export class XError extends Error {
  posted: string[];
  rejected: boolean;
  constructor(message: string, posted: string[], rejected: boolean) {
    super(message);
    this.posted = posted;
    this.rejected = rejected;
  }
}

const ENDPOINT = "https://api.x.com/2/tweets";

export async function postThread(texts: string[], keys: XKeys, fetcher: typeof fetch = fetch) {
  const ids: string[] = [];
  for (const text of texts) {
    const body = ids.length > 0 ? { text, reply: { in_reply_to_tweet_id: ids[ids.length - 1] } } : { text };
    let res: Response;
    try {
      res = await fetcher(ENDPOINT, {
        method: "POST",
        headers: { Authorization: oauthHeader("POST", ENDPOINT, keys), "Content-Type": "application/json" },
        body: JSON.stringify(body),
        signal: AbortSignal.timeout(30_000),
      });
    } catch (e) {
      throw new XError(`X injoignable : ${String(e)}`, ids, false);
    }
    const payload = await res.text();
    if (!res.ok) throw new XError(`X a répondu ${res.status} : ${payload.slice(0, 400)}`, ids, res.status < 500);
    let id: unknown;
    try {
      id = JSON.parse(payload)?.data?.id;
    } catch {
      id = undefined;
    }
    if (typeof id !== "string") throw new XError("X a accepté le post sans rendre d'id", ids, false);
    ids.push(id);
  }
  return ids;
}
