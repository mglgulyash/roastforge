// RoastForge core: input parsing + explainable scoring.
// Pure functions, no network, no tracking. Works in browser and Node.

const OWNER_RE = /^[A-Za-z0-9](?:[A-Za-z0-9-]{0,37}[A-Za-z0-9])?$/;
const REPO_RE = /^[A-Za-z0-9._-]{1,100}$/;

/**
 * Parse "owner/repo", a GitHub URL, or an SSH remote into { owner, repo }.
 * Returns null when the input cannot be a public GitHub repo reference.
 */
export function parseRepoInput(input) {
  if (typeof input !== "string") return null;
  let text = input.trim();
  if (!text) return null;

  // SSH remote: git@github.com:owner/repo.git
  const ssh = text.match(/^git@github\.com:([^/]+)\/(.+?)(?:\.git)?$/i);
  if (ssh) return validate(ssh[1], ssh[2]);

  // Strip protocol / www / github.com host from URLs
  text = text.replace(/^https?:\/\//i, "").replace(/^www\./i, "");
  if (/^github\.com\//i.test(text)) text = text.replace(/^github\.com\//i, "");
  else if (text.includes("://") || /^[^/]+\.[a-z]{2,}\//i.test(text)) return null;

  // Drop query/hash and trailing paths like /tree/main, /issues, /blob/...
  text = text.split(/[?#]/)[0];
  const parts = text.split("/").filter(Boolean);
  if (parts.length < 2) return null;
  return validate(parts[0], parts[1]);
}

function validate(owner, repo) {
  repo = repo.replace(/\.git$/i, "");
  if (!OWNER_RE.test(owner) || !REPO_RE.test(repo)) return null;
  if (repo === "." || repo === "..") return null;
  return { owner, repo, fullName: `${owner}/${repo}` };
}

export const CATEGORIES = [
  { key: "readme", label: "README", weight: 20 },
  { key: "activity", label: "Activity", weight: 15 },
  { key: "community", label: "Community", weight: 30 },
  { key: "health", label: "Code Health", weight: 20 },
  { key: "trust", label: "Trust / Security", weight: 15 },
];

const DAY = 86400000;

function daysSince(iso, now) {
  const t = Date.parse(iso || "");
  if (Number.isNaN(t)) return null;
  return Math.max(0, Math.floor((now - t) / DAY));
}

function logScore(value, fullAt) {
  if (!value || value <= 0) return 0;
  return Math.min(1, Math.log10(value + 1) / Math.log10(fullAt + 1));
}

function fmt(n) {
  return Number(n || 0).toLocaleString("en-US");
}

/**
 * Score a repo from GitHub REST API payloads.
 * @param {object} data { repo, languages, readme } raw API JSON (readme may be null)
 * @param {number} now epoch ms, injectable for tests
 */
export function scoreRepo(data, now = Date.now()) {
  const repo = data?.repo || {};
  const languages = data?.languages || {};
  const readme = data?.readme || null;
  const checks = [];
  const add = (category, label, earned, max, detail, fix, roast) =>
    checks.push({ category, label, earned: round(earned), max, detail, fix: fix || null, roast: roast || null });

  const topics = Array.isArray(repo.topics) ? repo.topics : [];
  const description = (repo.description || "").trim();
  const homepage = (repo.homepage || "").trim();
  const stars = repo.stargazers_count || 0;
  const forks = repo.forks_count || 0;
  const watchers = repo.subscribers_count ?? repo.watchers_count ?? 0;
  const openIssues = repo.open_issues_count || 0;
  const pushedDays = daysSince(repo.pushed_at, now);
  const createdDays = daysSince(repo.created_at, now);
  const langNames = Object.keys(languages);
  const licenseId = repo.license?.spdx_id && repo.license.spdx_id !== "NOASSERTION" ? repo.license.spdx_id : null;

  // ---- README / first impression (20) ----
  if (readme) {
    const size = readme.size || 0;
    add("readme", "README exists", 30, 30, `${readme.name || "README"} found`);
    const sizePts = size >= 4000 ? 25 : size >= 1500 ? 20 : size >= 600 ? 14 : size >= 200 ? 8 : 4;
    add("readme", "README depth", sizePts, 25, `${fmt(size)} bytes`,
      sizePts < 25 ? "Grow the README: what it does, install, one example, screenshot/GIF." : null,
      size < 600 ? "Your README is a sticky note on a warehouse door." : null);
  } else {
    add("readme", "README exists", 0, 30, "No README found",
      "Add a README with what it does, install steps, and one example.",
      "No README. Bold strategy: telepathy-based documentation.");
    add("readme", "README depth", 0, 25, "Nothing to read",
      "Write at least a few hundred words: problem, demo, install, usage.",
      "Visitors get a repo and a riddle.");
  }
  add("readme", "Description", description.length >= 40 ? 20 : description.length >= 10 ? 12 : description ? 6 : 0, 20,
    description ? `"${truncate(description, 80)}"` : "No description",
    description.length < 40 ? "Write a one-line description that says the benefit, not just the tech." : null,
    !description ? "No description. Even the repo doesn't know what it does." : null);
  add("readme", "Demo / homepage link", homepage ? 15 : 0, 15,
    homepage || "No homepage set",
    homepage ? null : "Set the homepage to a live demo or docs so people can try it in 10 seconds.",
    homepage ? null : "No demo link. 'Trust me, it works' is not a demo.");
  add("readme", "Topics", topics.length >= 5 ? 10 : topics.length >= 3 ? 7 : topics.length >= 1 ? 4 : 0, 10,
    topics.length ? topics.slice(0, 6).join(", ") : "No topics",
    topics.length < 5 ? "Add 5+ topics so GitHub search can actually find you." : null,
    topics.length === 0 ? "Zero topics. Witness protection program for repos." : null);

  // ---- Activity (15) ----
  if (repo.archived) {
    add("activity", "Not archived", 0, 55, "Repo is archived",
      "Unarchive it or clearly point visitors to the successor project.",
      "Archived. This repo is a museum exhibit now.");
  } else {
    const recency = pushedDays === null ? 0
      : pushedDays <= 7 ? 55 : pushedDays <= 30 ? 48 : pushedDays <= 90 ? 38
      : pushedDays <= 180 ? 26 : pushedDays <= 365 ? 15 : pushedDays <= 730 ? 7 : 2;
    add("activity", "Recent push", recency, 55,
      pushedDays === null ? "No push date" : pushedDays === 0 ? "Pushed today" : `Last push ${pushedDays}d ago`,
      recency < 55 ? "Ship something small: fix an issue, update deps, cut a release." : null,
      pushedDays > 365 ? "Last push was over a year ago. Archaeologists are interested."
        : pushedDays > 180 ? "Half a year of silence. The repo is ghosting its users." : null);
  }
  const updatedDays = daysSince(repo.updated_at, now);
  add("activity", "Recent activity", updatedDays === null ? 0 : updatedDays <= 30 ? 20 : updatedDays <= 90 ? 14 : updatedDays <= 365 ? 7 : 2, 20,
    updatedDays === null ? "Unknown" : `Updated ${updatedDays}d ago`,
    updatedDays > 90 ? "Reply to an issue or PR. Silence reads as abandonment." : null, null);
  add("activity", "Issues enabled", repo.has_issues === false ? 0 : 15, 15,
    repo.has_issues === false ? "Issues disabled" : "Issues enabled",
    repo.has_issues === false ? "Enable issues so users can report bugs instead of leaving." : null,
    repo.has_issues === false ? "Issues disabled. Bugs go to /dev/null." : null);
  add("activity", "Project age", createdDays === null ? 0 : createdDays >= 365 ? 10 : createdDays >= 90 ? 8 : createdDays >= 30 ? 6 : 4, 10,
    createdDays === null ? "Unknown" : createdDays < 30 ? "Brand new" : `${Math.floor(createdDays / 30)} months old`,
    null, createdDays !== null && createdDays < 30 ? "Brand new. Cute. Now survive month two." : null);

  // ---- Community (30) ----
  add("community", "Stars", logScore(stars, 5000) * 45, 45, `${fmt(stars)} stars`,
    stars < 100 ? "Share it where your users hang out; stars follow usefulness + visibility." : null,
    stars === 0 ? "0 stars. Even the author's alt account said no."
      : stars < 10 ? `${fmt(stars)} stars. A small dinner party.` : null);
  add("community", "Forks", logScore(forks, 500) * 25, 25, `${fmt(forks)} forks`,
    forks < 10 ? "Add a CONTRIBUTING note and good-first-issue labels to invite forks." : null,
    forks === 0 ? "0 forks. Nobody wanted a copy. Ouch." : null);
  add("community", "Watchers", logScore(watchers, 200) * 15, 15, `${fmt(watchers)} watchers`, null, null);
  const issuePts = openIssues === 0 ? 8 : openIssues <= 20 ? 15 : openIssues <= 100 ? 12 : openIssues <= 500 ? 7 : 3;
  add("community", "Open issues", issuePts, 15, `${fmt(openIssues)} open`,
    openIssues > 100 ? "Triage the issue pile: close stale ones, label the real ones." : null,
    openIssues > 500 ? `${fmt(openIssues)} open issues. That's not a backlog, that's a landfill.` : null);

  // ---- Code health (20) ----
  add("health", "Languages detected", langNames.length >= 2 ? 20 : langNames.length === 1 ? 16 : 0, 20,
    langNames.length ? langNames.slice(0, 5).join(", ") : "No code detected",
    langNames.length === 0 ? "Push actual code; empty repos score like empty repos." : null,
    langNames.length === 0 ? "No detectable code. A repo-shaped void." : null);
  const sizeKb = repo.size || 0;
  const sizePts = sizeKb === 0 ? 0 : sizeKb < 50 ? 8 : sizeKb <= 50000 ? 25 : sizeKb <= 200000 ? 16 : 8;
  add("health", "Repo size", sizePts, 25, sizeKb ? `${fmt(sizeKb)} KB` : "0 KB",
    sizeKb > 200000 ? "Trim history/binaries; huge clones scare contributors away." : null,
    sizeKb > 200000 ? "This clone needs its own zip code." : null);
  add("health", "Default branch", repo.default_branch === "main" ? 15 : repo.default_branch ? 10 : 0, 15,
    repo.default_branch || "Unknown", null, null);
  add("health", "Not a fork", repo.fork ? 4 : 20, 20, repo.fork ? "Fork of another repo" : "Original repo",
    repo.fork ? "Forks inherit the score ceiling; ship your own thing to break it." : null,
    repo.fork ? "A fork. Standing on shoulders, claiming the view." : null);
  add("health", "Primary language", repo.language ? 20 : 0, 20, repo.language || "None detected",
    repo.language ? null : "GitHub can't tell what this is written in. Add code or .gitattributes.", null);

  // ---- Trust / security basics (15) ----
  add("trust", "License", licenseId ? 40 : 0, 40, licenseId || "No license",
    licenseId ? null : "Add a license (MIT is fine). No license = nobody can legally use it.",
    licenseId ? null : "No license. Legally, this code is a haunted house: look, don't touch.");
  add("trust", "Not archived", repo.archived ? 0 : 20, 20, repo.archived ? "Archived" : "Active",
    repo.archived ? "Unarchive or redirect to the maintained successor." : null, null);
  add("trust", "Homepage / docs", homepage ? 15 : 0, 15, homepage || "None",
    homepage ? null : "Link docs or a demo from the repo sidebar.", null);
  add("trust", "Description clarity", description.length >= 40 ? 15 : description.length >= 10 ? 9 : 0, 15,
    description ? "Clear one-liner" : "Missing",
    description.length < 40 ? "Say who it's for and what it saves them, in one line." : null, null);
  add("trust", "Discoverability", topics.length >= 3 ? 10 : topics.length >= 1 ? 5 : 0, 10,
    `${topics.length} topics`, topics.length < 3 ? "Add topics; invisible repos don't get starred." : null, null);

  const categories = CATEGORIES.map((cat) => {
    const own = checks.filter((c) => c.category === cat.key);
    const earned = own.reduce((s, c) => s + c.earned, 0);
    const max = own.reduce((s, c) => s + c.max, 0) || 100;
    return { ...cat, score: Math.round((earned / max) * 100), checks: own };
  });
  const total = Math.round(categories.reduce((s, c) => s + (c.score * c.weight) / 100, 0));
  const grade = total >= 90 ? "S" : total >= 80 ? "A" : total >= 65 ? "B" : total >= 50 ? "C" : total >= 35 ? "D" : "F";

  const fixes = checks
    .filter((c) => c.fix && c.earned < c.max)
    .map((c) => ({ ...c, impact: round(((c.max - c.earned) / 100) * (CATEGORIES.find((x) => x.key === c.category)?.weight || 0)) }))
    .sort((a, b) => b.impact - a.impact)
    .slice(0, 5);

  const roasts = checks.filter((c) => c.roast)
    .map((c) => ({ ...c, impact: ((c.max - c.earned) / 100) * (CATEGORIES.find((x) => x.key === c.category)?.weight || 0) }))
    .sort((a, b) => b.impact - a.impact)
    .slice(0, 5)
    .map((c) => ({ line: c.roast, fix: c.fix, label: c.label }));

  return {
    fullName: repo.full_name || "unknown/repo",
    description, homepage, stars, forks, watchers, openIssues,
    language: repo.language || null, languages: langNames, topics,
    license: licenseId, archived: !!repo.archived, fork: !!repo.fork,
    pushedDays, createdDays, sizeKb,
    total, grade, verdict: verdictFor(total, repo),
    categories, checks, fixes, roasts,
  };
}

function verdictFor(total, repo) {
  if (repo.archived) return "Dead but documented. A tidy little tombstone.";
  if (total >= 90) return "Suspiciously healthy. Who hurt you into maintaining this well?";
  if (total >= 80) return "Strong repo. The roast department is disappointed.";
  if (total >= 65) return "Solid, with a few embarrassing corners.";
  if (total >= 50) return "Alive, but the README is doing heavy lifting.";
  if (total >= 35) return "It works, allegedly. Evidence is thin.";
  return "A cry for help, formatted as a repository.";
}

function truncate(s, n) {
  return s.length > n ? s.slice(0, n - 1) + "…" : s;
}
function round(n) {
  return Math.round(n * 10) / 10;
}

export function shareText(result, url = "") {
  const lines = [
    `🔥 RoastForge: ${result.fullName} scored ${result.total}/100 (${result.grade})`,
    `"${result.verdict}"`,
    ...result.categories.map((c) => `${c.label}: ${c.score}/100`),
    result.fixes[0] ? `Top fix: ${result.fixes[0].fix}` : "No major fixes. Suspicious.",
    url ? `Roast yours: ${url}` : "Roast yours with RoastForge",
  ];
  return lines.join("\n");
}
