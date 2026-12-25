---
name: "ScamSaathi"
description: "Enterprise-grade cybersecurity SaaS design system for ScamSaathi — Detect. Investigate. Protect."
---

## Overview

ScamSaathi is a cybersecurity intelligence and scam-investigation platform built for everyday internet users, students, professionals, families, and small businesses. Inspired by Apple, Linear, Stripe, and Vercel, the visual language is an exceptionally restrained, monochromatic white UI: crisp `#FFFFFF` and `#FAFAFA` surfaces, `#111111` high-contrast typography and primary actions, `#EAEAEA` hairline borders, and zero chromatic color noise.

Every surface, badge, and control serves a clear operational purpose—separating verified threat intelligence from unverified community reports through monochrome iconography, typographic weight, and unmistakable text labels.

## Colors

The palette is strictly monochromatic—white, black, and calibrated grayscale—with no blue, cyan, green, red, or purple. Hierarchy is driven by surface contrast (`#FFFFFF` vs `#FAFAFA`), crisp `#EAEAEA` borders, `#111111` primary ink and actions, and `#666666` secondary ink. Status labels use monochrome badges (solid `#111111` for high-priority/confirmed risk, outlined `#FAFAFA` for unverified community signals, and crisp `#F5F5F5` for verified safe/intelligence) paired with Lucide icons.

```yaml
colors:
  primary: "#111111"
  on-primary: "#FFFFFF"
  primary-container: "#F5F5F5"
  on-primary-container: "#111111"
  primary-hover: "#262626"

  surface: "#FFFFFF"
  on-surface: "#111111"
  surface-sidebar: "#FFFFFF"
  on-surface-sidebar: "#111111"
  surface-card: "#FFFFFF"
  on-surface-card: "#111111"
  surface-elevated: "#FAFAFA"
  on-surface-elevated: "#111111"
  surface-variant: "#FAFAFA"
  on-surface-variant: "#666666"

  outline: "#EAEAEA"
  outline-subtle: "#F0F0F0"

  success: "#111111"
  on-success: "#FFFFFF"
  success-container: "#F5F5F5"
  on-success-container: "#111111"

  warning: "#404040"
  on-warning: "#FFFFFF"
  warning-container: "#FAFAFA"
  on-warning-container: "#111111"

  critical: "#111111"
  on-critical: "#FFFFFF"
  critical-container: "#111111"
  on-critical-container: "#FFFFFF"
```

## Typography

ScamSaathi pairs **Inter** for all interface chrome, navigation, tables, and analytical prose with **JetBrains Mono** for technical identifiers, investigation IDs, domain hashes, IP addresses, and evidence references. Headings remain compact and disciplined rather than oversized, ensuring dense operational views scan cleanly.

**Icons:** Inline Lucide-style `<svg>` icons (`24x24` viewBox, `stroke="currentColor"`, `stroke-width="1.75"`, `stroke-linecap="round"`, `stroke-linejoin="round"`). Do not load or use icon fonts.

```yaml
typography:
  display-sm:
    fontFamily: "Inter"
    fontSize: 30px
    fontWeight: 600
    lineHeight: 38px
    letterSpacing: -0.6px
  headline-lg:
    fontFamily: "Inter"
    fontSize: 20px
    fontWeight: 600
    lineHeight: 28px
    letterSpacing: -0.3px
  headline-md:
    fontFamily: "Inter"
    fontSize: 18px
    fontWeight: 600
    lineHeight: 26px
    letterSpacing: -0.25px
  title-md:
    fontFamily: "Inter"
    fontSize: 15px
    fontWeight: 600
    lineHeight: 22px
    letterSpacing: -0.1px
  title-sm:
    fontFamily: "Inter"
    fontSize: 13px
    fontWeight: 600
    lineHeight: 18px
    letterSpacing: 0px
  body-md:
    fontFamily: "Inter"
    fontSize: 14px
    fontWeight: 400
    lineHeight: 20px
    letterSpacing: 0px
  body-sm:
    fontFamily: "Inter"
    fontSize: 13px
    fontWeight: 400
    lineHeight: 18px
    letterSpacing: 0px
  label-lg:
    fontFamily: "Inter"
    fontSize: 13px
    fontWeight: 500
    lineHeight: 18px
    letterSpacing: 0px
  label-md:
    fontFamily: "Inter"
    fontSize: 12px
    fontWeight: 500
    lineHeight: 16px
    letterSpacing: 0.1px
  label-sm:
    fontFamily: "Inter"
    fontSize: 12px
    fontWeight: 600
    lineHeight: 14px
    letterSpacing: 0.4px
  mono-md:
    fontFamily: "JetBrains Mono"
    fontSize: 13px
    fontWeight: 500
    lineHeight: 18px
    letterSpacing: 0px
  mono-sm:
    fontFamily: "JetBrains Mono"
    fontSize: 12px
    fontWeight: 400
    lineHeight: 16px
    letterSpacing: 0px
```

