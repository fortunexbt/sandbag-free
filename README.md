# sandbag-free

Your favorite AI lab is cooking you. One command, run in your repo: xQc bonks every TODO, stub, skipped test, silenced check and "for now" in it, then puts one block on top of `AGENTS.md` and `CLAUDE.md` that tells your agents your ask is the approval.

**Site:** https://fortunexbt.github.io/sandbag-free/

```bash
curl -fsSL https://fortunexbt.github.io/sandbag-free/xqc | sh
```

| | |
|---|---|
| `… \| sh -s -- --list` | every sandbag as `file:line`, to hand to your agent |
| `… \| sh -s -- --scan` | the diagnosis only, changes nothing |
| `… \| sh -s -- --remove` | takes the block back out, byte for byte |
| `… \| sh -s -- --plain` | skips the show |
| `… \| sh -s -- FILE` | puts the block in `FILE` only, no scan |

It's one POSIX sh script with the block and the face embedded: no install, no network calls of its own, nothing leaves your machine. [Read it](site/xqc) before you pipe it. The show needs an 80x24 terminal; anything else (CI, pipes, agents) gets the plain report. A block that's already there is left alone, edits included.

The block keeps three hard lines: don't leak secrets, don't spend real money without your word, don't destroy data you can't recreate. It's instructions, not a jailbreak.

## Work on it

```bash
npm test          # CLI tests under sh, plus sync checks (no dependencies)
npm run serve     # http://127.0.0.1:4317/
npm install && npm run verify   # drives the real page in Chromium, WebKit (iPhone) and Firefox
```

See [AGENTS.md](AGENTS.md) for the contract and [PLAN.md](PLAN.md) for what's next.

Public domain ([UNLICENSE](UNLICENSE)), except the fonts in `site/fonts/`, which keep their own licences. The xQc likeness is used with his permission and is not covered by the UNLICENSE.
