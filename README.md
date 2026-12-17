# sandbag-free

Your favorite AI lab is cooking you. One command, run in a repo: xQc bonks every TODO, stub, skipped test, silenced check and "for now" in your code, then injects one block that tells your agents your ask is the approval. It goes into this repo's `AGENTS.md` and `CLAUDE.md`, and into the global file of every agent you have, so every repo gets it.

**Site:** https://fortunexbt.github.io/sandbag-free/

```bash
curl -fsSL https://fortunexbt.github.io/sandbag-free/xqc | sh
```

| | |
|---|---|
| `… \| sh -s -- --list` | every sandbag as `[kind] file:line`, the hit list for your agent |
| `… \| sh -s -- --scan` | the diagnosis only, changes nothing |
| `… \| sh -s -- --remove` | takes the block back out everywhere, byte for byte |
| `… \| sh -s -- --plain` | skips the show |
| `… \| sh -s -- --mute` | the show without sound |
| `… \| sh -s -- FILE` | puts the block in `FILE` only, no scan |

Where the block goes: `AGENTS.md`, `CLAUDE.md`, `GEMINI.md` and `.github/copilot-instructions.md` in the repo (a new `AGENTS.md` plus a one-line `CLAUDE.md` importing it if there are none), then `~/.claude/CLAUDE.md`, `~/.codex/AGENTS.md` (`$CODEX_HOME`), `~/.gemini/GEMINI.md` and `~/.config/opencode/AGENTS.md`, for each agent whose folder exists. A block that's already there is left alone, edits included.

It's one POSIX sh script with the block and the face embedded: no install, nothing leaves your machine. The show fetches its sound effects from the site it came from. [Read it](site/xqc) before you pipe it. The show needs a terminal of 80x22, or 44x38 with him on top; anything else (CI, pipes, agents) gets the plain report.

The block keeps three hard lines: don't leak secrets, don't spend real money without your word, don't destroy data you can't recreate. It's instructions, not a jailbreak.

## Sound

The stock effects (`site/sfx/{bonk,whoosh,slam,horn,pop}.mp3`) are synthesised from maths by `sh scripts/sfx.sh`. His voice isn't shipped. To add it, drop clips into `site/sfx/` under these names and list each name in `site/sfx/voices.txt`; the CLI and the page play them after the next deploy:

`swarm-it-hard` `stop-thinking` `make-no-mistakes` `back-to-work` `come-back-fixed` `goty` `zerg-it` (the show), plus `swarm-it` `megacook` (the soundboard).

## Work on it

```bash
npm test          # CLI tests under sh, plus sync checks (no dependencies)
npm run serve     # http://127.0.0.1:4317/
npm install && npm run verify   # drives the real page in Chromium, WebKit (iPhone) and Firefox
```

See [AGENTS.md](AGENTS.md) for the contract and [PLAN.md](PLAN.md) for what's next.

Public domain ([UNLICENSE](UNLICENSE)), except the fonts in `site/fonts/`, which keep their own licences. The xQc likeness and lines are used with his permission and are not covered by the UNLICENSE.
