---
name: vocab-to-obsidian
description: Captures the frontend terms met in the current session into the Obsidian vocabulary note, so a term met once during work becomes a term the user owns. Use when the user asks to save, capture, or add vocabulary or terms to Obsidian, types /vocab-to-obsidian, or says a term from this session was new to them and they want to keep it. Do not use to look terms up, to explain a term without saving it, or to write any Obsidian note that is not the vocabulary file.
---

# Vocabulary to Obsidian

The user works in a second language and learns frontend vocabulary by meeting it in
real work. A term met once is forgotten; a term written down with the moment it was
needed is kept. This skill turns the terms met in the current session into entries in
one Obsidian note.

Capture what the user actually hit, not what they should know. A glossary of terms
they never needed is noise, and noise is why the note stops being opened.

## The vault

```
/Users/kimthang/Library/Mobile Documents/iCloud~md~obsidian/Documents/Thang Obisidian/Design/Frontend vocabulary.md
```

Note the folder spelling `Thang Obisidian` — it is the real directory name, not a typo
to fix. Finder shows this container as `iCloud Drive › Obsidian › Thang Obisidian`;
that display name and the path above are the same location, so do not go looking for a
second vault under `com~apple~CloudDocs`.

The path is inside an iCloud container, so macOS denies access unless Claude Code's
host application holds Full Disk Access. On `EPERM` or "Operation not permitted", say
the grant is missing (System Settings → Privacy & Security → Full Disk Access → the
app Claude Code runs in) and stop. Never write the entries somewhere else as a
fallback — a vocabulary note in two places is worse than one that is late.

Create the file with the §Sections skeleton if it does not exist. Never create a
second vocabulary note.

## Workflow

### 1. Harvest candidate terms from the open session

**Scope is the session the user is looking at, whole — never the wider chat history.**
Read back over every assistant turn in it, not only the most recent one, and pull each
term that names a frontend concept precisely: the words the user would need in order to
ask for that thing again without describing it.

The user triggers this skill on a session because *that* session taught them something.
A term met four turns ago is exactly as worth keeping as one from the last answer, and
harvesting only the final turn silently drops most of what the session was for.

If the user triggers the skill inside a **past session** they have reopened, that
reopened session is the scope — harvest its transcript, not the work happening now.
Never sweep across sessions to reach a term: two sessions merged into one harvest
produce entries whose `You said` line came from a different problem than the diagram.

Take these:

- Named mechanisms — `optical centering`, `debounce`, `collision flip`
- Named parts of a box — `cap height`, `line box`, `content area`, `inline box`
- Named properties used with intent — `gap` when it was chosen *over* margin
- Named behaviors — `anchor`, `hoist`, `portal`, `rubber-banding`

**Title the entry with the words the user would type into a prompt.** Prefer the
concrete CSS value or property over the academic category that contains it:
`fit-content`, not `intrinsic sizing`; `line-height`, not `vertical rhythm`. The value
is what an engineer or an AI acts on unambiguously, and the category name is one more
abstraction the user has to translate back down before it is useful. Name the category
inside the definition if it is worth knowing at all.

**Never title an entry with a tool's label.** Figma, Sketch, and Framer invent their
own names for CSS concepts — `hug contents`, `fill container`, `auto layout`,
`constraints`. Those are the words the user already reaches for, so they belong on the
`You said` line, where they serve as the lookup key. A note titled with a tool's label
teaches that label back to the user, which is the opposite of the point.

Leave these:

- Words the user already used correctly in their own prompt — they own it already
- Bare CSS property names with no concept attached — `color`, `width`
- Repository specifics — component names, file paths, token names
- Anything already in the note. Read the file first and dedupe by term name.

If the session yields nothing new, say so and stop. Do not pad the list.

### 2. Recover the concrete situation behind each term

Before drafting anything, go back to the turns where the term was actually used and
write down, for each candidate: **which element, which two edges, and what the user
tried first that failed.**

