# Routing de skills (referencia)

Leer sólo cuando ninguna skill del listado de la sesión encaja con la tarea. Las descripciones del listado ya dicen cuándo se usa cada skill; esta tabla es respaldo.

**Skills aparcadas:** tabla con rutas en CLAUDE.md §6. Volver a mostrar una: mover de `skills-off/` a `skills/` o recrear el enlace a `~/.agents/skills/<nombre>`. SEO profundo: `claude plugin enable claude-seo@agricidaniel-claude-seo`, reiniciar, deshabilitar al terminar.

## Tareas → skill

| Task | Skill |
|---|---|
| New UI / landing / page | `frontend-design`, then `design-taste-frontend` |
| Redesign existing UI | `redesign-existing-projects` |
| UI polish, audit, critique | `impeccable`, `emil-design-eng`, `web-design-guidelines` |
| Animation / motion | `animate` |
| Design tokens / design system | `design-system` |
| Logo, brand, banners, icons | `design`, `banner-design` |
| Visual HTML artifact, prototype, dashboard | `web-design-engineer` |
| Multi-component HTML artifact with state/routing | `web-artifacts-builder` |
| Theme for artifact / Anthropic brand | `theme-factory` / `brand-guidelines` |
| Poster / static art / generative art | `canvas-design`, `algorithmic-art` |
| React / Next.js perf | `vercel-react-best-practices` |
| Run app / see change working | `run` |
| Test local web app | `webapp-testing` |
| Browser steps by hand: click, fill, snapshot. Test scripts: `webapp-testing` | `playwright-cli` |
| Code structure, callers, dead code | `codebase-memory` |
| Over-engineering audit of diff / repo | `ponytail-review` / `ponytail-audit` |
| Code review / security | `caveman:caveman-review` + `code-review` (+ `security-review` if auth/permissions/external input) |
| Commit message | `caveman:caveman-commit` |
| Token usage question | `caveman:caveman-stats` |
| CLAUDE.md / memory file growing | `caveman:caveman-compress` |
| Project lacks CLAUDE.md | `init` |
| Too many permission prompts | `fewer-permission-prompts` |
| "From now on…", "every time…", "allow X", hooks | `update-config` |
| Keyboard shortcuts | `keybindings-help` |
| Repeat at interval / scheduled automation | `loop` / `schedule` |
| Marketing copy | `copywriting`, `copy-editing`, `marketing-psychology` |
| Customer research | `customer-research` |
| SEO | `seo`, `seo-audit`, `claude-seo:*` |
| Word / PDF / PPT / Excel | `docx`, `pdf`, `pptx`, `xlsx` |
| Long doc / spec writing | `doc-coauthoring` |
| Internal comms (status, newsletter, incident) | `internal-comms` |
| Web scraping | `scrapling-official` |
| AI images | `ai-image-generation` |
| Slack GIF | `slack-gif-creator` |
| MCP server | `mcp-builder` |
| Create skill / find skill | `skill-creator`, `find-skills` |
| Claude API / SDK | `claude-api` |
| Plan / design / spec: interview before building (writes ADR + glossary) | `grill-with-docs` (user-invoked only: `/grill-with-docs`) |
| Stress-test an idea without writing docs | `grilling` |
| Domain terms, GLOSSARY.md, ADRs | `domain-modeling` |

## Superpowers (plugin deshabilitado: leer el SKILL.md a demanda)

Ruta: `~/.claude/plugins/cache/claude-plugins-official/superpowers/<versión>/skills/<nombre>/SKILL.md` (glob `*/` para la versión).

| Task | Skill |
|---|---|
| Implementing a feature (tests first) | `test-driven-development` |
| Hard bug, unclear root cause | `systematic-debugging` |
| Complex / multi-file task, before coding | `writing-plans`, then `executing-plans` |
| Exploring alternative designs | `brainstorming` |
| Independent parallel work / subagent split | `dispatching-parallel-agents`, `subagent-driven-development` |
| Multi-branch work / wrapping up branch | `using-git-worktrees`, `finishing-a-development-branch` |
| Requesting / receiving review | `requesting-code-review`, `receiving-code-review` |
| Before marking task complete | `verification-before-completion` |

## ECC (plugin deshabilitado: leer a demanda)

Skills: `~/.claude/plugins/cache/ecc/ecc/<versión>/skills/<nombre>/SKILL.md`. Agentes: `.../agents/<nombre>.md`.

| Task | ECC skill / agent |
|---|---|
| Context/token budget, when to compact | `strategic-compact`, `context-budget`, `token-budget-advisor` |
| React / frontend patterns, perf | `react-patterns`, `react-performance`, `frontend-patterns` |
| Next.js / Vite | `nextjs-turbopack`, `vite-patterns` |
| Accessibility (WCAG) | `accessibility`, `frontend-a11y`; agent `a11y-architect` |
| Motion deep dive | `motion-foundations`, `motion-patterns`, `motion-advanced` |
| UI feel, glass style | `make-interfaces-feel-better`, `liquid-glass-design` |
| Dashboard | `dashboard-builder` |
| Slides in HTML | `frontend-slides` |
| Video with code | `remotion-video-creation` |
| Browser QA / E2E | `browser-qa`, `e2e-testing` |
| API / backend / errors | `api-design`, `backend-patterns`, `error-handling` |
| DB | `postgres-patterns`, `prisma-patterns` |
| Docker / deploy | `docker-patterns`, `deployment-patterns` |
| GitHub ops | `github-ops` |
| Research before building | `search-first`, `deep-research` |
| Review agents | `react-reviewer`, `typescript-reviewer`, `security-reviewer`, `performance-optimizer`, `build-error-resolver` |

## Reglas de uso

- Si la tarea encaja sólo en una tabla de plugin deshabilitado y ninguna skill activa la cubre: leer ese SKILL.md (o agente .md) y seguirlo. No habilitar el plugin ni listar la carpeta entera.
- Si hace falta un slash command, hook o agente de un plugin deshabilitado: decirle al usuario `claude plugin enable <plugin>`, reiniciar, y `claude plugin disable <plugin>` después.
