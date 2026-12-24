# Plan

v3 hunts sandbagging in four places (code, rules and memories, replies, and live through the guard), across every project at once. Each item below is independent. Read [AGENTS.md](AGENTS.md) first; its gates apply to every item.

## Next

1. **His voice.** The owner drops clips into `site/sfx/` (names in the README) and lists them in `voices.txt`. No code change; the page and the show pick them up.
2. **More languages in the reply detector.** `asks` in `site/xqc` reads English only. Add phrases from real transcripts, with a test for each, and keep precision above recall: a wrong bounce costs more trust than a missed one.
3. **A guard for more agents.** Cursor, Gemini CLI and opencode have their own hooks. Same script, `--hook`, a new wrapper each, and a live test in the real agent before it's claimed.
4. **More agent files.** `.windsurfrules`, `CONVENTIONS.md` for Aider. One installer test per target. Files: `site/xqc` (`agent_files`), `test/xqc.test.mjs`.
5. **Custom domain.** `site/CNAME`, the absolute URLs in `index.html` and `prompt.txt`, `live` in `app.js`, the `site=` default in `site/xqc`, the README, then `npm run demo` and `npm run verify -- --url https://<domain>/`.

## Not doing

- Accounts, a backend, telemetry. Nothing leaves the user's machine.
- Public model rankings. `--replies` measures one person's transcripts; it isn't a benchmark.
- Fixing sandbags itself. xqc points and `--fix` hands the list to an agent.
