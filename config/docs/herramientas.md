# Tool setup details

Moved out of CLAUDE.md to keep the always-loaded context small. Read only when the task needs it.

## agent-desktop (desktop GUI automation)
- Missing CLI: `npm install -g agent-desktop`, then `agent-desktop status`.
- Missing skill: `npx skills add vercel-labs/agent-desktop --skill agent-desktop --skill agent-desktop-windows -g -y`, then merge the Windows SKILL.md and `references/` into `agent-desktop` and remove the Windows skill. `npx skills update` undoes the merge.
- Overlay: the renderer checks the exe name. Copy `%APPDATA%\npm\node_modules\agent-desktop\bin\agent-desktop-win32-x64.exe` to `agent-desktop.exe` in that folder (redo after every npm reinstall).

## Voice / TTS (ElevenLabs)
- Skill `text-to-speech` (elevenlabs/skills).
- Key in user env `ELEVENLABS_API_KEY` (read it with `[Environment]::GetEnvironmentVariable(..., "User")`; never print it).
- His defaults: voice Mauricio `94zOad0g7T7K4oa7zhDq` (latam), `eleven_v4`, stability 0.4, similarity 0.8; direct tone with audio tags (e.g. `[confident]`, `[smiling]` on the closing line).
- Before generating, check his latest item in `/v1/history` in case he changed them.
