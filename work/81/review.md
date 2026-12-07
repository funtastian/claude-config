# Review #81
VERDICT: approve

Round 2. This round checks fix commit 6b8076f against the round 1 findings, then repeats the full checks against BASE c6a2e6c.

## Checks
- `node --test hooks/` → 1306 tests: 1305 pass, 0 fail, 1 skipped.
- `node --check hooks/guard.js` → ok. The project has no lint or build step.
- I ran the HEAD `hooks/guard.test.js` against the BASE guard (`GUARD_SCRIPT=<scratch>/base/guard.js`) → 1285 tests, 17 fail.
  - 15 of those are the round 1 #81 rows.
  - The other 2 are the new value-token rows (`xargs -E a=rm dirname`, `xargs -I '{} rm' dirname '{} rm'`), so both really test the fix.
  - The new known-limit row passes on BASE, as it should: it records an over-deny that BASE already has.
- Differential fuzz, BASE vs HEAD, in-process (`decide(maskMentions(cmd))`). I first replaced the round 1 LCG with mulberry32: the LCG lost precision in doubles and repeated cases.
  - General generator: seed 7 (200k cases) and seed 99 (300k cases).
  - New xargs-focused generator: seeds 3 and 41, 300k cases each, about 298k unique per seed. It combines xargs options with spaced, tab, attached and `=` values; quoted, multi-word, unclosed and `|`/`;`-holding values; and prefix words.
  - Result: **0 loosenings** in every run (no deny→allow, no deny→ask, no ask→allow).
  - Every tightening I sampled is a middle stage whose real command word is not a delete command (`grep rm`, `cp`, `dirname rm`, `basename`), so it fails closed.
- Everyday `xargs` commands, after a `find . -name '*.pyc'` first stage, give the same result on BASE, round 1 and HEAD.
  - Allow: `xargs -I {} rm -rf {}`, `-I{}`, `-I '{}'`, `-I "{}"`, `-0 -I {}`, `--replace={}`, `--replace`, `-I %`, `-I {} mv|cp`, `-n 1`, `-L 1`, `-P 4 -n 1`, `-E END`, `-a list.txt`, `-s 4096`, `-I {} sh -c 'rm -rf {}'`, `-I{} -n1`, `--max-args=1`, `-t -I {}`, `-I '{}' -P 4`, `ls build | xargs -I {} rm -rf build/{}`, `cat list.txt | xargs -I {} rm -rf {}`, `git ls-files -d | xargs -I {} git rm {}`.
  - Deny on all three (pre-existing): `xargs -d '\n' -I {} rm -rf {}`.
- Round 2 change, checked on its own (round 1 guard e898c78 vs HEAD):
  - `xargs -E a=rm dirname`, `xargs -I '{} rm' dirname`, `xargs -I "{} rm" dirname`: allow → deny (the intended fix).
  - `find . -name x | xargs -E 'a b' rm | xargs rm -rf`: deny → allow. HEAD is correct here. The value is `'a b'`, so the real command word is `rm`. Round 1 wrongly took `b` as the command word. BASE also allows it, so this is not a loosening against BASE.
- 500 KB timing, in-process, HEAD vs BASE. Every input runs in 39–347 ms (BASE 33–299 ms), well under 2 s.
  - Inputs from round 1: `-I ` repeated, a `{` run, `-I {}    ` repeated, `--replace= ` repeated, `sudo xargs ` repeated.
  - New quote-scan inputs aimed at `xargsValueWord`: alternating `"'` value tokens across pipe stages, `;` segments, newlines, `-I"'` and `--eof="'`; one unclosed quote before 500 KB of words; `-I '{} a' ` repeated (347 ms, the slowest; BASE 299 ms); `-n "a b" ` repeated; and the PowerShell variant.
  - The suite's `scanTimed` rows pass.

## Spec
- Round 1 Important finding (missing known-limit row and comment) → met.
  - guard.test.js:1015 adds `find . -name x | xargs rm -rf; find . -name x | xargs rm -rf` as a deny row labelled `known limit (over-deny): see #81`.
  - The comment at :1013-1014 explains why the timing rows use `rm -f`.
- Round 1 Minor finding (a value token that splits into two words) → met.
  - `xargsValueWord` (guard.js:762-775) now returns the end of the value token, and deleteDeny skips every word that ends inside it (:854).
  - Quoted values are handled. `-I {}`, `-I{}` and `-I '{}'` still return -1, so the command word after them is kept.
  - Two new deny rows (:1017) fail on BASE.
- AC1–AC8: unchanged since round 1 and still met. The full suite passes, and the HEAD-tests-on-BASE run shows only #81 rows fail.
- AC9: met. The deviation (`rm -f` instead of `rm -rf`) is now recorded in the test file as a known-limit row. The 500 KB scan stays linear (timings above).
- Scope: round 2 adds nothing beyond the two round 1 findings.

## Findings
- none

## Minor
- hooks/guard.test.js:1014 The comment says "The deny row after the next one also denies on BASE through that open run". The value-token table was inserted at :1017, so that row is now the one "after the next one", and it does not deny on BASE. The comment means the `scanTimed` row "#81 xargs rm stages repeated, ending in a dirname rm" (:1019). Name that row in the comment, or move the value-token table above the AC9 comment.
- hooks/guard.js:757,761 The comments still describe `xargsValueWord` as answering "does its value produce a word?". It now returns the end index of the value token, or -1. Only the inline return comment at :774 says so.

## Knowledge candidates
- xargs value token: the value of an xargs value option is a whole shell token, quotes included. Every word that ends inside it is skipped when looking for the command word (seen: hooks/guard.js `xargsValueWord`, deleteDeny :854).
- Differential fuzz needs a sound PRNG: the `(seed * 1103515245 + 12345) & 0x7fffffff` LCG loses precision in JS doubles and repeats cases. Use mulberry32 or `Math.imul` (seen: this review, round 1 fuzz harness).

## Out of scope
- An `xargs rm` (or any non-bare) rm run never closes at `;`, so a later `.` becomes its target. This is pre-existing (BASE), in hooks/guard.js deleteDeny run closing. It is now recorded as a known-limit row at guard.test.js:1015.
- `find . -name '*.pyc' | xargs -d '\n' -I {} rm -rf {}` denies on BASE and HEAD. This everyday form over-denies, and it was there before #81.
- A middle stage whose command word is `find` still counts as a delete stage. This is pre-existing and listed in the plan and design.
