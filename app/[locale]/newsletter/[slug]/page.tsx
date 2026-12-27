import Link from "next/link";
import type { Metadata } from "next";
import { notFound } from "next/navigation";
import { Nav } from "../../../components/Nav";
import { Footer } from "../../../components/Footer";
import { getDictionary } from "@/dictionaries";
import { NEWSLETTER_NAME, SITE_NOTICE, issueUrl, readingMinutes } from "@/lib/newsletter/issue";
import { visibleIssues } from "@/lib/newsletter/store";
import { formatDate } from "@/lib/newsletter/format";
import { ogImage } from "@/lib/share";

export const dynamicParams = false;

type Props = { params: Promise<{ locale: string; slug: string }> };

export function generateStaticParams() {
  return visibleIssues().map((i) => ({ locale: "fr", slug: i.date }));
}

async function findIssue(params: Props["params"]) {
  const { slug } = await params;
  return visibleIssues().find((i) => i.date === slug);
}

export async function generateMetadata({ params }: Props): Promise<Metadata> {
  const issue = await findIssue(params);
  if (!issue) return { title: "Karukera" };
  return {
    title: `${issue.title} — ${NEWSLETTER_NAME}`,
    description: issue.excerpt,
    alternates: { canonical: issueUrl(issue.date) },
    openGraph: {
      title: issue.title,
      description: issue.excerpt,
      type: "article",
      publishedTime: issue.date,
      url: issueUrl(issue.date),
      images: [ogImage("/images/og-default.jpg", issue.title)],
    },
  };
}

function Inline({ text }: { text: string }) {
  return text.split("**").map((part, i) =>
    i % 2 === 1 ? (
      <strong key={i} className="font-medium text-sei-ink">
        {part}
      </strong>
    ) : (
      part
    ),
  );
}

export default async function IssuePage({ params }: Props) {
  const issue = await findIssue(params);
  if (!issue) notFound();
  const dict = getDictionary("fr");
  const rank = new Map(issue.sources.map((s, i) => [s.id, i + 1]));
  const sources = new Map(issue.sources.map((s) => [s.id, s]));

  return (
    <>
      <Nav locale="fr" dict={dict} />
      <main className="pt-16">
        <article
          data-issue={issue.date}
          className="max-w-prose mx-auto px-6 sm:px-10 pt-16 sm:pt-24 pb-24"
        >
          <Link href="/fr/newsletter" className="text-sm text-sei-sumi hover:text-sei-ink transition-colors">
            ← Tous les numéros
          </Link>

          <header className="mt-10">
            <p className="text-sm text-sei-sumi">
              {NEWSLETTER_NAME}, numéro {issue.number}, <time dateTime={issue.date}>{formatDate(issue.date)}</time>,{" "}
              {readingMinutes(issue)} min
              {issue.status === "draft" ? ", brouillon" : ""}
            </p>
            <h1 className="mt-4 font-serif text-4xl sm:text-5xl text-sei-ink leading-tight">
              {issue.title}
            </h1>
            <p className="mt-8 rounded-md border border-sei-mist bg-sei-rice/60 px-5 py-4 text-sm leading-relaxed text-sei-sumi">
              {SITE_NOTICE}
            </p>
          </header>

          {issue.sections.map((section) => (
            <section key={section.heading} className="mt-14">
              <h2 className="font-serif text-2xl sm:text-3xl text-sei-ink leading-snug">
                {section.heading}
              </h2>
              {section.paragraphs.map((p, i) => (
                <p key={i} className="mt-5 text-lg leading-relaxed text-sei-sumi">
                  <Inline text={p} />
                </p>
              ))}
              <p className="mt-4 text-sm text-sei-sumi">
                {section.sources.map((id) => {
                  const s = sources.get(id)!;
                  return (
                    <a
                      key={id}
                      href={`#source-${rank.get(id)}`}
                      className="mr-4 inline-block py-1 underline decoration-sei-vermilion underline-offset-4 hover:text-sei-ink"
                    >
                      {s.publisher}, {s.year}
                      {s.preprint ? " (prépublication, non relue par des pairs)" : ""}
                    </a>
                  );
                })}
              </p>
            </section>
          ))}

          <section className="mt-16 border-t border-sei-mist pt-10">
            <h2 className="font-serif text-2xl text-sei-ink">Sources</h2>
            <ol className="mt-6 list-decimal space-y-4 pl-5 text-base leading-relaxed text-sei-sumi">
              {issue.sources.map((s, i) => (
                <li key={s.id} id={`source-${i + 1}`} className="scroll-mt-24 break-words">
                  <a
                    href={s.url}
                    target="_blank"
                    rel="noopener noreferrer"
                    className="text-sei-ink underline decoration-sei-mist underline-offset-4 hover:decoration-sei-vermilion"
                  >
                    {s.title.replace(/\.$/, "")}
                  </a>
                  . {s.publisher}, {s.year}
                  {s.preprint ? ". Prépublication, non relue par des pairs" : ""}.
                </li>
              ))}
            </ol>
          </section>
        </article>
      </main>
      <Footer locale="fr" dict={dict} year={new Date().getFullYear()} />
    </>
  );
}
