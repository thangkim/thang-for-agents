---
name: qa-interactive-report
description: Run a QA pass that compares a feature in the running app with its requirement docs (PRD, RFC or other) and prototype, then build an interactive QA report (Desired checkboxes, cancel and restore, P1-P4 priority, editable highlights, real videos) that the team reviews in proto and sends to an engineer. Use when the design or product team asks to "QA this feature against the prototype", "make a QA report", "run a new QA round", or "send QA findings to an engineer".
---

# QA interactive report

Compare a feature in the running app with its requirement docs and prototype. The requirement docs can be a PRD, an RFC or any other document that states the requirements. Collect findings with evidence. Build an interactive web report. The team reviews it in proto, then sends a copy to an engineer.

`$SKILL` below means the folder of this SKILL.md. `$QA` means the work folder of one QA run.

Skill files:
- `scripts/`: `build.py`, `server.py`, `inline.py`, `bake.py`, `rounds.py`, `report-template.html`, `site-assets/`, `tools/frame_sink.py`, `tools/compose.html`.
- `references/brief-template.md`: the brief for each QA subagent.
- `references/video.md`: how to record a real video.
- `references/spec.md`: the contract for ids, markup, `report.json` and state. Only for a person who changes the skill.
- `references/spacing-reference.png`: the look of a "desired" image.

## Rules

- **Fixed report:** the report design belongs to the skill. Do not write, copy or edit report HTML, JS, CSS or the scripts. Run the scripts from `$SKILL/scripts/`. Your output is only `report.config.json`, `findings.json`, `links.json` (optional) and the media files. If the report needs a change, tell the user. The user changes the skill.
- **Browser:** the user chooses the browser in step 0. Use only that browser for all QA work, in all subagents. Open your own tabs, at most 2 at a time. Close them at the end. Never touch the user's tabs or other agents' tabs.
- **App data:** do not change app code. Do not do unsafe actions (the brief names them). If a recording must change data, put the data back and tell the user.
- **Truth:** the requirement docs win for behavior. The prototype wins for visuals and copy. Write each conflict in the finding.
- **Deploy:** only after the user confirms.
- **Ports:** do not touch port 4321 (the reference report). The report server uses 4322 by default.
- **Python:** run all scripts with `python3 -I "$SKILL/scripts/<script>.py"`, from `$QA`. Put scratch files in `$TMPDIR`.
- **Sandbox:** the sandbox hides other processes. `ps`, `lsof` and `kill` need the sandbox off. `npx` needs `npm_config_cache=$TMPDIR/npmcache`.

## 0. Setup check (always first)

1. Run `command -v proto`.
   - If it prints a path, run `proto version`. If proto is old, run `proto upgrade`.
   - If it prints nothing, stop. Tell the user to install proto from https://docs.pages.holistics.dev. Then they run `proto login` one time (GitHub sign-in in a browser). Optional for agents: `claude mcp add proto -- proto mcp`.
2. Run `command -v python3 ffmpeg`. Each must print a path.
3. Ask the user which browser the agents must use for testing (for example BrowserOS neo, Claude in Chrome, Chrome DevTools or Playwright). Make sure its tools are connected. If not, tell the user. Do not switch to another browser yourself.
   - Videos need fast screenshots from the browser (CDP `Page.captureScreenshot` or the same). If the chosen browser cannot do this, tell the user before the QA run.
4. Run `ballast_status` before you start browsers or servers.

## 1. Brief

1. Make a work folder: `QA=$TMPDIR/qa-<feature>`. Do not copy the skill scripts into it.
2. Get these from the user:
   - The requirement docs: PRD, RFC or other documents with the requirements (Notion link or file). Save them as `$QA/requirements.md`.
   - The prototype URL and its source path.
   - The app URL, the sign-in user, and the test data for each state (for example git branches).
   - The areas to check. Each area is a group (A, B, C, ...) with its states.
   - The unsafe actions (for example "do not apply the change").
3. Write `$QA/report.config.json`:
   ```json
   {"report": "<feature>-r1", "title": "<Feature>: QA report",
    "subtitle": "<app> compared with the {requirements} and the {prototype}.",
    "sources": {"requirements": {"label": "RFC 2885", "url": "<link>"}, "prototype": {"label": "prototype", "url": "<link>"}},
    "port": 4322, "groups": {"A": "Settings card and dialog", "B": "Input and picker"}}
   ```
   Each `{key}` in `subtitle` becomes a link to that entry in `sources`.
   `report` is lowercase a-z, 0-9 and "-". Keep it stable: saved state uses it.
4. Fill `$SKILL/references/brief-template.md` once for each group. Save as `$QA/BRIEF-<G>.md`.

## 2. QA run (one subagent for each group)

