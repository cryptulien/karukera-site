import { NEWSLETTER_NAME, issueUrl } from "@/lib/newsletter/issue";
import { visibleIssues } from "@/lib/newsletter/store";

export const dynamic = "force-static";

const escape = (s: string) =>
  s.replace(/&/g, "&amp;").replace(/</g, "&lt;").replace(/>/g, "&gt;").replace(/"/g, "&quot;");

export function GET() {
  const items = visibleIssues().map(
    (i) => `<item>
<title>${escape(i.title)}</title>
<link>${issueUrl(i.date)}</link>
<guid>${issueUrl(i.date)}</guid>
<pubDate>${new Date(`${i.date}T00:00:00Z`).toUTCString()}</pubDate>
<description>${escape(i.excerpt)}</description>
</item>`,
  );
  const xml = `<?xml version="1.0" encoding="UTF-8"?>
<rss version="2.0"><channel>
<title>${NEWSLETTER_NAME}</title>
<link>https://karukera.xyz/fr/newsletter</link>
<description>Psychiatrie, pédopsychiatrie, périnatalité, neurosciences et IA en santé. Rédigée et publiée automatiquement par IA.</description>
<language>fr</language>
${items.join("\n")}
</channel></rss>
`;
  return new Response(xml, { headers: { "Content-Type": "application/rss+xml; charset=utf-8" } });
}
