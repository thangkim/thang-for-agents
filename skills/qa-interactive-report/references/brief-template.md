# QA brief: <feature> (app vs requirement docs and prototype)

Work folder: `<$QA path>` (call it `$QA`). Your group: `<G>` (<group name>). Your output folder: `$QA/out/<G>/`.

## Sources of truth
- Requirement docs (PRD, RFC or other): `$QA/requirements.md`. Read <sections and line ranges>.
- Prototype: <URL>. How to reach each state: <clicks, typed values>.
  Prototype source (read it to learn which inputs trigger which state): <paths>.
- Conflicts: the requirement docs win for behavior. The prototype wins for visuals and copy. Write the conflict in the finding.

## App under test (already running, already signed in)
- Browser: <browser the user chose, and its tools>. Use only this browser. Open your own tab.
  Never touch tabs that are not yours. Open at most 2 tabs. Close them when done.
- App: <URL>. Sign-in user: <user>. Do not print passwords.
- App code (read only, for context): <paths>.
- Test data for each state: <for example git branches, records, feature toggles>.
- Not safe: <for example "do not apply the change">. Do not change app code.
  If a recording must change data, put the data back after it and say so in your final message.

## States to check
<list of states for this group, with how to reach each in the app and in the prototype>

## What to check in each state
1. Behavior vs requirement docs: what happens, and what the user can do next.
2. Copy vs prototype: exact text.
3. Visuals vs prototype: paddings, gaps, margins, font size, weight, line-height, colors, borders, radius,
   icons, alignment, button states (hover, disabled, loading).
   Measure with `getComputedStyle` and `getBoundingClientRect` on both sides, at viewport 1440x900.
   Give numbers: "app 8 px, prototype 12 px".

## Evidence
- Screenshot each state in the app and the same state in the prototype: `<ID>-app.png`, `<ID>-proto.png`.
- For a visual mismatch, make `<ID>-desired.png` from the prototype. Mark the correct spacing with red #E5484D
  1 px lines and small red number labels. See `spacing-reference.png` in the skill references.
  Use `$SKILL/scripts/tools/compose.html` (served by `frame_sink.py`) to draw the marks on the screenshot.
- **Token names rule:** in box labels and notes on images, name colors, borders, spacing and radii with design-system token names
  (for example `background-danger-secondary-default`, `border-danger-default`), never raw hex or px values.
  If no token exists, write the value and add "(no token)".
- Do not write or edit report HTML, JS or CSS. Your output is the findings.json file and the media files.
- Video: only for timing, motion or a multi-step flow. Read `$SKILL/references/video.md`. A video must be a real
  recording, never a set of screenshots at 2 fps.

## Output (required)
Write `$QA/out/<G>/findings.json`. Follow the schema in the skill SKILL.md, section "findings.json".
Ids: `<G>` + 2 digits (`<G>01`). Keep an id stable once it exists.

## Rules
- Plain English, short sentences, exact numbers.
- Final message: one line for each id, with status and priority. Nothing else.
