# Plugins de Claude Code

Desde una terminal con la CLI `claude`, una línea por vez. En PowerShell sin política de scripts, usar `claude.cmd`.
Dentro de una sesión de Claude Code también sirve la forma `/plugin ...`.

Correr los `marketplace add` **de a uno**, no en paralelo (ver "Errores conocidos" en el README).

## Activos

```
claude plugin marketplace add JuliusBrussee/caveman
claude plugin install caveman@caveman

claude plugin marketplace add anthropics/claude-plugins-official

claude plugin marketplace add AgriciDaniel/claude-seo
claude plugin install claude-seo@agricidaniel-claude-seo
claude plugin disable claude-seo@agricidaniel-claude-seo
```

`claude-seo` queda desactivado (las skills `seo-*` se leen del disco, ver `config/CLAUDE.md`). Para usarlo: `claude plugin enable claude-seo@agricidaniel-claude-seo`, reiniciar y `/seo setup`.

## Mods propios (marketplace local `felipe-mods`)

Están en [mods/](mods). Copiar la carpeta a `~/.claude/mods` y registrarla:

```
claude plugin marketplace add ~/.claude/mods
claude plugin install agent-sync@felipe-mods
claude plugin install agent-watch@felipe-mods
claude plugin disable agent-watch@felipe-mods
```

`agent-sync` queda activo; `agent-watch` desactivado.

## Cuentas múltiples (clauth)

`clauth` administra varias cuentas de Claude Code (perfiles). Se instala con su propio instalador; no se reinstala desde acá. Si ya está (`claude plugin list`), no tocar. Queda activo.

## Instalados pero desactivados

```
claude plugin marketplace add affaan-m/ECC
claude plugin install ecc@ecc
claude plugin disable ecc@ecc

claude plugin install superpowers@claude-plugins-official
claude plugin disable superpowers@claude-plugins-official

claude plugin install vercel@claude-plugins-official
claude plugin disable vercel@claude-plugins-official

claude plugin install frontend-design@claude-plugins-official
claude plugin disable frontend-design@claude-plugins-official
```

> `superpowers` sale de `claude-plugins-official`. No hace falta `marketplace add obra/superpowers`: ese marketplace se registra como `superpowers-dev` y no se usa.

> ECC queda desactivado para ahorrar tokens (~290 skills en cada sesión). `config/CLAUDE.md` indica qué skills suyas leer directo del disco. Para usar sus comandos o agentes: `claude plugin enable ecc@ecc`, reiniciar, y `/plugin configure ecc@ecc` la primera vez.
