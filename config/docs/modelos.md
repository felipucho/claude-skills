# Sistema de modelos, esfuerzo y tokens

Qué modelo usar, cuánto pensar y cómo no pagar contexto de más. Las reglas resumidas viven en `~/.claude/CLAUDE.md` (secciones 5 y 7); este archivo es la referencia completa.

## Por qué (datos)

Fuente: `~/.claude/stats-cache.json`, última actualización 2026-08-29 (no incluye noviembre).

- Opus 5 produjo ~2,1 M tokens de salida: ~53 % del output de Claude. La familia Opus completa: ~77 %. Sonnet: ~17 %. Haiku: prácticamente nada.
- El output es lo más caro y lo más lento. Ahí está el ahorro: la mayoría del trabajo mecánico no necesita Opus.
- La caché de prompt funciona: lecturas ~21× escrituras en Opus 5. Por eso el prefijo fijo (CLAUDE.md, listados de skills y agentes) tiene que ser chico y estable: se escribe en caché al empezar cada sesión y se relee en cada turno.

## Niveles

| Nivel | Modelo (alias) | Úsalo para | Esfuerzo | Costo relativo* |
|---|---|---|---|---|
| Rápido | Haiku 5.5 (`haiku`) | Buscar, leer, cambios mecánicos, pipelines ya definidos (ej. `plano.py`), commits, resúmenes | low | ≈1× |
| Default | Sonnet 5.5 (`sonnet`) | Features, bugs normales, refactors de más de 3 archivos, revisión de PR, documentación | medium | ≈3× |
| Profundo | Opus 5.5 (`opus`) | Arquitectura, trade-offs, bug sin causa tras 2 intentos, revisión de seguridad profunda | high | ≈5× |
| Fuera del ruteo | Fable 5.2 (`fable`) | Elección explícita cuando el caso lo justifica. Sin costo verificado en esta instalación | según caso | no verificado |

\* Ratios orientativos. No verifiqué los precios exactos de la familia 5.x: antes de decidir con números, consultar la página de precios.

## Elegir en 3 preguntas

1. ¿Es buscar, leer, correr un pipeline ya definido o un cambio mecánico con plan claro? → **Haiku**, esfuerzo low.
2. ¿Es código con diseño ya decidido, de 1 a 3 archivos o un refactor acotado? → **Sonnet**, esfuerzo medium.
3. ¿Hay que decidir entre alternativas con consecuencias, o ya fallaron 2 intentos? → **Opus**, esfuerzo high.

Ante la duda: Sonnet. Opus no es "por las dudas".

## Subagentes

Pasar siempre `model` en cada llamada al Agent tool. Si no se pasa, el subagente hereda el modelo de la sesión: una sesión en Opus lanza subagentes en Opus.

| Agente | `model` | Nota |
|---|---|---|
| Explore | haiku | Búsqueda amplia |
| codebase-memory-scout | haiku | Búsqueda en el grafo |
| caveman:cavecrew-investigator | haiku | Localizar código. Su frontmatter ya fija haiku |
| caveman:cavecrew-builder | haiku | 1–2 archivos mecánicos. Sin modelo fijo: hereda, así que pasarlo. Sonnet si la lógica es delicada |
| caveman:cavecrew-reviewer | haiku | Diff chico. Sonnet para lógica, seguridad o 5+ archivos. Frontmatter ya fija haiku |
| codebase-memory, codebase-memory-auditor | sonnet | Sin modelo fijo en su frontmatter |
| general-purpose | sonnet | Opus sólo para diseño de sistema |
| Plan | sonnet | Opus sólo para arquitectura grande |
| plano-planificador (skill `plano`) | opus | Esfuerzo medio. Diseña y valida un plano; no dibuja |
| plano-ejecutor (skill `plano`) | haiku | Esfuerzo bajo. Corre `plano.py all` y mira el PNG; no escribe archivos |
| seo-cluster, seo-content, seo-drift, seo-geo, seo-sxo | sonnet | El plugin claude-seo los fija en opus en su frontmatter. Pasar sonnet en la llamada salvo análisis profundo |

