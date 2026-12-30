import { parseRepoInput, scoreRepo, shareText } from "./roastforge.js";

const $ = (id) => document.getElementById(id);
const cache = new Map(); // memory only, no tracking
let current = null;

const DEMO = {
  repo: {
    full_name: "mglgulyash/pastecut",
    description: "Shrink prompts, hide secrets, save AI credits. Runs locally, no uploads.",
    homepage: "https://mglgulyash.github.io/pastecut/", language: "JavaScript", topics: [],
    license: { spdx_id: "MIT" }, stargazers_count: 0, forks_count: 0, subscribers_count: 0,
    open_issues_count: 0, size: 120, created_at: "2026-12-18T00:00:00Z",
    updated_at: "2026-12-22T00:00:00Z", pushed_at: "2026-12-22T00:00:00Z",
    archived: false, fork: false, default_branch: "main", has_issues: true,
  },
  languages: { JavaScript: 20000, HTML: 8000, CSS: 3000 },
  readme: { name: "README.md", size: 2800 },
};

async function gh(path, { optional = false } = {}) {
  const res = await fetch(`https://api.github.com${path}`, {
    headers: { Accept: "application/vnd.github+json" },
  });
  if (res.status === 404) {
    if (optional) return null;
    throw new Error("Repo not found. Check the spelling — public repos only.");
  }
  if (res.status === 403 || res.status === 429) {
    const reset = res.headers.get("x-ratelimit-reset");
    const when = reset ? new Date(Number(reset) * 1000).toLocaleTimeString() : "soon";
    throw new Error(`GitHub rate limit hit (no-login limit). Try again after ${when}, or tap the pastecut sample for demo data.`);
  }
  if (!res.ok) throw new Error(`GitHub said ${res.status}. Try again in a minute.`);
  return res.json();
}

async function roast(owner, repo) {
  const key = `${owner}/${repo}`.toLowerCase();
  if (cache.has(key)) return cache.get(key);
  const base = `/repos/${encodeURIComponent(owner)}/${encodeURIComponent(repo)}`;
  const repoData = await gh(base);
  const [languages, readme] = await Promise.all([
    gh(`${base}/languages`, { optional: true }).catch(() => ({})),
    gh(`${base}/readme`, { optional: true }).catch(() => null),
  ]);
  const result = scoreRepo({ repo: repoData, languages: languages || {}, readme });
  cache.set(key, result);
  return result;
}

function esc(s) {
  return String(s ?? "").replace(/[&<>"']/g, (c) => ({
    "&": "&amp;", "<": "&lt;", ">": "&gt;", '"': "&quot;", "'": "&#39;",
  }[c]));
}

function render(r, demo = false) {
  current = r;
  $("result").hidden = false;
  $("score-num").textContent = r.total;
  $("score-grade").textContent = r.grade;
  $("repo-name").textContent = r.fullName + (demo ? " (demo data)" : "");
  $("repo-desc").textContent = r.description || "No description. Mystery repo.";
  $("verdict").textContent = `“${r.verdict}”`;
  const meta = [
    `⭐ ${r.stars.toLocaleString()}`, `🍴 ${r.forks.toLocaleString()} forks`,
    `👀 ${r.watchers.toLocaleString()} watching`, `🐛 ${r.openIssues.toLocaleString()} open issues`,
    r.language ? `💻 ${r.language}` : null,
    r.license ? `⚖️ ${r.license}` : "⚖️ no license",
    r.pushedDays === null ? null : r.pushedDays === 0 ? "pushed today" : `pushed ${r.pushedDays}d ago`,
    r.archived ? "📦 archived" : null, r.fork ? "fork" : null,
  ].filter(Boolean);
  $("repo-meta").innerHTML = meta.map((m) => `<span>${esc(m)}</span>`).join("");

  $("categories").innerHTML = r.categories.map((c) => `
    <div class="cat">
      <div class="cat-head"><span>${esc(c.label)}</span><b>${c.score}/100</b></div>
      <div class="bar ${c.score < 40 ? "low" : c.score >= 75 ? "high" : ""}">
        <i style="width:${c.score}%"></i>
      </div>
    </div>`).join("");

  $("roasts").innerHTML = r.roasts.length
    ? r.roasts.map((x) => `<div class="roast"><p>${esc(x.line)}</p>${x.fix ? `<small>Fix: ${esc(x.fix)}</small>` : ""}</div>`).join("")
    : `<div class="roast"><p>No roast lines. This repo is annoyingly fine.</p></div>`;

  $("fixes").innerHTML = r.fixes.length
    ? r.fixes.map((f) => `<li><span>${esc(f.fix)}</span><span class="impact">+${f.impact}</span></li>`).join("")
    : `<li><span>Nothing major. Go ship features.</span></li>`;

  $("checks").innerHTML = r.categories.map((c) => `
    <h4>${esc(c.label)} — ${c.score}/100 (weight ${c.weight}%)</h4>
    ${c.checks.map((k) => `<div class="check"><span>${esc(k.label)} <span class="d">· ${esc(k.detail)}</span></span><b>${k.earned}/${k.max}</b></div>`).join("")}
  `).join("");

  $("result").scrollIntoView({ behavior: "smooth", block: "start" });
}

function setStatus(msg, error = false) {
  const el = $("status");
  el.textContent = msg;
  el.className = "status" + (error ? " error" : "");
}

