import assert from "node:assert/strict";
import { mkdtempSync, writeFileSync } from "node:fs";
import { tmpdir } from "node:os";
import { join } from "node:path";
import { afterEach, describe, it } from "node:test";
import { issueProblems, linkedInText, xLength, xThread, type Issue } from "../lib/newsletter/issue.ts";
import { allIssues, visibleIssues } from "../lib/newsletter/store.ts";
import { oauthHeader, postThread, XError } from "../lib/newsletter/x.ts";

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
    social: { x: ["Premier", "Dernier"], linkedin: "Texte" },
    ...change,
  };
}

const KEYS = { apiKey: "k", apiSecret: "s", accessToken: "t", accessTokenSecret: "ts" };

describe("issueProblems", () => {
  it("accepts a complete issue", () => assert.deepEqual(issueProblems(sample(), DATE), []));

  const bad: [string, Partial<Issue>, RegExp][] = [
    ["a section without source", { sections: [{ heading: "S", paragraphs: ["x"], sources: [] }] }, /aucune source/],
    ["an unknown source", { sections: [{ heading: "S", paragraphs: ["x"], sources: ["s1", "zz"] }] }, /zz inconnue/],
    ["a source nobody cites", { sources: [...sample().sources, { ...sample().sources[0], id: "s2" }] }, /s2 : jamais citée/],
    ["an http source", { sources: [{ ...sample().sources[0], url: "http://example.org" }] }, /https/],
    ["a link in the text", { sections: [{ heading: "S", paragraphs: ["voir https://a.b"], sources: ["s1"] }] }, /ni lien/],
    ["too many words", { sections: [{ heading: "S", paragraphs: ["mot ".repeat(1300)], sources: ["s1"] }] }, /1200 maximum/],
    ["a first X post too long once the AI notice is added", { social: { x: ["a".repeat(260), "b"], linkedin: "l" } }, /post X 1/],
    ["an impossible date", { date: "2026-02-31" }, /date/],
  ];
  for (const [name, change, expected] of bad)
    it(`rejects ${name}`, () => assert.match(issueProblems(sample(change), DATE).join("\n"), expected));

  it("rejects malformed input without throwing", () => {
    for (const raw of [null, [], "x", {}, { sections: [null], sources: [null], social: null }])
      assert.ok(issueProblems(raw, DATE).length > 0);
  });
});

describe("social texts", () => {
  it("puts the AI notice first and the link last, also in a single post", () => {
    const [first, last] = xThread(sample());
    assert.match(first, /Psykera, rédigé et publié par une IA/);
    assert.ok(last.endsWith(`/fr/newsletter/${DATE}`));
    const one = xThread(sample({ social: { x: ["Seul"], linkedin: "l" } }));
    assert.equal(one.length, 1);
    assert.match(one[0], /par une IA[^]*newsletter/);
    assert.match(linkedInText(sample()), /automatiquement par IA/);
  });

  it("counts links as 23 and emoji as 2", () => {
    assert.equal(xLength("é https://example.org/tres/long/chemin/vraiment"), 25);
    assert.equal(xLength("🧠"), 2);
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

describe("X client", () => {
  it("matches the signature of X's documented example", () => {
    const header = oauthHeader(
      "POST",
      "https://api.twitter.com/1.1/statuses/update.json",
      {
        apiKey: "xvz1evFS4wEEPTGEFPHBog",
        apiSecret: "kAcSOqF21Fu85e7zjz7ZN2U4ZRhfV3WpwPAoE3Z7kBw",
        accessToken: "370773112-GmHxMAgYyLbNEtIKZeRNFsMKPR9EyMZeS9weJAEb",
        accessTokenSecret: "LswwdoUaIvS8ltyTt5jkRh4J50vUPVVHtR2YPi5kE",
      },
      { include_entities: "true", status: "Hello Ladies + Gentlemen, a signed OAuth request!" },
      "kYjzVBB8Y0ZFabxSWbWovY3uYSQ2pTgmZeNu2VS4cg",
      "1318622958",
    );
    assert.match(header, /oauth_signature="hCtSmYh%2BiHYCEqBWrE7C7hYmtUk%3D"/);
  });

  it("chains replies", async () => {
    const bodies: { reply?: { in_reply_to_tweet_id: string } }[] = [];
    const fake = (async (_u: string, init: RequestInit) => {
      bodies.push(JSON.parse(String(init.body)));
      return new Response(JSON.stringify({ data: { id: String(bodies.length) } }), { status: 201 });
    }) as unknown as typeof fetch;
    assert.deepEqual(await postThread(["a", "b", "c"], KEYS, fake), ["1", "2", "3"]);
    assert.deepEqual(bodies.map((b) => b.reply?.in_reply_to_tweet_id), [undefined, "1", "2"]);
  });

  it("tells a clean refusal from an uncertain or partial thread", async () => {
    const answers = (...list: Response[]) => (async () => list.shift()!) as unknown as typeof fetch;
    const ok = () => new Response(JSON.stringify({ data: { id: "1" } }), { status: 201 });
    const caught = async (f: typeof fetch) => {
      try {
        await postThread(["a", "b"], KEYS, f);
      } catch (e) {
        if (e instanceof XError) return { posted: e.posted, rejected: e.rejected };
      }
      return assert.fail("XError attendue");
    };
    assert.deepEqual(await caught(answers(new Response("no", { status: 403 }))), { posted: [], rejected: true });
    assert.deepEqual(await caught(answers(new Response("oops", { status: 503 }))), { posted: [], rejected: false });
    assert.deepEqual(await caught(answers(ok(), new Response("no", { status: 403 }))), { posted: ["1"], rejected: true });
  });
});
