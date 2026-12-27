/** Format d'un numéro, règles de contrôle et textes dérivés. Sans dépendance : partagé par le site et le script. */

export interface Source {
  id: string;
  title: string;
  publisher: string;
  year: number;
  url: string;
  doi?: string;
  pmid?: string;
  preprint: boolean;
}

export interface Section {
  heading: string;
  paragraphs: string[]; // supporte **gras**
  sources: string[];
}

export interface Issue {
  number: number;
  date: string; // AAAA-MM-JJ, aussi le slug
  status: "draft" | "published";
  title: string;
  excerpt: string;
  sections: Section[];
  sources: Source[];
  /** `x_court` : un ou deux posts sans lien, pour Upload-Post ; `x` : le fil avec liens, pour l'API X. */
  social: { x: string[]; x_court?: string[]; linkedin: string };
}

export const NEWSLETTER_NAME = "Psykera";
export const MAX_WORDS = 1200;
export const X_LIMIT = 280;
const X_URL_LENGTH = 23;
const LINKEDIN_LIMIT = 3000;

export const SITE_NOTICE =
  "Rédigé et publié automatiquement par IA, sans relecture humaine. Vérifie la source avant toute décision clinique.";
const X_NOTICE = `${NEWSLETTER_NAME}, rédigé et publié par une IA.`;
const X_SITE = "Sources et numéro complet sur Karukera.";
const LINKEDIN_NOTICE = `${NEWSLETTER_NAME}, veille rédigée automatiquement par IA. Sources dans le numéro.`;

export function issueUrl(date: string) {
  return `https://karukera.xyz/fr/newsletter/${date}`;
}

export function countWords(issue: Issue) {
  return issue.sections
    .flatMap((s) => [s.heading, ...s.paragraphs])
    .join(" ")
    .split(/\s+/)
    .filter(Boolean).length;
}

export function readingMinutes(issue: Issue) {
  return Math.max(1, Math.round(countWords(issue) / 230));
}

/** Longueur au sens de X : une URL compte 23, un caractère hors plages latines et ponctuation compte 2. */
export function xLength(text: string) {
  const urls = text.match(/https?:\/\/\S+/g) ?? [];
  let length = urls.length * X_URL_LENGTH;
  for (const char of text.replace(/https?:\/\/\S+/g, "").normalize("NFC")) {
    const c = char.codePointAt(0)!;
    const light =
      c <= 4351 || (c >= 8192 && c <= 8205) || (c >= 8208 && c <= 8223) || (c >= 8242 && c <= 8247);
    length += light ? 1 : 2;
  }
  return length;
}

/** La mention IA va dans le premier post, le seul que tout le monde voit ; le lien va dans le dernier. */
export function xThread(issue: Issue) {
  const posts = issue.social.x.map((t) => t.trim());
  posts[0] = `${posts[0]}\n\n${X_NOTICE}`;
  posts[posts.length - 1] = `${posts[posts.length - 1]}\n\n${issueUrl(issue.date)}`;
  return posts;
}

/** Version courte sans lien. Un saut de ligne simple garde la mention dans le même post : Upload-Post coupe aux paragraphes. */
export function xShortThread(issue: Issue) {
  const posts = issue.social.x_court?.map((t) => t.trim());
  if (!posts) return null;
  posts[0] = `${posts[0]}\n${X_NOTICE}`;
  posts[posts.length - 1] = `${posts[posts.length - 1]}\n${X_SITE}`;
  return posts;
}

export function linkedInText(issue: Issue) {
  return `${issue.social.linkedin.trim()}\n\n${issueUrl(issue.date)}\n\n${LINKEDIN_NOTICE}`;
}

function isRecord(v: unknown): v is Record<string, unknown> {
  return typeof v === "object" && v !== null && !Array.isArray(v);
}

function isText(v: unknown): v is string {
  return typeof v === "string" && v.trim().length > 0;
}

function isTextList(v: unknown): v is string[] {
  return Array.isArray(v) && v.length > 0 && v.every(isText);
}

function isRealDate(v: unknown): v is string {
  if (typeof v !== "string" || !/^\d{4}-\d{2}-\d{2}$/.test(v)) return false;
  const d = new Date(`${v}T00:00:00Z`);
  return !Number.isNaN(d.getTime()) && d.toISOString().slice(0, 10) === v;
}

function isHttps(v: unknown) {
  if (typeof v !== "string") return false;
  try {
    return new URL(v).protocol === "https:";
  } catch {
    return false;
  }
}

