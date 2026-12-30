import test from "node:test";
import assert from "node:assert/strict";
import { parseRepoInput, scoreRepo, shareText } from "../src/roastforge.js";

const NOW = Date.parse("2026-12-29T20:00:00Z");

test("parses owner/repo and URL forms", () => {
  assert.deepEqual(parseRepoInput("facebook/react"), { owner: "facebook", repo: "react", fullName: "facebook/react" });
  assert.equal(parseRepoInput("https://github.com/facebook/react").fullName, "facebook/react");
  assert.equal(parseRepoInput("https://github.com/facebook/react/tree/main/packages").fullName, "facebook/react");
  assert.equal(parseRepoInput("github.com/facebook/react.git").fullName, "facebook/react");
  assert.equal(parseRepoInput("git@github.com:facebook/react.git").fullName, "facebook/react");
  assert.equal(parseRepoInput("  torvalds/linux  ").fullName, "torvalds/linux");
});

test("rejects junk input", () => {
  assert.equal(parseRepoInput(""), null);
  assert.equal(parseRepoInput("justoneword"), null);
  assert.equal(parseRepoInput("https://example.com/a/b"), null);
  assert.equal(parseRepoInput("bad owner/repo"), null);
  assert.equal(parseRepoInput(null), null);
});

const healthy = {
  repo: {
    full_name: "acme/widget", description: "Widget toolkit that saves developers hours every week",
    homepage: "https://widget.example.com", language: "TypeScript",
    topics: ["cli", "devtools", "typescript", "productivity", "open-source"],
    license: { spdx_id: "MIT" }, stargazers_count: 4200, forks_count: 310,
    subscribers_count: 140, open_issues_count: 24, size: 8200,
    created_at: "2022-01-01T00:00:00Z", updated_at: "2026-12-28T00:00:00Z",
    pushed_at: "2026-12-28T00:00:00Z", archived: false, fork: false,
    default_branch: "main", has_issues: true,
  },
  languages: { TypeScript: 90000, JavaScript: 10000 },
  readme: { name: "README.md", size: 6500 },
};

const sad = {
  repo: {
    full_name: "mglgulyash/pastecut", description: "Shrink prompts, hide secrets, save AI credits. Runs locally, no uploads.",
    homepage: "https://mglgulyash.github.io/pastecut/", language: "JavaScript",
    topics: [], license: { spdx_id: "MIT" }, stargazers_count: 0, forks_count: 0,
    subscribers_count: 0, open_issues_count: 0, size: 120,
    created_at: "2026-12-18T00:00:00Z", updated_at: "2026-12-22T00:00:00Z",
    pushed_at: "2026-12-22T00:00:00Z", archived: false, fork: false,
    default_branch: "main", has_issues: true,
  },
  languages: { JavaScript: 20000, HTML: 8000, CSS: 3000 },
  readme: { name: "README.md", size: 2800 },
};

test("healthy repo scores high with explainable checks", () => {
  const r = scoreRepo(healthy, NOW);
  assert.ok(r.total >= 80, `expected >=80, got ${r.total}`);
  assert.equal(r.categories.length, 5);
  assert.ok(r.checks.every((c) => c.detail && c.max > 0));
  assert.ok(r.categories.every((c) => c.score >= 0 && c.score <= 100));
});

test("zero-star new repo scores low, roasts paired with fixes", () => {
  const r = scoreRepo(sad, NOW);
  assert.ok(r.total < 70, `expected <70, got ${r.total}`);
  assert.ok(r.roasts.length >= 2);
  assert.ok(r.fixes.length >= 2);
  assert.ok(r.fixes[0].impact >= r.fixes[1].impact);
});

test("missing README and license get roasted and fixed", () => {
  const bare = { repo: { ...sad.repo, description: "", homepage: "", license: null }, languages: {}, readme: null };
  const r = scoreRepo(bare, NOW);
  const lines = r.roasts.map((x) => x.line).join(" ");
  assert.match(lines, /README/);
  assert.match(lines, /license/i);
  assert.ok(r.total < 40);
});

test("archived repo is capped by activity/trust penalties", () => {
  const r = scoreRepo({ ...healthy, repo: { ...healthy.repo, archived: true } }, NOW);
  const activity = r.categories.find((c) => c.key === "activity");
  assert.ok(activity.score < 50);
  assert.match(r.verdict, /tombstone/i);
});

test("share text carries score, categories, top fix", () => {
  const text = shareText(scoreRepo(sad, NOW), "https://example.com/?repo=mglgulyash/pastecut");
  assert.match(text, /mglgulyash\/pastecut scored \d+\/100/);
  assert.match(text, /Top fix:/);
  assert.match(text, /Roast yours:/);
});
