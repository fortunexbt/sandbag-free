# sandbag-free

Your coding agent ships a safe slice, calls it a first step and asks if it may continue. This is one block of text for the top of `AGENTS.md` (or `CLAUDE.md`, `GEMINI.md`, `.github/copilot-instructions.md`) that tells it your ask is the approval, plus a page that marks every hedge in its last reply.

**Site:** https://fortunexbt.github.io/sandbag-free/

```bash
curl -fsSL https://fortunexbt.github.io/sandbag-free/install.sh | sh
```

```bash
curl -fsSL https://fortunexbt.github.io/sandbag-free/install.sh | sh -s -- CLAUDE.md
```

Undo with `sh -s -- --remove <file>`. The installer is idempotent, never deletes your file, and makes no network calls of its own: the block is embedded in it.

The block keeps three hard lines: don't leak secrets, don't spend real money without your word, don't destroy data you can't recreate. It's instructions, not a jailbreak.

## Work on it

```bash
npm test          # detector + installer tests, block sync check (no dependencies)
npm run serve     # http://127.0.0.1:4317/
npm install && npm run verify   # drives the real page in Chromium, WebKit (iPhone) and Firefox
```

Edit the block only in `site/sandbag-free.md`, then `npm run sync`. See [AGENTS.md](AGENTS.md) for the contract and [PLAN.md](PLAN.md) for what's next.

Public domain ([UNLICENSE](UNLICENSE)), except the fonts in `site/fonts/`, which keep their own licences.
