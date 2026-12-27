import { appendFileSync, readFileSync } from "node:fs";
import { spawnSync } from "node:child_process";
import { issueUrl, linkedInText, xShortThread, xThread, type Issue } from "../lib/newsletter/issue.ts";
import { allIssues } from "../lib/newsletter/store.ts";
import { findProfile, uploadText, UploadPostError, type Network } from "../lib/newsletter/upload-post.ts";
import { postThread, XError, type XKeys } from "../lib/newsletter/x.ts";

const MAX_AGE_DAYS = 3;
const [command, wanted] = process.argv.slice(2);

function stop(message: string): never {
  console.error(message);
  process.exit(1);
}

function report(text: string) {
  console.log(text);
  if (process.env.GITHUB_STEP_SUMMARY) appendFileSync(process.env.GITHUB_STEP_SUMMARY, `${text}\n`);
}

function describe(issue: Issue) {
  const x = xThread(issue).map((t, i) => `--- X ${i + 1}\n${t}`);
  const short = xShortThread(issue)?.map((t, i) => `--- X court ${i + 1}\n${t}`) ?? ["--- X court : absent"];
  return [...x, ...short, "--- LinkedIn", linkedInText(issue)].join("\n");
}

/** `gh api` ; renvoie le code de sortie et la sortie, sans lever. */
function gh(...args: string[]) {
  const r = spawnSync("gh", ["api", ...args], { encoding: "utf8" });
  return { ok: r.status === 0, output: `${r.stdout ?? ""}${r.stderr ?? ""}` };
}

/** Pose le tag qui réserve l'envoi. Renvoie false si le numéro a déjà été réservé. */
function claim(repo: string, sha: string, tag: string) {
  const r = gh(`repos/${repo}/git/refs`, "-f", `ref=refs/tags/${tag}`, "-f", `sha=${sha}`);
  if (r.ok) return true;
  if (r.output.includes("Reference already exists")) return false;
  return stop(`Impossible de poser le tag ${tag}, rien n'est envoyé : ${r.output}`);
}

async function waitOnline(issue: Issue) {
  const url = issueUrl(issue.date);
  for (let i = 0; i < 40; i++) {
    try {
      const res = await fetch(url, { signal: AbortSignal.timeout(15_000), cache: "no-store" });
      if (res.ok && (await res.text()).includes(`data-issue="${issue.date}"`)) return;
    } catch {
      // déploiement en cours : on réessaie
    }
    await new Promise((r) => setTimeout(r, 15_000));
  }
  stop(`${url} n'est pas en ligne après 10 minutes, rien n'est envoyé.`);
}

function xKeys(): XKeys {
  const read = (name: string) => process.env[name] || stop(`Secret manquant : ${name}`);
  return {
    apiKey: read("X_API_KEY"),
    apiSecret: read("X_API_SECRET"),
    accessToken: read("X_ACCESS_TOKEN"),
    accessTokenSecret: read("X_ACCESS_TOKEN_SECRET"),
  };
}

/** Date du numéro que Julien a accepté de publier sur LinkedIn. */
function approvedForLinkedIn() {
  try {
    return readFileSync("content/newsletter/linkedin-ok.txt", "utf8").trim();
  } catch {
    return null;
  }
}

type Sender = () => Promise<string | null>;

/** Prépare l'envoi : tout ce qui peut échouer sans risque passe avant la pose du tag. */
async function sender(issue: Issue, network: Network): Promise<Sender | null> {
  const apiKey = process.env.UPLOAD_POST_API_KEY;
  if (apiKey) {
    const text = network === "x" ? xShortThread(issue)?.join("\n\n") : linkedInText(issue);
    if (!text) return null;
    const user = await findProfile(network, { apiKey });
    const post = { network, user, text, link: issueUrl(issue.date), key: `psykera-${network}-${issue.date}` };
    return () => uploadText(post, { apiKey });
  }
  if (network === "x" && process.env.X_API_KEY) {
    const keys = xKeys();
    return async () => `https://x.com/i/status/${(await postThread(xThread(issue), keys))[0]}`;
  }
  return null;
}

async function publish(issues: Issue[], network: Network) {
  const issue = issues.find((i) => i.status === "published");
  if (!issue) return report("Aucun numéro publié : rien à envoyer.");
  const age = (Date.now() - Date.parse(`${issue.date}T00:00:00Z`)) / 86_400_000;
  if (age < 0 || age > MAX_AGE_DAYS)
    return report(`Le dernier numéro (${issue.date}) n'est pas de cette semaine : rien à envoyer.`);

  if (network === "linkedin" && approvedForLinkedIn() !== issue.date)
    return report(`Julien n'a pas encore donné son accord pour LinkedIn (${issue.date}) : rien à envoyer.`);

  const send = await sender(issue, network);
  if (!send) return report(`Aucun accès ou aucun texte pour ${network} : essai à blanc.\n${describe(issue)}`);
  const repo = process.env.GITHUB_REPOSITORY || stop("GITHUB_REPOSITORY manquant");
  const sha = process.env.GITHUB_SHA || stop("GITHUB_SHA manquant");
  await waitOnline(issue);

  const tag = `newsletter-${network}-${issue.date}`;
  if (!claim(repo, sha, tag)) return report(`${tag} existe déjà : ce numéro est parti, rien à envoyer.`);
  try {
    report(`En ligne sur ${network} : ${(await send()) ?? "adresse non rendue par le service"}`);
  } catch (e) {
    const nothingSent =
      (e instanceof XError && e.rejected && e.posted.length === 0) || (e instanceof UploadPostError && e.rejected);
    if (nothingSent) {
      const freed = gh("-X", "DELETE", `repos/${repo}/git/refs/tags/${tag}`).ok;
      stop(`Rien n'est parti sur ${network}. ${freed ? "Le job peut être relancé." : `Supprime le tag ${tag} avant de relancer.`}\n${String(e)}`);
    }
    const posted = e instanceof XError ? e.posted : [];
    stop(`Envoi incomplet ou incertain sur ${network}, le tag ${tag} reste posé. Déjà en ligne : ${posted.join(", ") || "à vérifier"}\n${String(e)}`);
  }
}

const issues = allIssues();
if (command === "check") console.log(`${issues.length} numéro(s) valide(s).`);
else if (command === "preview") {
  const issue = issues.find((i) => i.date === wanted) ?? stop(`Numéro introuvable : ${wanted ?? "date manquante"}`);
  console.log(describe(issue));
} else if (command === "x" || command === "linkedin") await publish(issues, command);
else stop("Usage : npm run newsletter -- check | preview AAAA-MM-JJ | x | linkedin");
