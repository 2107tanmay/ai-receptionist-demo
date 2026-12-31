# Shared Design System — "Operator"

Copy this file into every demo repo. All four demos must read as siblings
from one studio, not four unrelated templates.

## Principle
Dense, confident, data-first. Borders over shadows. One signal colour per
app. Restraint is the differentiator — most AI-built dashboards look the
same because they reach for gradients and glass. We do not.

## Banned
Purple-to-pink gradients. Glassmorphism/backdrop-blur panels. Neon glow.
Emoji as iconography. Centred hero text on a dashboard. Rounded-2xl
everywhere. Drop shadows as the primary separator. Placeholder buttons.
Lorem ipsum. "AI-powered" as a headline.

## Colour

Neutrals — warm, not blue-gray:
```
--ink:        #0C0A09   /* stone-950, primary text            */
--ink-2:      #44403C   /* stone-700, secondary text          */
--ink-3:      #78716C   /* stone-500, tertiary / labels       */
--line:       #E7E5E4   /* stone-200, 1px borders             */
--line-2:     #F5F5F4   /* stone-100, subtle fills            */
--surface:    #FFFFFF
--canvas:     #FAFAF9   /* stone-50, page background          */
```

Dark mode:
```
--ink:        #FAFAF9   --ink-2: #A8A29E   --ink-3: #8C847D
--line:       #292524   --line-2: #1C1917
--surface:    #1C1917   --canvas: #0C0A09
```

Signal colour — ONE per demo, used for primary action, active nav, and the
single most important number on screen. Never for decoration:
```
demo-1 receptionist : #D97706  (amber-600)
demo-2 inventory    : #0D9488  (teal-600)
demo-3 automation   : #4F46E5  (indigo-600)
demo-4 3d-site      : #DC2626  (red-600) on near-black
```

Semantic (same in all four):
```
--ok:    #15803D   --warn: #B45309   --danger: #B91C1C   --info: #1D4ED8
```
Status is communicated by a 6px dot + text label, never by colour alone
(accessibility) and never by a full-bleed coloured row.

## Type
- UI + headings: **Geist** (or Inter Tight). Body: same family, 400.
- Numbers in tables, metrics, money: `font-variant-numeric: tabular-nums`.
- Scale (rem): 0.75 / 0.8125 / 0.875 / 1 / 1.125 / 1.375 / 1.75 / 2.25
- Headings: `letter-spacing: -0.02em`, weight 600. Never 800+.
- Labels above metrics: 0.75rem, weight 500, `--ink-3`, uppercase,
  `letter-spacing: 0.04em`.
- Line length in prose: max 68ch.

## Space & shape
- 4px base scale. Card padding 20px. Section gap 24px.
- Radius: **8px** cards and inputs, 6px buttons, 9999px only for pills/dots.
- Separator: `1px solid var(--line)`. Shadow only on overlays
  (`0 8px 24px -8px rgb(12 10 9 / 0.12)`), never on static cards.
- Dashboard: fixed 240px left nav, 56px top bar, content max-width 1440px.

## Components (shadcn/ui, Radix primitives)
Button, Input, Select, Dialog, Sheet, DropdownMenu, Table, Badge, Tabs,
Toast, Skeleton, Card, Command, Popover, Tooltip, Form.
House rules:
- Tables: sticky header, 44px rows, right-aligned numerics, zebra off,
  row hover `--line-2`, column sort on click.
- Empty states: an icon, one sentence of what goes here, one primary action.
  Never a blank panel.
- Loading: skeletons that match the real layout. Never a centred spinner on
  a full page.
- Every destructive action goes through a confirm dialog naming the object.

## Motion — Framer Motion
- Durations 150ms (hover/press), 220ms (enter/exit), 320ms (page/route).
- Easing: `[0.22, 1, 0.36, 1]` (ease-out-quint) for enters, `easeIn` for exits.
- Animate `transform` and `opacity` only. Never width/height/top/left.
- Entrance: `y: 8 → 0, opacity: 0 → 1`, staggerChildren 0.04 for lists,
  capped at the first 8 items.
- Numbers count up on first paint only (≤600ms), never on re-render.
- Respect `prefers-reduced-motion`: all of the above collapses to opacity.

## Charts
Recharts. Lines 2px in the signal colour, grid `--line` dashed 3 3, axis
labels `--ink-3` at 0.75rem, no chart legends when the series is named in
the heading, tooltips on a `--surface` card with a 1px `--line` border.
No 3D, no pie charts with more than 4 slices, no donut with a number
crammed inside unless that number is the point.

## Accessibility (non-negotiable)
Contrast ≥ 4.5:1 for text. Visible `:focus-visible` ring (2px signal colour,
2px offset). Every control reachable by keyboard. Dialogs trap focus and
restore it. Icon-only buttons carry `aria-label`. Tables use real
`<th scope>`. Forms show inline errors tied by `aria-describedby`.

## Realistic data
Sample data must look like a real business: real US city names, plausible
SKUs, prices with cents, dates spread across months, some records
deliberately messy (a missing phone number, one overdue PO, a failed job).
Perfect data reads as fake.