Precedencia documentada: parámetro de la llamada > frontmatter del agente > `CLAUDE_CODE_SUBAGENT_MODEL` (no puesta) > modelo de la sesión. Verificar en la versión instalada antes de depender de ella en algo crítico.

## Esfuerzo (effort)

| Nivel | Cuándo |
|---|---|
| low | Mecánico, pipelines, commits, respuestas cortas |
| medium | Default. Ya está en `settings.json` (`effortLevel: medium`) |
| high | Diseño, bugs difíciles, revisión de seguridad |
| xhigh / max | Sólo si el usuario lo pide explícitamente. Gastan muchos tokens de razonamiento y tiempo |

## Fast mode

Apagado. Es más rápido, pero por lo general cuesta más por token. No verifiqué el precio en esta instalación: consultarlo antes de activarlo, y sólo si el usuario lo pide con urgencia.

## Cambiar de modelo

- Modelo de la sesión: lo cambia el usuario con el selector de modelo de la app. Claude sugiere, no cambia solo.
- Subir un nivel tras 2 intentos fallidos o si la respuesta sale superficial.
- Bajar un nivel cuando lo que queda es mecánico (por ejemplo, aplicar un plan ya aprobado).

## Higiene de contexto

- Tarea nueva sin relación con la anterior = sesión nueva (o `/clear` en CLI). No arrastrar contexto viejo.
- `/compact` al cerrar una fase, no al empezar.
- No activar ni desactivar servidores MCP ni plugins a mitad de sesión: cambia el prefijo y rompe la caché del prompt.
- Después de agregar skills, plugins o agentes, medir el prefijo fijo:

```bash
node "C:/Users/felipe/.claude/tools/auditar-contexto.js"
```

## Config actual (2026-11-10)

- `effortLevel: medium` en `settings.json`.
- `CLAUDE_CODE_SUBAGENT_MODEL` **no** está puesto. Hay reportes contradictorios sobre su precedencia; en 2.1.236 se reportó que anula el modelo del frontmatter y el de cada llamada. Por eso el ruteo es por llamada.
- caveman ultra: output corto, ya activo.
- Hooks de codebase-memory (Grep/Glob, Read, inicio de sesión, subagentes): se dejan, la regla de búsqueda por grafo depende de ellos. Fallan abiertos.

## Pendiente de decisión del usuario (no aplicado)

- **AutoCAD:** `cad-mcp` expone 213 herramientas y `autocad-lisp` 8. El flujo de planos usa `plano.py` por COM, no las MCP. Sacarlas de `.mcp.json` evita nombres de herramientas en cada sesión de esa carpeta y el arranque de los servidores.
- **Plugin `claude-seo`:** 26 skills y 19 agentes. Deshabilitarlo cuando no se hace SEO; se leería a demanda, igual que ECC.
- **Conectores conectados:** Canva (43 herramientas), Vercel (16), Google Drive (13), Supabase (7), Figma (2). Apagarlos en las sesiones donde no se usan.
- **Plugin `engineering` de la app:** 8 servidores sin autenticar y 2 sin URL (Gmail, Google Calendar). Si no se usan, desactivarlo.
- **`settings.json` → `autoMode.environment`:** tiene entradas contradictorias (dos "uso principal", dos "source control" con datos distintos). Es configuración de seguridad del clasificador de permisos: no se tocó.
- **Credenciales:** `~/.claude/.credentials.json.aparte` y `.credentials.json.bak-pre-clauth` son copias en texto plano. Borrarlas sólo tras confirmar que nada las usa.

## Archivo de respaldo

`~/.claude/archivo-2026-11-10/`: copias viejas de skills y agentes SEO (versión 2.2.5) que el plugin `claude-seo` 2.4.2 reemplaza. Para restaurar, mover de vuelta a `~/.claude/skills/` y `~/.claude/agents/`.