Start one subagent for each group, in parallel, with `model: "sonnet"`. Give each one its `BRIEF-<G>.md`. Each subagent:
1. Visits each state in the app and in the prototype, at 1440x900.
2. Checks behavior vs the requirement docs, copy vs prototype, and visuals vs prototype. It gives numbers from `getComputedStyle` and `getBoundingClientRect` ("app 8 px, prototype 12 px").
3. Saves `<ID>-app.png` and `<ID>-proto.png` in `$QA/out/<G>/`. For a visual mismatch, it also saves `<ID>-desired.png`: the prototype with the correct spacing marked (red #E5484D 1 px lines, small red number labels).
4. Records a video only for timing, motion or multi-step flows (see `references/video.md`).
5. Writes `$QA/out/<G>/findings.json`.

### findings.json

One array for each group. One object for each finding:

```json
{ "id": "B03", "group": "B", "title": "The name HEAD is refused",
  "status": "fail", "kind": "behavior", "priority": "P2",
  "why": "One sentence: why it matters.",
  "steps": ["Open project settings", "Click Change", "Type HEAD"],
  "current": ["The app accepts HEAD.", "The error text is missing."],
  "desired": ["Refuse HEAD, as the requirement docs say.", "Show the prototype error text: \"...\"."],
  "app_img": "B03-app.png", "proto_img": "B03-proto.png", "desired_img": "B03-desired.png", "video": "B03.mp4",
  "boxes": [{"img": "app", "x": 6.0, "y": 33.3, "w": 87.0, "h": 5.8, "kind": "bad", "label": "1 HEAD accepted"}] }
```

- `id`: group letter + 2 digits. Never renumber. Proto comment anchors use the ids.
- `status`: `fail`, `partial`, `pass` or `blocked` (could not test, say why in `current`).
- `kind`: `behavior`, `visual` or `copy`.
- `priority`: P1 blocks the user or loses data. P2 is wrong behavior or a large visual gap. P3 is a small visual or copy gap. P4 is polish or a pass.
- `current`: one statement for each `desired` item, in the same order. The counts must match.
- `desired`: each item is a string, or `{"text": "...", "spec": "..."}` for a visual item. `spec` is one value on each line, for example `"element: branch field\nwidth: 183px"`. The report shows the spec in place of the text.
- Text in `desired`, `current` and `steps` can use `**bold**`.
- `boxes`: highlights in percent of the image size. `img` is `app` or `desired`. `kind` is `bad`, `good` or `fix`. Optional `links`: item ids such as `["B03-d1"]`. Without `links`, an app box links to the Current items, and a desired box links to all Desired items.
- A pass finding has no `desired` and no `desired_img`.

## 3. Build the report

1. From `$QA`, run `python3 -I "$SKILL/scripts/build.py"`. It writes `site/` from the skill template and your data. It replaces the report files in `site/` on each build, so the report always matches the skill.
2. Start the server from `$QA`: `python3 -I "$SKILL/scripts/server.py" --port 4322 --site site --data state-data`. Run it in the background.
3. Open http://127.0.0.1:4322/ in the chosen browser. Check these features:
   - **Desired:** Holistics-style checkboxes in a light-blue box. No alert banner, no bullets.
   - **Current:** a red box with one bullet for each Desired item, `padding-left: 1rem`.
   - **Cancel:** hover an item to show an X. A click hides the item and its linked highlights in both images.
   - **Restore:** a "Restore cancelled (N)" button in each box, shown only when N > 0. It opens a menu with Restore for each item and Restore all.
   - **Priority:** a chip at the top right of each card ("A07 P1 Fail"). A click changes it. The filter bar has priority filters, kept in the URL hash (`#priority=P1`).
   - **Highlights:** editable layers (shapes and text) that scale with zoom.
   - **Status:** a click on the status badge changes it. "Cancelled" is also a status. The filter bar shows a "Cancelled N" filter when N > 0.
   - **Sources:** the subtitle links to the requirement docs and the prototype.
   - **Sticky header:** while you scroll a card, its header (title, id, priority, status) stays below the filter bar.
   - **Top bar:** Export state and Import state buttons next to the title. A "Back to top" button.
   - **Layer toolbar:** icon buttons with shortcuts: R adds a rectangle, T adds text, D or Delete removes, Enter is Done.
   - **Pass:** no Desired box. Collapsible Why it matters, Steps and Current, in this order.
   - **Video:** plays, and shows the highlight and the "Expected / Actual" caption.

## 4. Review in proto

1. Run `python3 -I "$SKILL/scripts/inline.py"`. It writes `review/index.html` with CSS, JS and media inside (about 15 MB). The proto review frame blocks localhost files, so always review `review/`, never `site/`. A review of `site/` shows no CSS and gray images.
2. Run `proto review --local review --no-open --port 4334 -m "<title>" --timeout 720h`. Give the user the review URL.
3. Comments go to `review/.proto/local-review.json`. Exit code 3 means changes requested. Exit code 4 means the user closed the review page. That is not an approval.
4. Fix each comment in your data (not in the report files), rebuild, run `inline.py` again, and reply: `proto comment reply --local ./review <n> "<text>" --agent claude`.
5. The user checks and cancels items at http://127.0.0.1:4322/. The proto view is read-only and shows the last saved state.

## 5. Send to an engineer (only after the user confirms)

1. Ask the user for the engineer copy name and the access list.
2. Run `python3 -I "$SKILL/scripts/bake.py" --from owner --to <engineer copy>`. It puts the user's checks, cancels, priorities and layer edits into `site/state/<engineer copy>.json`.
3. Deploy with proto. Give access by role: viewer, commenter or editor, by Holistics email or org access.
4. Give the engineer the link with `?copy=<engineer copy>`. Their marks change only their copy.

The deploy step and the engineer copy were not run end to end yet. Check each step and tell the user what works.

## 6. New QA round

1. Run `python3 -I "$SKILL/scripts/rounds.py" --copy <copy>`. It lists the findings that still need a retest, sorted by priority, with their open and cancelled items. It skips findings with the status Pass or Cancelled, also when a user changed the status in the report.
2. Retest only those findings. Skip items that are done or cancelled. This saves tokens.
3. Update the same ids in `findings.json`. Do not change the `report` id, so the saved state stays linked.
4. Build, review and send again (steps 3 to 5).
