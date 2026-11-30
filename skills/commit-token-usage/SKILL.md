---
name: commit-token-usage
description: Use before every git commit and every pull request in this repository, and when asked where agent tokens go. Adds a measured token-usage trailer to each commit, a task total to each pull request description, and names one change that reduces token use in the next step.
---

# Commit token usage

Each commit in this repository records the tokens that the agent work used since the previous commit. The numbers come from the local Claude Code transcripts. Do not estimate them.

## Procedure

1. Stage only the files for one atomic change. See `../atomic-commits/SKILL.md`.
2. Run this command from the repository root:

   ```sh
   node scripts/token-usage.mjs --since last-commit --trailer
   ```

3. Put the two output lines at the end of the commit message, before the `Co-Authored-By` line.
4. Run `node scripts/token-usage.mjs --since last-commit` to see the breakdown by session and subagent.
5. Find the largest cost. Write one sentence about it and one change for the next step. Put these in your message to the owner, not in the commit.

## Pull request procedure

One pull request is one task. The pull request description shows the total token usage of the task. Thus the data stays available after any merge method, including squash merge.

1. Before you open the pull request, run this command:

   ```sh
   node scripts/token-usage.mjs --since branch-start --markdown
   ```

2. Add a `## Token usage` section to the description. Put the table and the window line in it.
3. Write one sentence that names the largest cost and the fix for the next task.
4. Subagents of a different task can run in the same time window. Remove their rows with `--exclude '<regex>'`. Write the excluded rows in the description.
5. When you push more commits, run the command again and update the section.
6. For a merged pull request, use `--until <merge time>` to stop the window.

The time window is an approximation. Work for two tasks in one main session can overlap in time. Write this limit in the description when it applies.

## How to read the numbers

| Field | Meaning |
|---|---|
| `in` | Input tokens that the cache did not cover. |
| `cache-write` | Tokens written to the prompt cache. New context costs this. |
| `cache-read` | Tokens read from the prompt cache. Each request reads the full context again. |
| `out` | Output tokens, including thinking. |
| `req` | Number of API requests. |

A high `cache-read` value per request shows a large context. Large tool results usually cause it.

## Analysis rules

These rules come from `auditing-agent-token-usage` by bostonaholic (MIT, https://github.com/bostonaholic/skills, commit `f1077890e13801d68b6ab1ff6aac741b293716fc`). We changed them to use measured tokens.

1. Give at most three recommendations. Sort them by expected effect.
2. Each recommendation must cite the number that supports it.
3. If the script fails or a transcript is missing, report that. Do not guess the usage.

## Known causes and fixes

| Cause | Fix |
|---|---|
| A subagent reads full web pages or API responses. | Save the response to a file. Extract only the necessary fields with `jq`, `grep` or `head`. |
| A subagent uses a large model for lookup work. | Use a smaller model for search and lookup tasks. |
| The main session reads files that a subagent can summarize. | Delegate the read. Keep only the conclusion. |
| A long session repeats context on every request. | Start a new session for each new milestone. |
