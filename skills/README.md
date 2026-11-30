# Agent skills

This folder contains the agent skills for work on TerraPulse. Claude Code loads them through the `.claude/skills` link.

| Skill | Purpose | Origin |
|---|---|---|
| `asd-ste100` | Write documents in ASD-STE100 Simplified Technical English. | Copied from `danyuchn/asd-ste100-skill`. See `asd-ste100/SOURCE.md`. |
| `atomic-commits` | Make small commits that each do one thing. | Copied from `thoughtbot/atomic-commits-plugin`. See `atomic-commits/SOURCE.md`. |
| `commit-token-usage` | Add measured token usage to each commit. Find the largest cost. | Written for TerraPulse. It uses rules from `bostonaholic/skills`. |

## Rules for this folder

1. Read all of a skill before you add it.
2. Record the upstream URL, the commit and the licence in `SOURCE.md`.
3. Do not add scripts from other sources if nobody reviewed them.
