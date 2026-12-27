export const dynamic = "force-dynamic";

/** Essai jetable : ne sort jamais de cette branche. */
export async function GET() {
  if (process.env.VERCEL_ENV !== "preview") return new Response("Not found", { status: 404 });
  const out: Record<string, unknown> = {};
  for (const from of ["Psykera <kit@karukera.xyz>", "Psykera <onboarding@resend.dev>"]) {
    const res = await fetch("https://api.resend.com/emails", {
      method: "POST",
      headers: {
        Authorization: `Bearer ${process.env.RESEND_API_KEY}`,
        "Content-Type": "application/json",
        "Idempotency-Key": `psykera-essai-1-${from.length}`,
      },
      body: JSON.stringify({
        from,
        to: [process.env.NEWSLETTER_TO],
        subject: "Psykera : essai d'envoi",
        text: "Ceci est un essai automatique de l'envoi de Psykera par e-mail. Rien à faire. Le numéro zéro arrive mardi 29 décembre.",
      }),
    });
    const body = (await res.text()).replace(/[\w.+-]+@(?!karukera|resend)[\w.-]+/g, "[adresse]");
    out[from] = { status: res.status, body: body.slice(0, 300) };
    if (res.ok) break;
  }
  return Response.json(out);
}
