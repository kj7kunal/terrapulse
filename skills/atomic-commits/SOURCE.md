# Source

- Upstream: https://github.com/thoughtbot/atomic-commits-plugin
- Commit: `06c9b8ed9979c452a51da466b1d3a0da50be91f2` (copied on 2026-11-30)
- Licence: MIT. See `LICENSE`.
- Files copied without change: `skills/atomic-commits/SKILL.md` (as `SKILL.md`), `LICENSE`.

## Files not copied

- `hooks/check-diff-size.sh`. `SKILL.md` refers to this hook. TerraPulse does not install the hook.

## TerraPulse additions

1. Each commit message has a token-usage trailer. See `../commit-token-usage/SKILL.md`.
2. Before CI exists, "Pass CI" means: the tests and scripts that exist at that commit run without error.
