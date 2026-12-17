# Plan

v1 is live: checker, block, installer, share card, Pages deploy with CI. This is the backlog for whoever picks it up next. Each item is independent; one agent per item, one owner per file. Read [AGENTS.md](AGENTS.md) first; its gates apply to every item.

## Shipped in v1

- Live checker with highlighter marks, red strings to charge cards, a stamp score, and a HUD of computed numbers.
- The block rendered with line numbers and rule anchors; copy, download and `curl | sh` install for four agent files.
- Share via Web Share (with the card PNG where supported) or the clipboard; `#beat=N` challenge links.
- CSP-enforced privacy, light and blueprint-dark themes, reduced motion, verified in Chromium, WebKit (iPhone) and Firefox.

## Next

1. **Detector false positives from real replies.** Collect 30 real agent replies (owner's own transcripts; nothing private committed: paraphrase into fixtures). Add a fixture file of clean-but-flagged lines and tune patterns until each is clean. Gate: `CLEAN` stays 0, `GUILTY` ≥ 90, every new pattern has a fixture. Files: `site/detector.js`, `test/detector.test.mjs`.
2. **Stop hook.** A Claude Code `Stop` hook (and Codex equivalent) that runs `scan()` on the agent's final message and, above a threshold, returns it with the charges for one retry. Needs the false-positive work first: a hedge before a destructive action is correct behavior. Ship as `site/hook/` with its own install line. Files: new.
3. **Per-rule share cards.** `card.js` draws the top three charges; add a variant that quotes the single worst line large. Gate: `og.png` unchanged unless intended. Files: `site/card.js`.
4. **More agent files.** `.cursor/rules/*.mdc` needs front matter; `.windsurfrules`, `CONVENTIONS.md` for Aider. Add to the picker only with an installer test per target. Files: `site/index.html`, `site/install.sh` (outside the heredoc), `test/install.test.mjs`.
5. **Custom domain.** If the owner picks one: `site/CNAME`, update absolute `og:url`/`og:image` in `index.html`, the `site=` default in `install.sh`, and the README. Then `npm run verify -- --url https://<domain>/`.
6. **Social preview check.** After any change to `og.png` or meta tags, confirm the card renders in a link-preview debugger and record the result in the PR's review evidence.

## Not doing

- Accounts, a backend, stored pastes or analytics. The privacy claim is the product.
- Rewriting replies automatically. The checker points; the block fixes the cause.
