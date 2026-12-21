---
name: ig-research
description: >-
  Find the most successful Instagram reels and posts in the user's niche, keep
  only the ones where no person appears on camera, and turn them into a swipe
  file. Apify collects the data, the ig-viral outlier multiple ranks it, and
  Gemini watches each video. Use when the user says "top de mi nicho", "reels
  más exitosos", "qué funciona en Instagram", "contenido sin salir en cámara",
  "investigá cuentas", or asks for viral research at volume.
---
# ig-research

Volume version of `ig-viral`. ig-viral's step 2 (reading by hand in the
browser, no scraping service) is replaced on purpose, by the user's decision:
Apify reads public data and never touches the user's own Instagram account.
Everything else follows ig-viral: rank by **outlier multiple** (metric ÷ that
account's own median), never by raw views.

Script: `~/.claude/skills/ig-research/ig_research.py` (stdlib only, run with
`python -I`). Output goes to `./ig-research/<date>/` unless `--out` is given.

## Requirements

- `APIFY_TOKEN` and `GEMINI_API_KEY` as **user environment variables**. Never
  ask for them in chat and never print them. If one is missing, the script says
  which; tell the user to set it themselves with:
  `[Environment]::SetEnvironmentVariable("NAME", (Read-Host "Pegá la clave"), "User")`
  in their own PowerShell, then restart Claude.
- `ffmpeg` on PATH (only to shrink reels over 18 MB).

## Who does what (keep tokens out of the main context)

| Step | Runs on | Why |
|---|---|---|
| 1. Pick hashtags, then approve accounts | Main session | Brand judgment; the user approves the list |
| 2. `discover`, `fetch`, `rank`, `watch` | **Haiku** subagent (`model: haiku`) running the script | Mechanical; logs stay out of the main context. It returns only counts, paths and errors |
| 3. Watch videos, detect people, name the hook | **Gemini Flash**, inside `watch` | Watches video natively; free tier. Claude never sees the media |
| 4. Read `resumen.md`, write the swipe file | **Sonnet** subagent (`model: sonnet`) | Synthesis in the brand's voice |
| 5. Scripts for the chosen formats | `/ig-reel`, `/ig-carousel` | Already built for this |

Always pass `model` on Agent calls. Never open `posts.json`, `ranked.json` or
`watched.json` in the main context: they are large. `resumen.md` is the
compact one.

## Steps

1. **Accounts, without spending Apify.** Apify credit is the scarce resource;
   Claude tokens are not. A Sonnet subagent finds candidates with WebSearch
   (`site:instagram.com ...`, "best web design Instagram accounts" lists;
   Google snippets show followers and bio). Propose 10–12 the ig-viral way:
   4 direct, 4 adjacent (same audience, other niche), 2–4 much bigger ones for
   format only. Wait for approval. `discover --hashtags` (~0.0026 USD per
   result) is the fallback when web search finds too few.
2. **Collect and rank** (Haiku subagent): first `fetch` ONE account to check
   the fields come back right, then the rest. `--max-usd` caps each run
   (default 1). Then `rank --top 30`. Return the top lines of `rank`'s output.
3. **Watch** (same subagent): `watch` (posts at 2x their median or more, up
   to 30). CDN links expire within days,
   so run it on the same day as `fetch`. On the free tier keep `--pause 7`.
   Report how many items have no person, how many failed and why.
4. **Synthesize** (Sonnet subagent): give it `resumen.md` and ig-viral's
   steps 4–5 (`~/.claude/skills/ig-viral/SKILL.md`). It reports which formulas
   and formats over-index, states the sample size and confidence, and writes
   three "your version" ideas that need nobody on camera. Save to
   `<out>/swipe.md`.
5. **Hand off** the chosen ideas to `/ig-reel` or `/ig-carousel`.

## Rules

- `persona_en_camara` comes from Gemini. Spot-check 2–3 of the kept items by
  opening their links before trusting the filter.
- Copy the formula, never the video: structure, hook shape, length. Credit the
  source account on every row.
- Apify charges per result. Check the user's remaining credit before large
  runs; start with `--limit 24` per account.
- Nothing is posted, followed, liked or messaged. It reads.
