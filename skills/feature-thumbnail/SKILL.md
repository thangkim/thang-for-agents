---
name: feature-thumbnail
description: Turn a staging screenshot of a new Holistics feature into a polished "release thumbnail" (cropped UI card on a soft blue-to-mint gradient, purple cursor, optional hover tooltip/label), matching the reference set in references/. Use when the user gives a feature description plus a staging screenshot and asks for a thumbnail, hero image, changelog/monthly-roundup screenshot, "UX wrap up" image, or "make it beautiful like the references".
---

# Feature thumbnail

Input from the user: (1) what the feature is about, (2) one or more raw staging screenshots.
Output: a PNG (~2000px wide) in the same visual style as `references/`.

## 1. Look at the references first

Read 2-3 of the files in `references/` before composing anything. They are the source of truth for the style.

| File | Shows |
|---|---|
| `01-modal-with-hover-tooltip.png` | Full modal + hover tooltip + purple cursor + "Hover" pill |
| `02-popover-with-search-and-tooltip.png` | Small popover, search typed in, dark tooltip |
| `03-settings-form-card.png` | Whole settings card, one focused input |
| `04-multi-card-picker-and-empty-states.png` | Several cards side by side, cursor on hovered item |
| `05-cropped-modal-skeleton-nav-two-cursors.png` | Tight crop cut off at the right, unrelated nav replaced by grey skeleton bars, two cursors (purple + green) |
| `06-data-sources-search-example-output.png` | Output of `scripts/render.py` (page table + search + CTA) |

## 2. Style rules (what makes it look like the references)

- **Canvas**: ~2000px wide, height follows the card (roughly 16:9 to 4:3). Generous margin around the card (~10-18%).
- **Background**: soft diagonal gradient, light blue top-left (`#e6f1fe`), pale blue centre (`#d9eafb`), mint top-right (`#c9ecdc`), fading to near-white mint bottom-right. Never saturated, never dark.
- **Card**: white, ~26px radius, soft layered shadow, no border.
- **Crop to the feature**, not the page. Drop the sidebar, empty space below content, unrelated columns. Cutting off the right/bottom edge is fine and looks intentional. Keep the page title and the primary CTA when they give context.
- **Text must stay readable** at thumbnail size: after scaling, body text should be about 20px or larger. If not, crop tighter.
- **Show the feature in its active state**: search with a query typed, tooltip open, item hovered, input focused. A static idle screen is a weak thumbnail.
- **One focal point**: a purple cursor (`#9250E5`, white outline, soft shadow) on or next to the thing the feature is about. Use a second green cursor (`#2CB67F`) only when two users or actors matter. Add a purple "Hover" / "Click" pill only when the interaction itself is the point.
- **Replace noise with skeletons**: nav items or rows that are not the subject become flat `#eef0f4` rounded bars (see reference 05). Also use this to hide real customer names or emails; prefer staging data that is already safe.
- **Several states** (before/after, picker + result): separate cards on the same gradient, equal visual weight, aligned tops or centres, ~40px gap. Do this by hand-editing the generated HTML (see Advanced).
- No extra text, arrows, or emoji unless the user asks. Keep the product UI as the hero.

## 2b. Edge hygiene and padding (the mistakes that keep recurring)

Raw screenshots usually carry window/app-frame pixels at their edges: a 1-12px dark or grey line at the very top, a thin border or scrollbar strip on the right, rounded-corner remnants. They look like "unnecessary background" once the crop sits on the card.

- **Never let the crop touch the screenshot edge or the app frame.** Start the crop at least ~10 source px inside every frame edge, and end it before any border strip. Expect the top and right edges to need this most.
- **Never fake padding by cropping into the frame.** Crop strictly inside the UI, then add breathing room explicitly with `--pad` (white, source px, CSS order `t,r,b,l`). `--pad` is always clean white; a loose crop is not.
- **Match the padding to the UI's own rhythm, not a guess.** When the crop cuts through the top (or any edge) of a component, the distance from the card edge to the nearest content should equal an existing spacing in the screenshot: e.g. the gap between a button and the divider below it, or the row padding of the table. Measure that gap in source px and use it for `--pad`. Too little looks cramped, too much looks detached. Do not eyeball from the downscaled preview.
- **Do not count on eyeballing the whole image.** Coordinates read off the downscaled Read preview are off by several px; multiply by the stated factor and verify in step 4.
- Stray fragments cut mid-element (half a card, clipped label, a lone icon) at the card edge: either crop them out, or cover them with `--cover ...,#fff`.

