import { NEWSLETTER_NAME, SITE_NOTICE, issueUrl, readingMinutes, type Issue, type Source } from "./issue.ts";
import { formatDate } from "./format.ts";

const escape = (s: string) =>
  s.replace(/&/g, "&amp;").replace(/</g, "&lt;").replace(/>/g, "&gt;").replace(/"/g, "&quot;");

const bold = (s: string) => escape(s).replace(/\*\*(.+?)\*\*/g, "<strong>$1</strong>");

const PREPRINT = "prépublication, non relue par des pairs";

function sourceLink(s: Source) {
  return `<a href="${escape(s.url)}" style="color:#1A1A1A">${escape(s.publisher)}, ${s.year}</a>${s.preprint ? ` (${PREPRINT})` : ""}`;
}

/** Le numéro complet en HTML et en texte brut. */
export function issueEmail(issue: Issue) {
  const sources = new Map(issue.sources.map((s) => [s.id, s]));
  const meta = `Numéro ${issue.number}, ${formatDate(issue.date)}, ${readingMinutes(issue)} min`;
  const url = issueUrl(issue.date);

  const html = `<!doctype html>
<html lang="fr"><body style="margin:0;padding:32px 20px;background:#FBFAF7;color:#3F3B37;font:17px/1.6 Georgia,serif">
<div style="max-width:600px;margin:0 auto">
<p style="margin:0;font-size:22px;color:#1A1A1A">${NEWSLETTER_NAME}</p>
<p style="margin:4px 0 24px;font-size:14px">${meta}. <a href="${url}" style="color:#1A1A1A">Lire sur le site</a></p>
<p style="margin:0 0 32px;padding:12px 16px;background:#F4F0E8;font-size:14px">${escape(SITE_NOTICE)}</p>
${issue.sections
  .map(
    (s) => `<h2 style="margin:36px 0 12px;font-size:22px;line-height:1.3;font-weight:normal;color:#1A1A1A">${escape(s.heading)}</h2>
${s.paragraphs.map((p) => `<p style="margin:0 0 14px">${bold(p)}</p>`).join("\n")}
<p style="margin:0;font-size:14px">${s.sources.map((id) => sourceLink(sources.get(id)!)).join("<br>")}</p>`,
  )
  .join("\n")}
</div></body></html>`;

  const text = [
    `${NEWSLETTER_NAME}\n${meta}\n${url}\n\n${SITE_NOTICE}`,
    ...issue.sections.map((s) =>
      [
        s.heading.toUpperCase(),
        ...s.paragraphs.map((p) => p.replace(/\*\*/g, "")),
        s.sources
          .map((id) => sources.get(id)!)
          .map((r) => `${r.publisher}, ${r.year}${r.preprint ? ` (${PREPRINT})` : ""} : ${r.url}`)
          .join("\n"),
      ].join("\n\n"),
    ),
  ].join("\n\n\n");

  return { subject: `${NEWSLETTER_NAME} : ${issue.title}`, html, text };
}

/** Date du jour à Paris, AAAA-MM-JJ. */
export function parisDate(now = new Date()) {
  return new Intl.DateTimeFormat("en-CA", { timeZone: "Europe/Paris", dateStyle: "short" }).format(now);
}
