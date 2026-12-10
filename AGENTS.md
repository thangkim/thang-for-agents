# Home

Start cross-repo agent sessions here. This repo holds shared skills and the map of all other repos. Each repo below has its own AGENTS.md or CLAUDE.md. Read it before you change that repo. Clone a missing repo from its remote into the path shown.

## Skills

- Personal skills live in `./skills`. `~/.claude/skills/<name>` symlinks to them, so Claude Code loads them in every repo.
- Edit skills here, not through the symlink path, and commit the change in this repo.
- Skills installed by tools stay where the tool put them: `npx skills` (`~/.agents/.skill-lock.json`), plannotator, and Claude Code plugin marketplaces (`~/.claude/plugins/marketplaces`).
- Team skills: `~/code/internal-skills` (github.com/thangkimle/internal-skills).

## Notes

- Holistics work notes (Obsidian vault, iCloud): `~/Library/Mobile Documents/iCloud~md~obsidian/Documents/Thang Holistics`. Write meeting notes, research and plans there. Never put git repos inside it.

## Secrets

- The OmniRoute API key is in `~/.omniroute-key`. Never commit, print or paste it. Read it only inside a command, for example `$(cat ~/.omniroute-key)`. Provider keys stay in the OmniRoute dashboard.

## Other Repos

### Anfra

- anfra: `~/anfra` (github.com/holistics/anfra)
- anfra-os: `~/anfra-os` (github.com/holistics/anfra-os)
- anfra-cloud: `~/anfra-cloud` (github.com/holistics/anfra-cloud)
- anfra-research: `~/anfra-research` (github.com/holistics/anfra-research)
- anfra-interaction-patterns: `~/anfra-interaction-patterns` (github.com/holistics/anfra-interaction-patterns)
- anfra-demo-data: `~/anfra-demo-data` (github.com/holistics/anfra-demo-data)
- anfra-landing: `~/anfra-landing` (github.com/holistics/anfra-landing)
- anfra-host-example: `~/anfra-host-example` (github.com/holistics/anfra-host-example)
- anfra-competition: `~/anfra-competition` (local only, no remote)

### Holistics

- holistics (main app): `~/holistics` (github.com/holistics/holistics)
- docs: `~/docs` (github.com/holistics/docs)
- product-team: `~/product-team` (github.com/holistics/product-team)
- data-internal: `~/data-internal` (github.com/holistics/data-internal)
- holistics-remotion (videos): `~/holistics-remotion` (github.com/holistics/holistics-remotion)
- prototypes: `~/thang-ultra-pro-max` (github.com/holistics/prototypes)
- prototypes, old copy: `~/thang-pro-max` (github.com/holistics/prototypes, last commit 2025-10-13)

### Tools

- bb: `~/bb` (fork of github.com/get-bb/bb, branch `fork/plugins`). Change bb only through plugins, never core.
- agentation: `~/agentation-repo` (github.com/thangkimle/agentation)
- animation-video: `~/animation-video` (local only, no remote)
