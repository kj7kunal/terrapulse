# Source

- Upstream: https://github.com/danyuchn/asd-ste100-skill
- Commit: `d714e5364e16825dbb6fe7194671d6a435e9fb3f` (copied on 2026-11-30)
- Licence: MIT. See `LICENSE`.
- Files copied without change: `SKILL.md`, `references/writing-rules.md`, `LICENSE`.

## Files not copied

- `scripts/ste-lint.py` (192 KB). We did not review this file line by line. Thus we do not keep it in this repository and we do not run it.
- `examples/` and the plugin manifests. The skill works without them.

`SKILL.md` refers to these files. Ignore those references in this repository.

## How TerraPulse uses this skill

Use **Strict** mode for status text, error messages and agent instructions. Use **STE-flavored** mode for documents that the owner reads, for example `docs/*.md`, `README.md` and pull request descriptions.