A term name is not a situation. "Spacing" between a list numeral and its text is a
different problem from spacing between a button's border and its label — different
boxes, different property, different fix — and an entry drafted from the word alone
will describe the wrong one. The same holds for alignment (aligned to what?), sizing
(inside which container?), and overflow (which axis, clipped by whom?).

So the diagram must draw the elements from **this** session, and the `You said` line
must quote the prompt where the user actually hit it. If the session does not make the
situation recoverable, say so and drop the candidate rather than inventing a generic
one — a plausible entry about the wrong box teaches the user something false, which is
worse than a term they never captured.

### 3. Offer the candidates and let the user pick

Present the harvest as a numbered list, each on one line: the term, then a short plain
clause for what it is. Not the full entry — that comes after picking.

```
1. Optical centering — aligning by how it looks, not by the box
2. Cap height — the top of a capital letter, above x-height
3. Line box — the full line's height, which the glyph sits inside
```

Then ask which to keep, accepting numbers, `all`, or `none`. Ask once.

### 4. Draft the picked entries and show them

Draft each entry in full (§Entry format) and show the markdown in the reply. Then
stop and wait for approval. Do not write to the vault in the same turn as the draft —
the user reviews the prose before it lands, and a wrong entry in a growing file is
expensive to find later.

### 5. Write into the right section

On approval, insert each entry under its section heading (§Sections), alphabetically
by term within the section. Never append to the end of the file: a term that cannot be
found where it belongs is a term the user will look up again instead of recall.

Use Edit against the section's existing content so nothing else in the file moves.
Then report in one line per term: term, section, and whether the section was new.

## Entry format

One collapsed callout per term. The trailing `-` on `[!note]-` is what makes it start
folded — without it the note becomes an unscannable wall on open.

```markdown
> [!note]- Optical centering
> ```
> ┏━ the bullet's box ━━━━━━━━━━━━━━━┓
> ┃                                  ┃
> ┃ · · · · · · · · · · · · · · · ·  ┃ ─── box center: half
> ┃                                  ┃     the box height
> ┃          ●                       ┃
> ┃                                  ┃
> ┗━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━┛
>
> ┌─ next to text, the eye reads this ─────┐
> │                                        │
> │  ─ ─ ─ ─ ─ ─ ─ ─ ─ ─  cap height       │
> │      ●    Text                         │
> │  ─ ─ ─ ─ ─ ─ ─ ─ ─ ─  baseline         │
> │                                        │
> └────────────────────────────────────────┘
>   ↑ the eye centers on the CAP BAND, not the
>     box — so a box-centered dot reads as low
> ```
>
> **You said:** "the dot of bullet list are not aligned centered vertically with
> checkbox and the text"
> **Precise:** "shift the marker up by calc(0.5cap - 0.5rem)"
> **Not:** [[Baseline alignment]] — baseline is measurable, optical is by eye
```

Three parts, in this order:

1. **The visual** — an ASCII diagram in a fenced block, first, carrying the
   explanation *inside it*. This is where the teaching happens, and §Drawing the
   diagram is the full spec for it. Include one whenever the term is spatial —
   spacing, alignment, sizing, and border terms almost always are. Reuse the diagram
   already drawn in the session rather than inventing a new one; that drawing is what
   the user was copying out by hand, and reusing it is the point of the skill.
2. **You said / Precise** — the vague phrasing the user actually used, quoted from
   their own prompt, and the precise request that replaces it. Quote them verbatim,
   including the awkward phrasing. A cleaned-up version breaks the recall path,
   because the vague phrase is what they will think of next time. Omit both lines
   rather than inventing a plausible-sounding "you said" the user never wrote.
3. **Not:** — one or two confusable neighbours as wikilinks, with the distinguishing
   difference in a clause. Terms are confused with their neighbours, not learned in
   isolation. Omit when the term has no near-miss.

**Prose under the diagram is overflow, not a section.** A sentence or two is allowed
when something genuinely will not fit in the drawing, and a purely behavioral term
like `debounce` may have no useful diagram at all — then prose carries the entry. But
never write a definition below a diagram that already explains itself: that is the
habit that produced entries where the picture is bare boxes and the meaning sits
underneath in a paragraph.

