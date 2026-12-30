---
name: correct
description: Make a mistake that agents repeat in this repo impossible, with structure, types, a lint or a test, and written rules only as the last resort. Use for /roles:correct or an issue titled "Make ... impossible".
disable-model-invocation: true
---
<!-- Adapted from cursor/plugins (pstack, correct), MIT, (c) 2026 Lauren Tan. See roles/THIRD_PARTY.md. -->

# Correct

A written rule fails silently when an agent skips it; a failing check does not. Change the repo so that the next agent, who sees only the files it opened and copies the nearest example, cannot make the mistake again.

## 1. Find the classes
Read the logs in `.kitchen/log/`, `Seen again` comments, reverts and the user's corrections. Group them by cause. A class counts once it has happened **twice**; a single case stays a normal bug. Started for one class (an issue from `/roles:tasting`): do only that one.

## 2. Pick the highest level that works
1. **Structure:** one owner per piece of state, one way to do each task, one source instead of copies kept in step by hand. Delete the old way, or agents will copy it.
2. **Types:** the wrong state cannot be written.
3. **Lint or CI check:** its error names the file or function to use instead. If the pattern is already common, fail only on new uses.
4. **Test:** of behavior. Fix a test that still passes when the behavior breaks.
5. **Written rule:** only for judgment calls nothing above can check. One line in the repo's CLAUDE.md, and say why no check was possible.

## 3. Prove it
Run each new check against the real past mistake (from git history, in a scratch copy) and show that it **fails** there and passes on the fixed code. The same command must run locally and in CI. An exception sits on the line it excuses, with a reason.

## 4. Deliver
One item and one PR per class through `/roles:sm`. New dependencies for a check need the user, as always. In implement.md: the class, both cases, the level chosen and why no higher one worked.
