# RoastForge 🔥

**Ship it. Or get roasted.**

![RoastForge — Ship it. Or get roasted.](assets/hero.png)

Paste any public GitHub repo. Get a roast score out of 100, category bars,
the exact weak spots, and the top fixes ranked by the points they buy back.

**▶ Live demo:** https://mglgulyash.github.io/roastforge/

Free. No install. No login. No uploads. Runs 100% in your browser.

## What you get

- **Roast score 0–100** with a grade (S/A/B/C/D/F)
- **Category bars:** Community · README · Code Health · Activity · Trust
- **Roast lines** — sharp, funny, and every one paired with a fix
- **Top 5 fixes**, ranked by how many points each one buys back
- **Share card** — download a PNG or copy your result and challenge a friend
- **"Why this score?"** — every check shown. No black box.

## Try it

Paste `owner/repo` or a full `github.com/owner/repo` link. Public repos only.
Deep links work too: `?repo=owner/repo`.

Honest example: we roasted our own
[PasteCut](https://github.com/mglgulyash/pastecut) first.
**67/100, grade B.** README 95. Activity 94. Community… **8/100**.
Good README, live demo, MIT license — and nobody knows it exists yet.
The roast wrote itself. Top fix: get it in front of users.

## How scoring works

Public GitHub API data only: README presence/depth, description, topics,
license, stars/forks/watchers, open issues, languages, repo size, and
push recency.

| Category | Weight |
|---|---|
| Community | 30% |
| README | 20% |
| Code Health | 20% |
| Activity | 15% |
| Trust / Security basics | 15% |

It roasts what visitors see first — the stuff that decides whether someone
stars, forks, or bounces. It cannot see your code quality, tests, or secret
leaks, and it doesn't pretend to.

## Run locally

```bash
npm test          # Node tests for parser + scoring
npm run serve     # http://localhost:8000
```

Static site, zero dependencies. Deploys to GitHub Pages as-is
(branch `main`, folder `/ (root)`).

## Privacy

No token, no uploads, no tracking, no analytics. Your browser talks directly
to the GitHub public API. Results are cached in memory only.

## Star it ⭐

If RoastForge told you the truth about your repo, star it:
https://github.com/mglgulyash/roastforge

Then roast a friend's repo. Harshest score wins nothing but respect.

## License

MIT
