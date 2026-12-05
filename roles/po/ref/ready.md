# Ready checklist

An issue gets the `ready` label only when every line holds. Otherwise leave `ready` off and post one comment naming the failed lines.

1. **Outcome.** One sentence says what is different for the user when this is done.
2. **Done when.** A `Done when:` line that a test or a command can prove. Words like "works" or "better" fail.
3. **Size.** Small enough for lane M or less: one fresh context window, one demo. Bigger means slice it (`slice.md`).
4. **Dependencies.** Every gate is a `Blocked by #n` line naming an existing issue. Hidden prerequisites fail.
5. **Labels.** One type (`story`, `bug`, `chore`), one `prio:<1-3>`, and for bugs one `sev:<1-3>`.
6. **No open questions.** Nothing in the body is still marked unknown or "TBD".

A BACKLOG.md item that is one vague line fails 2, so it is migrated without `ready`.
