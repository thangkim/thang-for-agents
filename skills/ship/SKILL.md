---
name: ship
description: Commit the current changes with a concise descriptive message and push the current branch. Use when the user types /ship, or says "commit with a concise descriptive message and push". Optional argument names the files or topic to include, e.g. "/ship branch-selector and new-branch-modal".
disable-model-invocation: true
---

# Ship

Commit and push in one step. Keep it quiet: no plan, no recap beyond the final report.

## Steps

1. Run `git branch --show-current` and `git status --short` together.
   - If a detached HEAD, stop and say so.
   - If on `main` or `master`, stop and ask before committing.
   - If the user named a target branch and it differs from the current one, stop and ask. Wrong-branch pushes have happened before.
2. Pick what to stage.
   - With an argument, stage only the files that match that topic. Say which files were left out.
   - Without one, stage the files you changed in this session. If other modified or untracked files exist that you did not touch, leave them out and list them.
   - Never stage secrets (`.env`, keys), build output, or stray files (screenshots, `-w`, scratch folders).
3. Write the message from `git diff --cached --stat` and the diff.
   - Match the style of `git log --oneline -5` (this user's repos use conventional prefixes such as `feat(scope):`, `fix:`, `chore:`, `docs:`).
   - One subject line, imperative, under about 70 characters, saying what changed and why it matters. Add a body only when the reason is not obvious from the subject.
   - Follow the session's commit-attribution instructions if there are any.
4. `git commit`, then `git push`. Use `git push -u origin HEAD` only when the branch has no upstream.
   - Never `--force`, never `--no-verify`. If a hook fails, fix the cause and make a new commit.
   - If the push is rejected as non-fast-forward, stop and report. Do not pull, rebase or force without asking.

## Report

Two lines at most: `<branch> <short-hash> <subject>`, then `pushed to origin` or the reason it was not pushed. Mention any files you deliberately left unstaged.