function shortProblems(issue: Issue): string[] {
  const raw: unknown = issue.social.x_court;
  if (!isTextList(raw) || raw.length > 2) return ["x_court : un ou deux posts"];
  const out: string[] = [];
  if (raw.some((t) => /\n/.test(t.trim()))) out.push("x_court : pas de saut de ligne");
  if (raw.some((t) => /https?:|www\.|\b[a-z0-9-]+\.(com|org|net|fr|xyz|io|gov)\b/i.test(t)))
    out.push("x_court : ni lien ni nom de domaine, Upload-Post les retire");
  const posts = xShortThread(issue)!;
  posts.forEach((t, i) => {
    if (xLength(t) > X_LIMIT) out.push(`x_court ${i + 1} : ${xLength(t)} caractères, ${X_LIMIT} maximum`);
  });
  if (posts.length === 2 && xLength(posts.join("\n\n")) <= X_LIMIT)
    out.push("x_court : deux posts trop courts seraient fusionnés, n'en écrire qu'un");
  return out;
}

/** Liste des problèmes d'un numéro. Vide : le numéro peut partir. */
export function issueProblems(raw: unknown, fileDate: string): string[] {
  if (!isRecord(raw)) return ["le fichier n'est pas un objet JSON"];
  const out: string[] = [];

  if (!Number.isInteger(raw.number) || (raw.number as number) < 0) out.push("number : entier attendu");
  if (!isRealDate(raw.date)) out.push("date : AAAA-MM-JJ attendu");
  else if (raw.date !== fileDate) out.push(`date : ${raw.date} ne correspond pas au fichier ${fileDate}`);
  if (raw.status !== "draft" && raw.status !== "published") out.push("status : draft ou published");
  if (!isText(raw.title)) out.push("title manquant");
  if (!isText(raw.excerpt)) out.push("excerpt manquant");
  else if (raw.excerpt.length > 300) out.push("excerpt : 300 caractères maximum");

  const known = new Set<string>();
  if (!Array.isArray(raw.sources) || raw.sources.length === 0) out.push("sources : au moins une");
  else
    raw.sources.forEach((s: unknown, i) => {
      if (!isRecord(s) || !isText(s.id)) return void out.push(`source ${i + 1} : id manquant`);
      if (known.has(s.id)) out.push(`source ${s.id} : id en double`);
      known.add(s.id);
      if (!isText(s.title) || !isText(s.publisher)) out.push(`source ${s.id} : title et publisher requis`);
      if (!Number.isInteger(s.year)) out.push(`source ${s.id} : year manquant`);
      if (!isHttps(s.url)) out.push(`source ${s.id} : URL https attendue`);
      if (typeof s.preprint !== "boolean") out.push(`source ${s.id} : preprint doit valoir true ou false`);
    });

  const cited = new Set<string>();
  let sectionsOk = Array.isArray(raw.sections) && raw.sections.length > 0;
  if (!sectionsOk) out.push("sections : au moins une");
  else
    (raw.sections as unknown[]).forEach((s, i) => {
      if (!isRecord(s) || !isText(s.heading) || !isTextList(s.paragraphs)) {
        sectionsOk = false;
        return void out.push(`section ${i + 1} : heading et paragraphs requis`);
      }
      if (s.paragraphs.some((p) => /https?:\/\/|<[a-z/]/i.test(p)))
        out.push(`section « ${s.heading} » : ni lien ni HTML dans le texte`);
      if (!isTextList(s.sources)) return void out.push(`section « ${s.heading} » : aucune source`);
      for (const id of s.sources) {
        cited.add(id);
        if (!known.has(id)) out.push(`section « ${s.heading} » : source ${id} inconnue`);
      }
    });
  for (const id of known) if (!cited.has(id)) out.push(`source ${id} : jamais citée`);
  if (sectionsOk) {
    const words = countWords(raw as unknown as Issue);
    if (words > MAX_WORDS) out.push(`${words} mots, ${MAX_WORDS} maximum`);
  }

  const social = raw.social;
  if (!isRecord(social) || !isTextList(social.x) || !isText(social.linkedin))
    out.push("social : x (liste de posts) et linkedin requis");
  else if (isRealDate(raw.date)) {
    const issue = raw as unknown as Issue;
    xThread(issue).forEach((t, i) => {
      if (xLength(t) > X_LIMIT) out.push(`post X ${i + 1} : ${xLength(t)} caractères, ${X_LIMIT} maximum`);
    });
    if (social.x_court !== undefined) out.push(...shortProblems(issue));
    if (linkedInText(issue).length > LINKEDIN_LIMIT) out.push(`LinkedIn : ${LINKEDIN_LIMIT} caractères maximum`);
  }
  return out;
}