## 3. Workflow

1. Read the feature context and view the screenshot(s) with the Read tool. Note the screenshot's real pixel size (the Read output says "original WxH"; displayed coordinates must be multiplied by the stated factor to get source pixels).
2. Decide the crop (source pixels `x,y,w,h`): include title/CTA and the area that proves the feature. Aim for an aspect ratio between 16:9 and 3:2.
3. Decide the cursor tip position (source pixels) and any `--patch` (a CTA that sits outside the crop) or `--cover` (skeleton/hide regions).
4. Render, then **QA the result before showing it to the user**. Do not hand back a first render unchecked:
   - Read the full image (cursor overlapping text, text too small, stray divider lines at the cut edge).
   - **Zoom into each card edge**, especially top-left, top-right and bottom-right, with `sips -c <h> <w> --cropOffset <y> <x> out.png --out corner.png` (output px) and Read the corner. Look for frame lines, border strips, a notch at the rounded corner, clipped fragments.
   - Check the card-edge-to-content distance on every side that cuts through the UI against the screenshot's own spacing (see 2b). Padding must be consistent: top, left and right should feel equal unless the UI forces otherwise.
   - Fix and re-render until all of these pass, then hand back.
5. Report the output path. Save finished thumbnails next to the screenshot or wherever the user says; do not overwrite the user's source files.

## 4. Rendering

```sh
python3 ~/.claude/skills/feature-thumbnail/scripts/render.py \
  --shot /path/staging.png \
  --crop 148,15,2175,992 \
  --cursor 500,194 \
  --patch 2597,59,303,77 \
  --out /path/thumb.png
```

Options (all coordinates are source-screenshot pixels):

- `--crop x,y,w,h` region to show (default whole image). Keep it strictly inside the app content (see 2b).
- `--pad t[,r,b,l]` white margin outside the crop in source px (`--pad 12` all sides, `--pad 8,0,0,0` top only). Use it instead of widening the crop into frame pixels.
- `--cursor x,y[,color[,label]]` tip position, repeatable. `color` is `purple` (default), `green`, or a hex. `label` adds a pill, e.g. `--cursor 640,420,purple,Hover`.
- `--patch sx,sy,sw,sh[,right]` copies a region from outside the crop (e.g. the "+ New Data Source" button) to the card's right edge at the same height. `right` is the gap in output px (default 36, matches the card's left padding).
- `--cover x,y,w,h[,color[,radius]]` paints over a region: use `#eef0f4` with radius 10 for skeleton bars, `#fff` to erase.
- `--card-width` (default 1600), `--canvas-width`, `--canvas WxH`, `--margin-y`, `--scale 2` for retina output, `--keep-html` to also write `<out>.html`.

Needs Google Chrome (headless). The Claude Code sandbox blocks headless Chrome (it cannot create its socket directory), so run the command with the sandbox disabled, and say why when you do. The script uses a throwaway profile and deletes it afterwards. No pip packages are needed.

If `sips`/Pillow-style image tools are unavailable, do not install anything: the script does all cropping in HTML.

## 5. Advanced: tooltips, multi-card layouts

`--keep-html` writes a self-contained HTML file (screenshot embedded as base64) with one `.card`. For multiple cards, tooltips, or custom callouts, duplicate the card block, adjust `left/top/width/height`, add absolutely-positioned elements (tooltip: dark `#202328` rounded 12px bubble, white text, small arrow; light tooltip: white card with soft shadow), then re-screenshot:

```sh
"/Applications/Google Chrome.app/Contents/MacOS/Google Chrome" --headless=new --disable-gpu --hide-scrollbars \
  --user-data-dir="$(mktemp -d)" --window-size=2000,1150 --screenshot=/path/out.png file:///path/out.png.html
```

(also needs the sandbox disabled).

## 6. Handing back

Tell the user: the output path, what was cropped/hidden, and anything you changed in the UI (patched CTA, skeleton bars). Be explicit that the image is composed from the screenshot, not a new capture, and flag anything that would be misleading if the staging data were real customer data.