async function run(input) {
  const parsed = parseRepoInput(input);
  if (!parsed) {
    setStatus("That doesn't look like a repo. Try owner/repo or a github.com link.", true);
    return;
  }
  $("roast-btn").disabled = true;
  setStatus(`Roasting ${parsed.fullName}…`);
  try {
    const r = await roast(parsed.owner, parsed.repo);
    render(r);
    setStatus("");
    const url = new URL(location.href);
    url.searchParams.set("repo", parsed.fullName);
    url.searchParams.delete("demo");
    history.replaceState(null, "", url);
  } catch (e) {
    if (parsed.fullName.toLowerCase() === "mglgulyash/pastecut") {
      render(scoreRepo(DEMO), true);
      setStatus("Live GitHub data unavailable — showing labeled demo data for pastecut.");
    } else {
      setStatus(e.message || "Something broke. Try again.", true);
    }
  } finally {
    $("roast-btn").disabled = false;
  }
}

$("roast-form").addEventListener("submit", (e) => {
  e.preventDefault();
  run($("repo-input").value);
});
document.querySelectorAll("[data-repo]").forEach((b) =>
  b.addEventListener("click", () => {
    $("repo-input").value = b.dataset.repo;
    run(b.dataset.repo);
  }));

$("copy-result").addEventListener("click", async () => {
  if (!current) return;
  const text = shareText(current, location.href);
  try {
    await navigator.clipboard.writeText(text);
    setStatus("Copied. Go embarrass someone (kindly).");
  } catch {
    const ta = document.createElement("textarea");
    ta.value = text;
    document.body.appendChild(ta);
    ta.select();
    document.execCommand("copy");
    ta.remove();
    setStatus("Copied. Go embarrass someone (kindly).");
  }
});

function wrap(ctx, text, x, y, maxWidth, lineHeight, maxLines = 3) {
  const words = text.split(/\s+/);
  let line = "", lines = 0;
  for (const w of words) {
    const test = line ? line + " " + w : w;
    if (ctx.measureText(test).width > maxWidth && line) {
      ctx.fillText(line, x, y); y += lineHeight; lines++; line = w;
      if (lines >= maxLines) return y;
    } else line = test;
  }
  if (line && lines < maxLines) { ctx.fillText(line, x, y); y += lineHeight; }
  return y;
}

$("download-card").addEventListener("click", () => {
  if (!current) return;
  const r = current;
  const c = $("share-canvas");
  const ctx = c.getContext("2d");
  ctx.fillStyle = "#000"; ctx.fillRect(0, 0, 1080, 1350);
  ctx.fillStyle = "#f5b921"; ctx.fillRect(0, 0, 1080, 18);
  ctx.textAlign = "left";
  ctx.fillStyle = "#fff"; ctx.font = "900 64px system-ui, sans-serif";
  ctx.fillText("RoastForge 🔥", 70, 130);
  ctx.fillStyle = "#a3a3a3"; ctx.font = "700 40px system-ui, sans-serif";
  wrap(ctx, r.fullName, 70, 205, 940, 48, 2);
  ctx.fillStyle = "#f5b921"; ctx.font = "900 300px system-ui, sans-serif";
  ctx.fillText(String(r.total), 60, 520);
  ctx.fillStyle = "#a3a3a3"; ctx.font = "800 44px system-ui, sans-serif";
  ctx.fillText(`/ 100 · GRADE ${r.grade}`, 70, 585);
  ctx.fillStyle = "#fff"; ctx.font = "italic 700 42px system-ui, sans-serif";
  let y = wrap(ctx, `“${r.verdict}”`, 70, 670, 940, 54, 3) + 20;
  ctx.font = "800 36px system-ui, sans-serif";
  for (const cat of r.categories) {
    ctx.fillStyle = "#a3a3a3";
    ctx.fillText(cat.label, 70, y);
    ctx.fillStyle = "#1c1c1c"; ctx.fillRect(430, y - 30, 430, 30);
    ctx.fillStyle = cat.score < 40 ? "#fff" : "#f5b921";
    ctx.fillRect(430, y - 30, 430 * cat.score / 100, 30);
    ctx.fillStyle = "#fff";
    ctx.fillText(String(cat.score), 890, y);
    y += 58;
  }
  y += 16;
  if (r.roasts[0]) {
    ctx.fillStyle = "#ffd34d"; ctx.font = "800 40px system-ui, sans-serif";
    y = wrap(ctx, r.roasts[0].line, 70, y, 940, 52, 3) + 8;
  }
  ctx.fillStyle = "#a3a3a3"; ctx.font = "700 34px system-ui, sans-serif";
  ctx.fillText("Roast yours — free, no login", 70, 1280);
  const a = document.createElement("a");
  a.download = `roastforge-${r.fullName.replace("/", "-")}.png`;
  a.href = c.toDataURL("image/png");
  a.click();
  setStatus("Share card downloaded.");
});

// Deep link: ?repo=owner/repo or ?demo=1 (offline fixture, labeled)
const params = new URLSearchParams(location.search);
if (params.get("demo")) {
  $("repo-input").value = "mglgulyash/pastecut";
  render(scoreRepo(DEMO), true);
} else if (params.get("repo")) {
  $("repo-input").value = params.get("repo");
  run(params.get("repo"));
}
