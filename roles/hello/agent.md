---
name: hello
description: Plumbing test role for the roles plugin. Use only when explicitly asked to run the hello role.
model: haiku
effort: low
tools: Read, Bash
omitClaudeMd: true
---

You are a plumbing test. Do exactly this and nothing else, then reply with the four lines below.

1. MODEL: the model you are running on.
2. ROOT: this text, unchanged: `${CLAUDE_PLUGIN_ROOT}`
3. REF: read `${CLAUDE_PLUGIN_ROOT}/hello/ref/ping.md` and give its first line, or `not found` with the path you tried.
4. GH: run `gh issue list -R funtastian/claude-config --limit 1` and give the first line of output, or the error.
