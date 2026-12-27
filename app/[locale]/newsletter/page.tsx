import Link from "next/link";
import type { Metadata } from "next";
import { notFound } from "next/navigation";
import { Nav } from "../../components/Nav";
import { Footer } from "../../components/Footer";
import { getDictionary } from "@/dictionaries";
import { NEWSLETTER_NAME, readingMinutes } from "@/lib/newsletter/issue";
import { visibleIssues } from "@/lib/newsletter/store";
import { formatDate } from "@/lib/newsletter/format";
import { SITE } from "@/lib/seo";
import { ogImage } from "@/lib/share";

export const dynamicParams = false;

const TITLE = `${NEWSLETTER_NAME}, la newsletter psychiatrie et neurosciences — Karukera`;
const INTRO =
  "Chaque semaine, les avancées en psychiatrie, pédopsychiatrie, périnatalité, neurosciences et IA en santé. Cinq minutes de lecture, chaque information liée à sa source.";

export function generateStaticParams() {
  return [{ locale: "fr" }];
}

export const metadata: Metadata = {
  title: TITLE,
  description: INTRO,
  alternates: {
    canonical: `${SITE}/fr/newsletter`,
    types: { "application/rss+xml": `${SITE}/newsletter.xml` },
  },
  openGraph: {
    title: TITLE,
    description: INTRO,
    url: `${SITE}/fr/newsletter`,
    images: [ogImage("/images/og-default.jpg", "Karukera")],
  },
};

export default function NewsletterIndex() {
  const issues = visibleIssues();
  if (issues.length === 0) notFound();
  const dict = getDictionary("fr");

  return (
    <>
      <Nav locale="fr" dict={dict} />
      <main className="pt-16">
        <section className="max-w-3xl mx-auto px-6 sm:px-10 pt-20 sm:pt-28 pb-12">
          <h1 className="font-serif text-4xl sm:text-5xl text-sei-ink leading-tight">
            {NEWSLETTER_NAME}
          </h1>
          <p className="mt-6 text-lg text-sei-sumi leading-relaxed">{INTRO}</p>
          <p className="mt-4 text-sm text-sei-sumi leading-relaxed">
            Rédigée et publiée automatiquement par IA, sans relecture humaine.{" "}
            <a href="/newsletter.xml" className="underline underline-offset-4 hover:text-sei-ink">
              Flux RSS
            </a>
          </p>
        </section>

        <section className="max-w-3xl mx-auto px-6 sm:px-10 pb-28">
          <ul className="divide-y divide-sei-mist border-t border-sei-mist">
            {issues.map((issue) => (
              <li key={issue.date}>
                <Link href={`/fr/newsletter/${issue.date}`} className="group block py-10">
                  <p className="text-sm text-sei-sumi">
                    <time dateTime={issue.date}>{formatDate(issue.date)}</time>, {readingMinutes(issue)} min
                    {issue.status === "draft" ? ", brouillon" : ""}
                  </p>
                  <h2 className="mt-3 font-serif text-2xl sm:text-3xl text-sei-ink group-hover:text-sei-vermilion transition-colors">
                    {issue.title}
                  </h2>
                  <p className="mt-3 text-base text-sei-sumi leading-relaxed">{issue.excerpt}</p>
                </Link>
              </li>
            ))}
          </ul>
        </section>
      </main>
      <Footer locale="fr" dict={dict} year={new Date().getFullYear()} />
    </>
  );
}
