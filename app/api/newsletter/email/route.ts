import { issueEmail, parisDate } from "@/lib/newsletter/email";
import { allIssues } from "@/lib/newsletter/store";

export const dynamic = "force-dynamic";

/**
 * Appelée par le cron Vercel. Envoie le numéro du jour à NEWSLETTER_TO.
 * La clé d'idempotence de Resend tient 24 h : les passages suivants du même jour n'envoient rien de plus.
 */
export async function GET(req: Request) {
  const { CRON_SECRET, RESEND_API_KEY, NEWSLETTER_TO } = process.env;
  if (!CRON_SECRET || req.headers.get("authorization") !== `Bearer ${CRON_SECRET}`)
    return new Response("Unauthorized", { status: 401 });

  // Le numéro 0 est déjà parti par e-mail le 28 décembre 2026, la veille de sa mise en ligne.
  const issue = allIssues().find((i) => i.number > 0 && i.status === "published" && i.date === parisDate());
  if (!issue) return Response.json({ sent: false, reason: "aucun numéro aujourd'hui" });
  if (!RESEND_API_KEY || !NEWSLETTER_TO) {
    console.error("newsletter email: RESEND_API_KEY ou NEWSLETTER_TO manquant");
    return Response.json({ sent: false, reason: "configuration incomplète" }, { status: 500 });
  }

  const res = await fetch("https://api.resend.com/emails", {
    method: "POST",
    headers: {
      Authorization: `Bearer ${RESEND_API_KEY}`,
      "Content-Type": "application/json",
      "Idempotency-Key": `psykera-email-${issue.date}`,
    },
    body: JSON.stringify({ from: "Psykera <kit@karukera.xyz>", to: [NEWSLETTER_TO], ...issueEmail(issue) }),
  });
  // 409 : ce numéro est déjà parti, puis son contenu a été corrigé.
  if (res.status === 409) return Response.json({ sent: false, reason: "déjà envoyé" });
  if (!res.ok) {
    console.error("newsletter email failed", issue.date, res.status, (await res.text()).slice(0, 200));
    return Response.json({ sent: false, reason: `Resend ${res.status}` }, { status: 502 });
  }
  console.log("newsletter email ok", issue.date);
  return Response.json({ sent: true, issue: issue.date });
}
