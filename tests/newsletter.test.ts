import assert from "node:assert/strict";
import { mkdtempSync, writeFileSync } from "node:fs";
import { tmpdir } from "node:os";
import { join } from "node:path";
import { afterEach, describe, it } from "node:test";
import { issueProblems, type Issue } from "../lib/newsletter/issue.ts";
import { allIssues, visibleIssues } from "../lib/newsletter/store.ts";
import { issueEmail, parisDate } from "../lib/newsletter/email.ts";

const DATE = "2026-01-06";

function sample(change: Partial<Issue> = {}): Issue {
  return {
    number: 1,
    date: DATE,
    status: "published",
    title: "Titre",
    excerpt: "Résumé",
    sections: [{ heading: "Section", paragraphs: ["Un **fait**."], sources: ["s1"] }],
    sources: [{ id: "s1", title: "Étude", publisher: "Revue", year: 2026, url: "https://example.org/a", preprint: false }],
    ...change,
  };
}

describe("issueProblems", () => {
  it("accepts a complete issue", () => assert.deepEqual(issueProblems(sample(), DATE), []));

  const bad: [string, Partial<Issue>, RegExp][] = [
    ["a section without source", { sections: [{ heading: "S", paragraphs: ["x"], sources: [] }] }, /aucune source/],
    ["an unknown source", { sections: [{ heading: "S", paragraphs: ["x"], sources: ["s1", "zz"] }] }, /zz inconnue/],
    ["a source nobody cites", { sources: [...sample().sources, { ...sample().sources[0], id: "s2" }] }, /s2 : jamais citée/],
    ["an http source", { sources: [{ ...sample().sources[0], url: "http://example.org" }] }, /https/],
    ["a link in the text", { sections: [{ heading: "S", paragraphs: ["voir https://a.b"], sources: ["s1"] }] }, /ni lien/],
    ["too many words", { sections: [{ heading: "S", paragraphs: ["mot ".repeat(1300)], sources: ["s1"] }] }, /1200 maximum/],
    ["an impossible date", { date: "2026-02-31" }, /date/],
  ];
  for (const [name, change, expected] of bad)
    it(`rejects ${name}`, () => assert.match(issueProblems(sample(change), DATE).join("\n"), expected));

  it("rejects malformed input without throwing", () => {
    for (const raw of [null, [], "x", {}, { sections: [null], sources: [null] }])
      assert.ok(issueProblems(raw, DATE).length > 0);
  });
});

describe("store", () => {
  const env = process.env as Record<string, string | undefined>;
  afterEach(() => void delete env.VERCEL_ENV);

  it("hides drafts in production, shows them on previews, refuses invalid files", () => {
    const dir = mkdtempSync(join(tmpdir(), "newsletter-"));
    writeFileSync(join(dir, `${DATE}.json`), JSON.stringify(sample({ status: "draft" })));
    env.VERCEL_ENV = "production";
    assert.equal(visibleIssues(dir).length, 0);
    env.VERCEL_ENV = "preview";
    assert.equal(visibleIssues(dir).length, 1);
    writeFileSync(join(dir, "2026-01-13.json"), JSON.stringify(sample()));
    assert.throws(() => allIssues(dir), /ne correspond pas/);
  });
});

describe("email", () => {
  it("escapes text, keeps bold, and carries the notice, link and preprint label", () => {
    const issue = sample({
      sections: [{ heading: "A < B", paragraphs: ["Un **fait** <b>"], sources: ["s1"] }],
      sources: [{ ...sample().sources[0], preprint: true }],
    });
    const { subject, html, text } = issueEmail(issue);
    assert.equal(subject, "Psykera : Titre");
    assert.match(html, /A &lt; B[^]*<strong>fait<\/strong> &lt;b&gt;/);
    for (const body of [html, text]) {
      assert.match(body, /automatiquement par IA/);
      assert.ok(body.includes(`/fr/newsletter/${DATE}`) && body.includes("https://example.org/a"));
      assert.match(body, /prépublication/);
    }
  });

  it("uses the date in Paris", () => {
    assert.equal(parisDate(new Date("2026-12-28T23:30:00Z")), "2026-12-29");
    assert.equal(parisDate(new Date("2026-07-06T21:30:00Z")), "2026-07-06");
  });
});
