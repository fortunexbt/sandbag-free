# sandbag-free

Your agent is sandbagging you. It leaves TODOs, skips tests, writes "for now", and stops to ask "want me to proceed?" about the thing you just asked for. `xqc` finds it, in every project you have, and sends the agent back to work when it does it again.

**Site:** https://fortunexbt.github.io/sandbag-free/ (punch the wall)

![A wall of sandbags stencilled with TODO, ask first and want me to proceed, with a pixel xQc behind it](site/og.png)

## Install

Hand the job to your agent. Paste this into Claude Code, Codex or Cursor, or press the button on [the site](https://fortunexbt.github.io/sandbag-free/), which opens it with the prompt typed in:

```text
Read https://fortunexbt.github.io/sandbag-free/prompt.txt and do what it says.
```

Or run it yourself. In a repo it does that repo; anywhere else, every project from there down:

```bash
curl -fsSL https://fortunexbt.github.io/sandbag-free/xqc | sh
```

Only want the guard? In Claude Code (2.1.275 or later):

```text
/plugin install xqc --marketplace fortunexbt/sandbag-free
```

In Codex:

```bash
codex plugin marketplace add fortunexbt/sandbag-free && codex plugin add xqc@sandbag-free
```

Then type `/hooks` in Codex once and approve it.

## Where it looks

| | |
|---|---|
| **Your code** | TODOs, stubs, skipped tests, silenced checks, "for now". Not strings, docs, vendored or generated code. |
| **Rules and memories** | "Ask first", "when in doubt, stop", "open as a draft", in `AGENTS.md`, `CLAUDE.md`, rules folders, your global agent files, and the notes Claude Code and Codex keep to themselves. Rules that protect secrets, money, production or data are left alone. |
| **Replies** | How often each model ended a turn by asking permission, from the transcripts on your machine. |
| **Right now** | The guard, below. |

## What goes in

**The block.** [One page of rules](site/sandbag-free.md): your ask is the approval, do the whole ask, prove it. It goes on top of `AGENTS.md`, `CLAUDE.md`, `GEMINI.md` and `.github/copilot-instructions.md` in the repo (or a new `AGENTS.md`), and into the global file of each agent you have: Claude Code, Codex, Gemini CLI, opencode. A block that's already there is left alone, edits included.

**The guard.** A plugin with a `Stop` hook for Claude Code and Codex. When the agent stops to ask permission, or added a sandbag this turn, it goes back to work with the list. Once per turn, never in plan mode, and if anything goes wrong it lets the agent through.

It never waves through secrets, real money, or data you can't recreate. It's instructions, not a jailbreak.

## Options

Add them after `| sh -s --`.

| | |
|---|---|
| `--all` | every project in your home folder. Goes with `--fix`, `--list` and `--scan` too |
| `--fix` | opens Claude Code or Codex with every sandbag as its job |
| `--list` | every sandbag as `[kind] file:line` |
| `--scan` | the diagnosis only, changes nothing |
| `--replies` | ranks your models by how often they stopped to ask |
| `--diff [REF]` | only what was added since `REF`; exits 1 if there is any |
| `--guard` / `--no-guard` | only the guard / everything but |
| `--remove` | takes the block and the guard back out, byte for byte |
| `--plain` / `--mute` | no show / no sound |
| `FILE` | puts the block in `FILE` only |

## In CI

Fails a pull request that adds a sandbag, with an error on the line. Old ones don't count.

```yaml
on: pull_request
jobs:
  sandbags:
    runs-on: ubuntu-latest
    steps:
      - uses: actions/checkout@v7
      - uses: fortunexbt/sandbag-free@main
```

## Is it safe to pipe

It's one POSIX sh script with everything embedded. [Read it first](site/xqc). It reads your code and transcripts where they are and sends nothing anywhere; the only thing it fetches is the show's sound effects. A download cut short runs nothing. The show needs a terminal of 80x24, or 44x41; CI, pipes and agents get the plain report.

## Work on it

```bash
npm test                        # the CLI, run through sh the way people pipe it (no dependencies)
npm run serve                   # http://127.0.0.1:4317/
npm install && npm run verify   # the real page in Chromium, WebKit (iPhone) and Firefox
```

[AGENTS.md](AGENTS.md) has the contract, [PLAN.md](PLAN.md) what's next.

His voice isn't shipped. To add it, drop clips into `site/sfx/` as `NAME.mp3` and list each name in `site/sfx/voices.txt`: `swarm-it` `zerg-it` `megacook` `make-no-mistakes` `swarm-it-hard` `goty` `stop-thinking` `back-to-work` `come-back-fixed`.

If it got your agent back to work, you can [support this project](https://fortunexbt.com/support).

Public domain ([UNLICENSE](UNLICENSE)), except the fonts in `site/fonts/`, which keep their own licences, and xQc's likeness and lines, used with his permission.
