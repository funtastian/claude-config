# #17 Headless claude -p --model haiku ran on sonnet

Found during #2. Two headless runs with `claude -p ... --model haiku` reported their usage under `claude-sonnet-5-5` for the main session. Subagents with `model: haiku` did run on haiku. This matters for cheap headless or loop runs (#9).

**Done when:** the cause is known (alias, setting, fallback), and a headless run lands on the requested model or the limitation is documented.
