---
name: capture-ui
description: Screenshot a UI component (a whole modal, or a small piece like one accordion card) from a running web page or local prototype as a 2x PNG with a transparent background. Use when a design handoff, spec, PR or bug report needs real visuals, or when asked to "take a screenshot of <component> at <url>".
---

# capture-ui

Zero-dependency script (Node 22+, installed Chrome) that drives headless Chrome over CDP, runs click/type steps to reach a state, then captures one element. Everything else on the page is hidden, and the element's own shadow is kept.

Script: `~/.claude/skills/capture-ui/capture-ui.mjs`. Run `node` on it; the header comment is the full reference.

## Run outside the sandbox

Headless Chrome cannot launch inside the Bash sandbox. Run with `dangerouslyDisableSandbox: true`. Check `ballast_status` first if memory is tight.

## Workflow

1. Confirm which dev server serves the page. Check the process's cwd with `lsof`; a port can belong to another checkout.
2. Probe to find the component's outline. Modals from design systems often have no `role=dialog`:
   ```sh
   node ~/.claude/skills/capture-ui/capture-ui.mjs <url> --click "text=Open modal" --probe "text=Modal title"
   ```
   The output lists the ancestor chain with size and a `surface` flag (shadow, border, fill). Pick the first ancestor with a surface, for example `text=Modal title >> up=2`.
3. Capture:
   ```sh
   node ~/.claude/skills/capture-ui/capture-ui.mjs <url> --click "text=Open modal" \
     --shot "text=Modal title >> up=2" --out modal.png
   ```
4. For several states, write a plan file and run `--plan plan.json` (see the header comment for the format). Keep the plan next to the images so they can be re-captured.
5. Read each PNG to verify it before using it.

## Options

- Steps: `--goto`, `--click`, `--hover`, `--type`, `--press`, `--wait <locator|ms>`, `--eval <js>`, `--shot`, `--probe`.
- Locators chain with ` >> `: `css=`, `text=`, `role=`, `closest=`, `up=N`, `nth=N`.
- Shot options: `--padding auto|px`, `--background transparent|white|page`. Use `page` to keep the surrounding UI in the crop.
- Global: `--scale` (default 2), `--viewport` (default 1440x900), `--cdp <url>` to attach to a running browser, `--timeout`.

## Getting the page into the right state

- Seed app state through localStorage with an `--eval` step, then a `--goto` step to reload.
- A flow that opens a popup (OAuth, install windows) stalls in headless: run `--eval "window.open = () => null"` first, then check whether the app has an in-page fallback.
- First-visit onboarding popovers need a click to dismiss before the shot.
- Animations settle automatically; a long simulated request needs a `--wait` of a few seconds.
- Hover states: a shot parks the mouse in a corner unless the step before it was `--hover`.