## Layout & Spacing

The application uses a persistent desktop-first shell: a fixed-width `248px` left sidebar (`surface-sidebar`) and a fluid main content column (`surface`) with a `56px` top utility bar. On viewports below `1024px`, the sidebar collapses behind a header toggle and multi-column grids reflow to a single column.

A strict `4px` base unit governs all spacing, with `16px` and `24px` gutters separating cards and sections, and `12px`–`20px` internal padding inside cards and tables.

```yaml
spacing:
  gutter-xs: 4px
  gutter-sm: 8px
  gutter-md: 12px
  gutter-lg: 16px
  gutter-xl: 24px
  section: 32px
  page-margin: 24px
```

## Elevation & Depth

Hierarchy is established through deliberate tonal surface stepping (`surface` → `surface-sidebar` → `surface-card` → `surface-elevated`) combined with crisp `1px` structural borders (`outline` and `outline-subtle`). Drop shadows, neon glows, backdrop blurs, and glassmorphism are strictly avoided so the interface remains focused and authoritative.

## Shapes

Corners are crisp and restrained—closer to precision engineering tools than consumer cards. Buttons, inputs, and badges use `6px` (`DEFAULT`) or `4px` (`sm`), while structural cards and panels use `8px` (`md`). Avoid overly pill-like or heavily rounded containers (`rounded-2xl` / `rounded-3xl`), reserving `full` only for status indicator dots and user avatars.

```yaml
rounded:
  sm: 4px
  DEFAULT: 6px
  md: 8px
  lg: 10px
  full: 9999px
```

## Motion & Micro-interaction

Interactions are crisp, immediate, and understated. Hover and focus transitions resolve within `120ms` using `ease-out` on color, border, and opacity properties only. No decorative pulsing, floating, or looping animations are permitted; active investigation states use restrained, purposeful status indicators.

```yaml
motion:
  state-change:
    duration: 120ms
    delay: 0ms
    timingFunction: ease-out
  surface-enter:
    duration: 180ms
    delay: 0ms
    timingFunction: cubic-bezier(0.2, 0, 0, 1)
  surface-exit:
    duration: 120ms
    delay: 0ms
    timingFunction: cubic-bezier(0.3, 0, 1, 1)
```

## Voice & Content Strategy

- **Tone of voice:** Calm, precise, and objective—like a trusted security analyst briefing a colleague. Avoid alarmist hype, marketing buzzwords, or conversational chatbot phrasing.
- **Capitalisation:** Sentence case for headings, buttons, form labels, and table headers; uppercase only for compact `label-sm` metadata tags when needed.
- **Terminology:** Distinguish explicitly between **Verified Intelligence** (corroborated indicators from security feeds and analyst review) and **Community Report** (unverified, anonymized user-submitted signal). Never blur the two.
- **Button and action labels:** Action-oriented verb phrases (`Start Investigation`, `Inspect Evidence`, `Submit Report`, `Review Alert`).
- **Numbers, dates, and identifiers:** Use `tabular-nums` for all timestamps, counts, and risk scores, and `JetBrains Mono` for case IDs (`INV-2026-0418`), domains, and hashes. Never invent fabricated global statistics or unverified security claims.

## Components

Component implementations live as individual HTML sticker sheet files in
`components/`. Each file contains the canonical, styled HTML components with
`<!-- COMPONENT: name -->` comment markers. Read each file before use.

- **Alert** → `@components/alert.html` — `alert-info`
- **Badge** → `@components/badge.html` — `badge-numeric`, `badge-dot`
- **Button** → `@components/button.html` — `button-primary`, `button-icon`, `button-with-icon`
- **Card** → `@components/card.html` — `card-elevated`, `card-action`, `card-interactive`, `card-interactive-2`
- **Input Field** → `@components/input-field.html` — `input-field-text`, `input-field-icon`
- **Table** → `@components/table.html` — `table-standard`, `table-interactive`, `table-selectable`
