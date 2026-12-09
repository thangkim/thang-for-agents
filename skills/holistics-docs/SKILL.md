---
name: holistics-docs
description: Answer questions about how Holistics actually works — modeling, datasets, AML/AQL, reporting, dashboards, git version control, permissions, embedded, API — strictly from the local Holistics documentation repo at ~/docs, citing files and never inventing behavior. Use when the request names the docs explicitly: "check docs", "check the docs", "check docs repo", "check the Holistics docs", "verify using docs repo", "verify against the docs", "what do the docs say", "is this in the docs", "look it up in the docs", or any equivalent pointing at the Holistics documentation. Works from any repository.
---

# Holistics docs lookup

Answers about Holistics product behavior come from the local docs repo, not from
model memory. Holistics is a niche product; recalled details are unreliable, and
a wrong detail produces a prototype that designs the wrong flow.

## Source of truth

- Repo: `~/docs` (github.com/holistics/docs)
- Content: `~/docs/docusaurus/docs/**/*.md(x)` — ~730 files
- Archived/outdated: `~/docs/docusaurus/archive/**` — read only to explain
  history, never as current behavior
- Release notes: `~/docs/docusaurus/release-notes/**`
- Public URL for a file: the `slug:` in frontmatter appended to
  `https://docs.holistics.io` (routeBasePath is `/`). No slug → the path under
  `docusaurus/docs/` minus the extension.

Do not fetch docs.holistics.io over the network. The local clone is the source.

## Sync first, every session

Run this before the first search of a session. It updates the clone whenever it
is even one commit behind, without asking:

```bash
cd ~/docs && git fetch --quiet origin master \
  && BEHIND=$(git rev-list --count HEAD..origin/master) \
  && if [ "$BEHIND" -gt 0 ]; then git pull --ff-only origin master; fi \
  && git log -1 --format='%h %ad %s' --date=short
```

- Pulled: mention it in one short line ("pulled 211 commits; docs current as of
  <date>") and continue.
- `--ff-only` refused, or the fetch failed: do not force, rebase, stash, or
  reset — the clone may hold the user's own work. Answer from the clone as it
  stands and say the sync failed and how far behind it is, so the answer is read
  with that caveat.

## Search protocol

Ripgrep, from `~/docs/docusaurus`, widest useful net first:

1. Term sweep: `rg -il "<term>" docs/` to find candidate files.
2. Vocabulary check: Holistics names things differently from the words in the
   question — dataset, data model, AML, AQL, AMQL, explore, canvas dashboard,
   aggregate awareness, relationship / join path, dbt integration, as-code,
   development mode, branch. When the literal term returns nothing, retry with
   the product term before concluding "not documented".
3. Read the whole candidate file, not the grep line. Adjacent sections and
   `:::info` / `:::warning` asides carry the plan gating and the caveats.
4. Sibling scan: read the folder's other files when the behavior is split across
   pages (e.g. `docs/docs/datasets/` plus `docs/docs/modeling/`).

Directory map, for jumping straight in:
`docs/docs/` product behavior · `docs/as-code/` AML, AQL, AMQL language ·
`docs/reference/` AML and AQL reference · `docs/api/` v1 and v2 REST ·
`docs/embedded/` embedding · `docs/best-practices/` · `docs/guides/`,
`docs/tutorials/` · `docs/faqs/`

## Answer format

1. The answer, in plain terms.
2. Citations — every factual claim traces to a file. Cite as
   `docusaurus/docs/docs/datasets/custom-views.md`, plus the public URL when the
   file has a slug. Multiple claims, multiple citations.
3. Gaps, when any.

Report plan gating and version conditions whenever the docs state them
("Standard plan and above", v3 vs v4). Those are the details that break a
prototype.

## The grounding rule

Three labels, never blurred:

- **Documented** — the docs state it. Cite the file. State it plainly.
- **Not documented** — the search found nothing. Say exactly that, and name the
  terms and directories searched so the gap is verifiable.
- **Inference** — a guess from adjacent documented behavior. Allowed, but only
  under an explicit marker, only after the "not documented" statement, and never
  phrased as product behavior:

  > Not documented. Searched `docs/docs/git-version-control/` and
  > `docs/docs/development/` for "branch protection", "merge conflict" — nothing
  > on conflict resolution UI.
  > **Inference, unverified:** it likely follows the git-native model described
  > in <file>, which would mean … Worth confirming with the team before
  > designing around it.

Forbidden:

- Stating undocumented behavior as fact, however plausible it sounds.
- Filling a gap with how other BI tools work (Looker, Tableau, Metabase, dbt)
  unless a Holistics doc draws that comparison itself.
- Paraphrasing so loosely that the cited page no longer supports the claim.
- Presenting archived pages or old release notes as current behavior.
- Answering from a single grep hit without reading the surrounding page.

Partial coverage is the common case. Split the answer: what is documented, with
citations; what is not, flagged. Never round a partial answer up to a complete
one.

## When the docs conflict with the prototype

Prototype code in the working repo is a proposed design, not shipped product
behavior. When the two disagree, say so — that divergence is usually the real
design question.