A second diagram is allowed when the term has a dimension the first cannot carry — a
set of related values, or a before/after. Do not use one to restate what the first
already showed.

## Drawing the diagram

A diagram that has to be decoded is worse than no diagram. These rules exist because
each one was violated once and the entry became unreadable.

### Compute the columns, never count them

Box-drawing characters are multi-byte, editors are proportional, and a border that is
one column short is invisible while writing and obvious when rendered. Build any
diagram with more than one box in a scratchpad script that emits the lines and asserts
every structural line is the same display width (`[...line].length`, not `.length`),
then paste the verified output. Hand-counting has produced a misaligned diagram every
time it has been tried.

Labels attach to the right of the structural part; measure the structure alone when
checking width.

### Give every level its own air

One blank line inside each box, above and below its content, and one between a box and
the next thing inside it. Without it, `parent`, `padding`, `child`, and `text` stack
into a single dense block and the nesting — the whole point of the drawing — stops
being visible.

```
┌─ parent ───────────────────┐
│                            │
│ ░░░░░░░░░░░░░░░░░░░░░░░░░░ │ ← A: parent's padding
│                            │
│ ┌─ child ────────────────┐ │
│ │                        │ │
│ │  text                  │ │
│ │                        │ │
│ └────────────────────────┘ │
│                            │
│ ░░░░░░░░░░░░░░░░░░░░░░░░░░ │ ← B: child's margin
│                            │
└────────────────────────────┘

same visible gap — is it A or B?
```

### Explain inside the drawing, not underneath it

The reader looks at the picture to understand the behavior. Prose below it is a
fallback for what would not fit, not the plan. Put the explanation on the diagram,
next to the element it describes, connected with a `───` leader or an `↑`:

```
║   ┌─────────┐                             ║
║   │ tooltip │ ─── no room below, so it    ║
║   └─────────┘     FLIPPED to the top      ║
```

Not `│ tooltip │` alone with "a popover flips when there is no room" three lines
below. A label that names the element (`← tooltip`) is not an explanation; the label
must say what is happening and why.

**Draw the cause, not only the effect.** A diagram that shows a tooltip above the
trigger in one case and below it in another shows *that* something changed and never
*why*. The screen edge is what causes a collision flip, so the screen edge belongs in
the picture — `╔═ screen ═╗` around the content. The same applies to a scroll
container, a parent boundary, or a viewport: if the term is about one thing reacting
to another, both things must be visible.

Use `╔═══╗` for the outer frame that provides the constraint (screen, viewport) and
`┌───┐` for elements inside it, so the constraint reads as a different kind of thing
than the content.

**Test every diagram against this:** if it states a result the reader has to take on
faith, the mechanism is missing. These four all shipped before the test was written,
and each failed it the same way:

| Drew | Missing |
|---|---|
| `x=32 x=49` above, `x=32 x=51` below | which edge *held* — the reader diffs coordinates to find it |
| `← optical center (sits higher)` | why it sits higher; the cap band the eye actually reads |
| two nested boxes, `20px` and `16px` | that same-size icon and text still misalign — the leading |
| `▓▓▓▓ broken out ▓▓▓▓` | the negative margin doing the pulling |

A coordinate readout is not a picture, and a label asserting a fact is not an
explanation. Draw the thing that causes the result.

**Where the explanation sits depends on how dense the drawing is.** Two placements,
both valid:

*Inside the drawing*, when there is room beside the element — the leader is short and
the reader's eye never leaves the picture:

```
║   ┌─────────┐                             ║
║   │ tooltip │ ─── no room below, so it    ║
║   └─────────┘     FLIPPED to the top      ║
```

*In a right-hand column*, when the wireframe is dense and inline text would crowd it.
The column still points at specific elements — align the notes so each one sits on the
row of the thing it describes, and connect with a leader:

```
┌─ parent ──────────────┐
│                       │
│ ░░░░░░░░░░░░░░░░░░░░░ │ ──── A: the parent's padding
│                       │
│ ┌─ child ───────────┐ │
│ │  text             │ │ ──── the element you are moving
│ └───────────────────┘ │
│                       │
│ ░░░░░░░░░░░░░░░░░░░░░ │ ──── B: the child's margin
│                       │
└───────────────────────┘
```

What is never acceptable is a note that floats free of the thing it explains — a
right-hand column is fine, a paragraph below the diagram describing an unlabelled box
is not.

When two states must be compared, prefer **stacking them vertically**: side-by-side
halves the width available for explanation, which is the part carrying the meaning.
Side-by-side is still correct when both halves are simple enough that the comparison
itself is the point and little annotation is needed. Separate stacked states with a
blank line and put the takeaway under the second with `↑`.

### Keep labels clear of the box

Leave at least one space between a box's right border and any label column, and never
let a leader line start in the column immediately after `│`. A label pressed against
the border reads as a break in the box — the box looks broken rather than annotated.

### Fixed meaning per character

Use these consistently; a character that means one thing in one entry and something
else in another forces the reader to re-learn the notation per diagram.

| Mark | Means |
|---|---|
| `╔═╗` | the outer constraint — screen, viewport, the thing that causes the behavior |
| `┏━┓` | **the thing the entry defines** — the element the reader should look at first |
| `┌─┐` | context: any other element or container |
| `░░░` | the space or region being discussed — padding, margin, gap, leading |
| `···` | an invisible reference — baseline, optical center, box center |
| `───` | a leader connecting an element to its explanation |
| `↑` | points at the line above; use for the takeaway under a diagram |

The heavy/light split is what makes a drawing self-explanatory without color. When
every box is `┌─┐`, the reader has to work out which one the term is about; when the
subject is `┏━┓`, the eye lands on it first. Use heavy for exactly one thing per
diagram — two heavy boxes is the same as none.

Do not mix `↕`, `◄`, and trailing prose into the same drawing.

### Width

Budget **64 display columns**. The vault's `wide-content.css` snippet takes the note to
800px, and 64 leaves room for callout padding, a split pane, and a phone. A wrapped
monospace diagram is destroyed, not merely cramped.

Spend that budget on explanation rather than on empty box interior. A 45-column
diagram with its reasoning written inside it beats a 64-column one with bare boxes.

### Color

Only via Obsidian's theme variables — `var(--color-red)`, `var(--color-blue)` — inside
a `<pre>` block, and only when two things are being contrasted. Never hardcoded hex: it
fights the active theme and breaks on a light/dark switch. When in doubt, carry the
hierarchy with `░` and box weight instead; the theme already styles code blocks,
bold, and links distinctly.

Wikilinks may point at terms not yet in the note. That is intended — an unresolved
link marks the next term worth capturing.

No date line, no source line, no metadata. The user reads this file to recall a word,
not to audit when they learned it.

## Sections

Fixed list, in this order. The order is not alphabetical or arbitrary — it is ranked
by where the user hit friction most across 273 sessions, so the section they need
most is the one they reach first.

```markdown
# Frontend vocabulary

## Interaction & state
## Spacing & distance
## Typography
## Alignment & position
## Sizing & overflow
## Motion & animation
## Borders & surfaces
## Color & contrast
## Layout & structure
```

Place each term in the section matching **what the term is about**, not what the task
was about. `cap height` met while fixing a gap is Typography, not Spacing.

Add a new `##` section only when a term genuinely fits none of these — and say so
explicitly when doing it, naming the term that forced it. New sections go at the
bottom, since they are by definition not yet a friction area. Do not invent a section
to avoid a judgment call between two existing ones; pick the better fit and move on.

## Scope

This skill writes vocabulary entries into one note. It does not explain terms in
conversation without saving them, does not restructure the vault, and does not touch
any other file in it. Looking a term up is a question to answer directly, not a reason
to run this workflow.
