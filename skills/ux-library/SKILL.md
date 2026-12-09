---
name: ux-library
description: Thang's UX guideline library in his Obsidian vault (Design folder). Use whenever a chat produces UX guidance backed by a trustworthy source (NN/g, Baymard, WCAG, Apple HIG, Material, GOV.UK, Carbon, PatternFly, etc.), when a design question is answered with a cited pattern, or when Thang says "save to UX library", "add to the vault", or "is there a UX rule for X". Also use to look up existing guidelines before answering a UX question. Always propose a note and wait for Thang's OK before writing.
---

# UX Library

The library lives in Thang's Obsidian vault. This skill holds the rules for adding to it; the notes themselves live only in the vault.

**Vault:** `~/Library/Mobile Documents/iCloud~md~obsidian/Documents/Thang Obisidian/` (the vault Obsidian has open; not `~/Documents/Thang Obisidian/`)
**Library root:** `Design/`

```
Design/
  UX Library.base   table views over everything below
  Guidelines/       one rule per note
  Sources/          one note per article or design system page
  Cases/            real decisions where a rule was applied
  _templates/       Guideline.md, Source.md, Case.md
```

## When to propose a note

Propose a note when a session produces UX guidance and at least one of these holds:

- A trustworthy source (see tiers below) states it, and the page was read in this session.
- Thang asks to save it.

Do not propose general reasoning as a guideline unless Thang asks; if he does, save it with `evidence: inference`.

## Workflow

1. **Read the source page.** A quote goes into the library only after fetching the actual page. Search snippets, AI summaries and memory don't count. If the page can't be read, say so and leave the claim out or mark it unverified.
2. **Look up existing notes.** Grep `Design/Guidelines/` for the components and key words of the rule. If a guideline already covers it, plan an update (new source, new case, refined wording) instead of a new note. Same for `Design/Sources/` by URL.
3. **Propose and wait.** Show Thang a compact draft: file name, category, components, evidence, the quotes with links, and any source or case notes that would be created. Batch several proposals into one message. Write nothing until he says yes to that note.
4. **Write.** Start from the templates in `Design/_templates/`. Create missing Source notes first, then the Guideline, then the Case. Link them both ways (`sources` / `cases` on the guideline, `supports` on the source, `guidelines` on the case).
5. **Report** the paths written.

## Guideline note

File name: the rule as a short instruction, e.g. `Don't show a radio group with one option.md`. Avoid `/ \ : * ? " < > |`.

Properties:

| Property | Values |
|---|---|
| `type` | `guideline` |
| `category` | one of the categories below |
| `components` | list, from the component names below |
| `evidence` | `sourced` (two or more independent sources agree), `single-source`, `inference` (reasoning only, no source states it) |
| `source_tier` | highest tier among its sources: `research`, `design-system`, `practitioner` |
| `sources` | links to Source notes |
| `cases` | links to Case notes |
| `related` | links to other guidelines |
| `added`, `last_checked` | `YYYY-MM-DD` |

Body sections, in order: Rule, Applies when / Doesn't apply when, Why, Evidence, Do / Don't, In HDS, Conflicts and open questions. Leave a section out when there is nothing for it.

Keep quotes verbatim with author and date. Keep anything the sources don't say out of Evidence; it goes under Why, written as reasoning.

## Categories and components

Use these names exactly.

- **Actions:** Button, Split Button, Switch Button, Dropdown, Floating Toolbar, Copy Button, Copybox
- **Feedback:** Alert, Banner, Badge, Notification, Progress Bar, Status Indicator
- **Overlay:** Modal, Floating Panel, Popover, Onboarding Popover
- **Input & Control:** Form, Form Field, Checkbox, Radio Button, Switch, Color Picker, Date Input, Date Picker, Input Group, Interactive Control, Search Bar, Select, Segmented Control, Slider, Tag, Text Input, Textarea, File Drop Zone, Upload Status
- **Data Display:** Avatar, Avatar Group, Accordion, Collapsible Section, Hero Banner, Pagination, Shortcut, Table, Tooltip
- **Layout:** Divider, Drawer, Menu Container
- **Navigation:** Breadcrumb, Header Navigation, Tabs, Tree, Steps
- **General:** cross-cutting guidance not owned by one component (disabled states, empty states, copy, focus order). `components` lists every component it touches.

A rule touching several categories goes under the one whose component it is mainly about; use General only when no single component owns it. If a new component or category comes up, ask Thang before adding it to this list.

## Source tiers

- **research:** Nielsen Norman Group, Baymard Institute, MeasuringU, W3C WAI / WCAG, peer-reviewed HCI papers
- **design-system:** Apple HIG, Material Design, GOV.UK Design System, USWDS, Microsoft Fluent / Windows app guidelines, IBM Carbon, Atlassian, Shopify Polaris, PatternFly, Salesforce Lightning
- **practitioner:** Smashing Magazine, Smart Interface Design Patterns, A List Apart, Adam Silver, Luke Wroblewski

A practitioner source alone gives `single-source` at best; look for a research or design-system source before calling it `sourced`. Medium or UX Collective posts, SEO listicles and vendor marketing pages are not saved as sources.

## Source note

File name: `Publisher - Title.md`, e.g. `NNg - Checkboxes vs Radio Buttons.md`.
Properties: `type: source`, `url`, `publisher`, `author`, `published`, `accessed`, `tier`, `supports` (links to guidelines). Body: the quotes used, verbatim.

## Case note

File name: `YYYY-MM-DD Project - question.md`, e.g. `2026-10-30 Branch selector - create from master only.md`.
Properties: `type: case`, `date`, `project`, `guidelines` (links), `where` (file path, thread or URL). Body: Question, Decision, Why.

## Looking up

Before answering a UX question, grep `Design/Guidelines/` for the component. If a guideline exists, answer from it and cite its sources; if it is `inference` or `last_checked` is over a year old, say so.

/Users/kimthang/navigation-revamp/references/holistics/writing-guideline.md
