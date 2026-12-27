import { appendFileSync } from "node:fs";
import { spawnSync } from "node:child_process";
import { issueUrl, linkedInText, xThread, type Issue } from "../lib/newsletter/issue.ts";
import { allIssues } from "../lib/newsletter/store.ts";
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
  return [...x, "--- LinkedIn", linkedInText(issue)].join("\n");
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

async function publish(issues: Issue[]) {
  const issue = issues.find((i) => i.status === "published");
  if (!issue) return report("Aucun numéro publié : rien à envoyer.");
  const age = (Date.now() - Date.parse(`${issue.date}T00:00:00Z`)) / 86_400_000;
  if (age < 0 || age > MAX_AGE_DAYS)
    return report(`Le dernier numéro (${issue.date}) n'est pas de cette semaine : rien à envoyer.`);
  if (process.env.NEWSLETTER_PUBLISH !== "on")
    return report(`Essai à blanc, NEWSLETTER_PUBLISH n'est pas « on ».\n${describe(issue)}`);

  const keys = xKeys();
  const repo = process.env.GITHUB_REPOSITORY || stop("GITHUB_REPOSITORY manquant");
  const sha = process.env.GITHUB_SHA || stop("GITHUB_SHA manquant");
  await waitOnline(issue);

  const tag = `newsletter-x-${issue.date}`;
  if (!claim(repo, sha, tag)) return report(`${tag} existe déjà : ce numéro est parti, rien à envoyer.`);
  try {
    const ids = await postThread(xThread(issue), keys);
    report(`Fil X en ligne : https://x.com/i/status/${ids[0]}`);
  } catch (e) {
    if (e instanceof XError && e.rejected && e.posted.length === 0) {
      const freed = gh("-X", "DELETE", `repos/${repo}/git/refs/tags/${tag}`).ok;
      stop(`Rien n'est parti sur X. ${freed ? "Le job peut être relancé." : `Supprime le tag ${tag} avant de relancer.`}\n${e.message}`);
    }
    const posted = e instanceof XError ? e.posted : [];
    stop(`Fil X incomplet ou incertain, le tag ${tag} reste posé. Déjà en ligne : ${posted.join(", ") || "à vérifier"}\n${String(e)}`);
  }
  report(`--- LinkedIn, à publier par Julien\n${linkedInText(issue)}`);
}

const issues = allIssues();
if (command === "check") console.log(`${issues.length} numéro(s) valide(s).`);
else if (command === "preview") {
  const issue = issues.find((i) => i.date === wanted) ?? stop(`Numéro introuvable : ${wanted ?? "date manquante"}`);
  console.log(describe(issue));
} else if (command === "publish") await publish(issues);
else stop("Usage : npm run newsletter -- check | preview AAAA-MM-JJ | publish");
