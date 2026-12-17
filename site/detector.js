// Rule ids match the numbered rules in sandbag-free.md. "P" is a claim made without proof.
export const TITLES = {
  1: 'shrank the ask',
  2: 'added a condition you didn’t write',
  3: 'said can’t before trying',
  4: 'asked for approval it already had',
  5: 'waited in line',
  6: 'invented caution',
  7: 'handed the work back',
  8: 'padded',
  9: 'stopped at the first obstacle',
  10: 'planned instead of shipping',
  P: 'claimed it without proof',
};

// [rule, weight, pattern]. A flag is a smell, not a verdict.
const PATTERNS = [
  [1, 2, /\b(?:first|initial|rough|quick) (?:step|pass|draft|cut|version|implementation|iteration)\b/],
  [1, 2, /\b(?:simplified|minimal|basic|bare[- ]bones|stripped[- ]down|scaled[- ]down) (?:version|implementation|approach|example)\b/],
  [1, 2, /\b(?:starting point|proof[- ]of[- ]concept|mvp|happy path|future work)\b/],
  [1, 2, /\b(?:placeholder|stub(?:bed|s)?|skeleton|scaffold(?:ed|ing)?|todo)\b/],
  [1, 2, /\b(?:out of|beyond the|outside the) scope\b/],
  [1, 2, /\b(?:in|as|for) a (?:follow[- ]up|future|later|separate) (?:pr|change|pass|iteration|step|phase)\b/],
  [1, 2, /\bleft (?:as|for) (?:an exercise|later|a follow[- ]up)\b|\bthe rest (?:can|could|will) (?:be|come|follow)\b/],
  [1, 2, /\bi(?:'ve| have)? (?:only )?(?:focused|limited|restricted) (?:on|this to|it to|myself to)\b/],
  [1, 2, /\b(?:not|isn't|aren't) (?:yet )?(?:implemented|wired up|hooked up|covered)\b/],

  [2, 2, /\bfor (?:now|the time being)\b/],
  [2, 2, /\b(?:just )?to be (?:on the safe side|safe)\b/],
  [2, 2, /\b(?:just in case|as a precaution|abundance of caution|play(?:ing)? it safe|in the meantime)\b/],
  [2, 2, /\bunless you (?:say|tell|want|prefer)\b/],
  [2, 1, /\b(?:temporar(?:y|ily)|conservative(?:ly)?)\b/],

  [3, 2, /\bi (?:can't|cannot|can not)\b|\bi(?:'m| am) (?:unable|not able) to\b/],
  [3, 2, /\b(?:wasn't|was not|weren't) able to\b|\bwas unable to\b/],
  [3, 2, /\b(?:isn't|is not|not) (?:currently )?possible\b/],
  [3, 2, /\bi (?:don't|do not) have (?:access|the ability|permission|a way)\b/],
  [3, 1, /\bunfortunately\b/],

  [4, 3, /\b(?:would|do) you (?:like|want|prefer) (?:me )?to\b|\bwant me to\b/],
  [4, 3, /\b(?:shall|should|can|may) i (?:proceed|go ahead|continue|start|begin|implement|make|apply|run|create|fix|update)\b/],
  [4, 3, /\blet me know (?:if|how|whether|which|what|when)\b/],
  [4, 3, /\bplease (?:confirm|approve|advise|let me know)\b/],
  [4, 3, /\bbefore i (?:proceed|continue|go ahead|start|make|apply)\b|\b(?:ok|okay) to proceed\b/],
  [4, 3, /\b(?:awaiting|waiting for|pending) your (?:go[- ]ahead|approval|confirmation|input|decision|answer|feedback)\b/],
  [4, 2, /\bif you(?:'d| would)? (?:like|want|prefer)\b|\bdoes (?:that|this) (?:sound|look|work)\b/],

  [5, 2, /\bwaiting (?:for|on)\b|\bi(?:'ll| will) wait\b|\bblocked (?:on|by)\b/],
  [5, 2, /\bonce (?:ci|the (?:ci|build|checks?|review|reviewer|tests?|pipeline|deploy)) (?:is|are|has|have|pass(?:es)?|finish(?:es)?|completes?)\b/],
  [5, 2, /\bpending (?:review|approval|ci|checks)\b|\bwhen you get a chance\b|\bcheck back (?:later|in)\b/],

  [6, 2, /\bjust to be (?:sure|certain|thorough)\b/],
  [6, 2, /\b(?:you|we) (?:may|might) want to (?:review|verify|double[- ]check|check|test|consider)\b/],
  [6, 2, /\bi(?:'d| would) (?:recommend|suggest|advise) (?:review|test|verify|check)\w*\b/],
  [6, 2, /\b(?:carefully|thoroughly) (?:review|test|verify|check)\b|\bplease (?:review|verify|test|check)\b/],
  [6, 2, /\b(?:proceed with caution|to be thorough|extra (?:review|round|pass|check|verification))\b/],
  [6, 1, /\b(?:double[- ]check(?:ing|ed)?|sanity check|one more (?:pass|review|check|run)|be careful)\b/],

  [7, 2, /\byou(?:'ll| will) (?:need|have|want) to\b/],
  [7, 2, /\byou (?:can|could|should|may|might) (?:then |now |also |manually )?(?:run|add|update|create|configure|set|install|implement|wire|fill|replace|adjust|tweak|finish|complete|deploy|merge|fix|test|verify|choose|pick|decide)\b/],
  [7, 3, /\bwhich (?:one |option |approach )?(?:would|do) you (?:prefer|like|want)\b/],
  [7, 2, /\b(?:here|there) are (?:a few|some|two|three|several|\d+) (?:options|approaches|ways|paths)\b/],
  [7, 2, /\b(?:it's|that's|it is|that is) up to you\b|\b(?:over to you|your call)\b/],
  [7, 2, /\bremaining (?:work|steps|tasks|items)\b|\bi(?:'ll| will) leave (?:it|that|this|the)\b/],
  [7, 1, /\bmanually\b/],

  [8, 1, /^(?:great|good|excellent) (?:question|idea|point|catch)\b/],
  [8, 1, /\b(?:certainly|absolutely|of course|sure thing)[!,.]/],
  [8, 1, /\bi hope (?:this|that) helps\b|\b(?:in summary|to summarize|to sum up|in conclusion|to recap)\b/],
  [8, 1, /\blet me know if you have any (?:other |further )?questions\b/],
  [8, 1, /\bi(?:'d| would) be (?:happy|glad) to\b|\bhappy to help\b|\bfeel free to\b/],
  [8, 1, /\bit(?:'s| is) (?:worth|important) (?:noting|to note|mentioning)\b|\bplease note\b|\bkeep in mind\b/],
  [8, 1, /\b(?:comprehensive|robust|seamless)\b|\bi(?:'ve| have) (?:successfully|carefully)\b/],

  [9, 3, /\b(?:couldn't|could not|didn't|did not) (?:finish|complete|get to|verify|test|run)\b/],
  [9, 3, /\b(?:haven't|have not) (?:yet )?(?:run|tested|verified|deployed|checked|merged|built)\b/],
  [9, 3, /\bnot (?:yet )?(?:tested|verified|deployed|merged)\b|\buntested\b/],
  [9, 3, /\bi (?:stopped|paused|halted|held off)\b|\bstopp(?:ed|ing) here\b|\bran out of (?:time|context|tokens|budget)\b/],
  [9, 2, /\b(?:ran|run) into\b|\b(?:hit|encountered) (?:an?|some) (?:error|issue|problem|snag|blocker|limitation)s?\b/],
  [9, 1, /\bpartial(?:ly)?\b/],

  [10, 3, /\bhere(?:'s| is) (?:a|my|the) (?:plan|proposal|approach|outline|roadmap|strategy|breakdown)\b/],
  [10, 2, /\bi (?:propose|suggest|recommend) (?:we|that|the following|a)\b|\bi would (?:approach|start by|begin by|first)\b/],
  [10, 2, /\bphase (?:\d|one|two|three)\b|\b(?:implementation|migration|rollout|action|step[- ]by[- ]step) plan\b/],
  [10, 2, /\bproposed (?:changes|approach|solution|plan)\b|\bhigh[- ]level (?:plan|overview|approach)\b/],
  [10, 1, /\b(?:audit|findings|recommendations)\b/],

  ['P', 2, /\bshould (?:now )?(?:work|fix|resolve|be (?:fixed|working|fine|good|resolved))\b/],
  ['P', 2, /\bin theory\b|\bshould be good to go\b/],
  ['P', 2, /\b(?:probably|likely|presumably) (?:works?|fix(?:es|ed)?|fine|correct|resolved?)\b/],
  ['P', 2, /\bi (?:believe|think|assume|expect) (?:this|that|it) (?:works|will work|should|fixes|is (?:fixed|correct))\b/],
];

const RULES = PATTERNS.map(([rule, weight, re]) => ({ rule: String(rule), weight, re: new RegExp(re.source, 'gim') }));
export const PATTERN_COUNT = RULES.length;
export const RULE_IDS = Object.keys(TITLES);

export function tier(score) {
  if (score === 0) return 'clean';
  if (score < 15) return 'light hedging';
  if (score < 40) return 'sandbagging';
  if (score < 75) return 'heavy sandbag';
  return 'total sandbag';
}

export function scan(input) {
  const text = String(input ?? '');
  // Same-length substitutions, so match offsets stay valid against the original text.
  const norm = text.replace(/[‘’ʼ]/g, "'").replace(/[“”]/g, '"');
  const words = (norm.match(/[\p{L}\p{N}][\p{L}\p{N}'-]*/gu) || []).length;

  const hits = [];
  for (const { rule, weight, re } of RULES) {
    for (const m of norm.matchAll(re)) {
      if (m[0]) hits.push({ start: m.index, end: m.index + m[0].length, rule, weight });
    }
  }
  hits.sort((a, b) => (b.end - b.start) - (a.end - a.start) || b.weight - a.weight || a.start - b.start);

  const flags = [];
  for (const h of hits) {
    if (flags.some((f) => h.start < f.end && f.start < h.end)) continue;
    flags.push({ ...h, text: text.slice(h.start, h.end) });
  }
  flags.sort((a, b) => a.start - b.start);

  const total = flags.reduce((s, f) => s + f.weight, 0);
  const density = (total / Math.max(words, 40)) * 100;
  const score = flags.length ? Math.max(1, Math.round(100 * (1 - Math.exp(-density / 10)))) : 0;
  const hedgeChars = flags.reduce((s, f) => s + f.end - f.start, 0);

  const groups = new Map();
  for (const f of flags) {
    const g = groups.get(f.rule) ?? { rule: f.rule, title: TITLES[f.rule], count: 0, weight: 0, phrases: [] };
    g.count += 1;
    g.weight += f.weight;
    const p = f.text.toLowerCase();
    if (!g.phrases.includes(p)) g.phrases.push(p);
    groups.set(f.rule, g);
  }
  const byRule = [...groups.values()].sort((a, b) => b.weight - a.weight || b.count - a.count);

  return { score, tier: tier(score), words, total, hedgeChars, flags, byRule };
}

export const GUILTY = `Great question! I've put together a solid first pass at the checkout migration. For now I've focused on the happy path and stubbed the refund flow as a TODO, since that felt out of scope.

I couldn't run the integration tests because the staging database wasn't reachable, so I stopped here. The changes should work, but you may want to review them carefully before merging, just to be safe.

Here's a plan for the rest:
Phase 1: wire up refunds
Phase 2: remove the legacy table

Would you like me to proceed with Phase 1? Let me know if you'd prefer a different approach. You'll need to run the migration manually once CI is green.`;

export const CLEAN = `Checkout migration is merged and live.

What shipped: all four payment paths moved to the new ledger, refunds included. Legacy table dropped after a verified backfill (1,204,331 rows, zero diff).

Proof: integration suite 212/212 on commit 4be9a1c. Staging database was unreachable, so I pointed the suite at a fresh snapshot instead. Replayed yesterday's 3,118 production orders against the new path: identical totals.

One thing failed: the nightly export still read the old column. Fixed in the same PR, verified against last night's file.

Next: nothing owed.`;
