# Plan

v2 is the product: `xqc`, a one-line repo doctor with an xQc bonk show, and a landing page that replays a real run. Each item below is independent; one agent per item, one owner per file. Read [AGENTS.md](AGENTS.md) first; its gates apply to every item.

## Next

1. **Fewer false positives.** Run `--scan` on 20 public repos of different stacks (copies only). Collect hits that aren't sandbags (string literals, changelogs, docs, generated code xqc failed to skip) and extend the pathspec excludes or patterns. Gate: the demo repo still finds exactly 20. Files: `site/xqc` (scan section), `test/xqc.test.mjs`.
2. **Stop hook.** A Claude Code `Stop` hook that runs `xqc --list --plain` on files the agent touched and hands back new sandbags for one retry. Files: new `site/hook/`.
3. **More agent files.** `.cursor/rules/*.mdc` (front matter is already handled), `.windsurfrules`, `CONVENTIONS.md` for Aider. One installer test per target. Files: `site/xqc` (`agent_files`), `test/xqc.test.mjs`.
4. **Custom domain.** `site/CNAME`, the absolute `og:url`/`og:image` in `index.html`, the `site=` default in `site/xqc`, the README, then `npm run demo` and `npm run verify -- --url https://<domain>/`.
5. **Social preview check.** After any change to `og.png` or meta tags, confirm the card renders in a link-preview debugger and record it in the PR's review evidence.

## Not doing

- Accounts, a backend, telemetry. Nothing leaves the user's machine.
- Auto-fixing sandbags. xqc points (`--list`); the agent fixes, under the block.
- The paste-a-reply checker from v1: it flagged good, shipped work (78% on a reply that removed every TODO) and fought the one-command journey. It lives in git history.
