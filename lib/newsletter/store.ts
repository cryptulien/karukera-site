import { existsSync, readFileSync, readdirSync } from "node:fs";
import { join } from "node:path";
import { issueProblems, type Issue } from "./issue.ts";

const DIR = join(process.cwd(), "content", "newsletter");

/** Tous les numéros, du plus récent au plus ancien. Un numéro invalide lève une erreur : le build échoue. */
export function allIssues(dir = DIR): Issue[] {
  if (!existsSync(dir)) return [];
  return readdirSync(dir)
    .filter((f) => f.endsWith(".json"))
    .map((f) => {
      const raw: unknown = JSON.parse(readFileSync(join(dir, f), "utf8"));
      const problems = issueProblems(raw, f.slice(0, -".json".length));
      if (problems.length > 0) throw new Error(`${f}\n- ${problems.join("\n- ")}`);
      return raw as Issue;
    })
    .sort((a, b) => b.date.localeCompare(a.date));
}

/** Les brouillons ne sortent qu'en local et sur les previews Vercel. */
export function visibleIssues(dir = DIR): Issue[] {
  const drafts = process.env.VERCEL_ENV === "preview" || process.env.NODE_ENV === "development";
  return allIssues(dir).filter((i) => drafts || i.status === "published");
}
