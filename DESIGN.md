# Design System — FBMS

## Visual Direction
Minimal, daylight-readable Operate POS built for one-handed phone operation at a bright Filipino *tindahan* and desktop review at home. Flat hairline geometry replaces drop-shadow SaaS cards; photography leads on Karinderya dish tiles; copy stays to 1–3 words per control.

## Color Tokens
- **Ground:** `#FFFFFF` (`bg-white`)
- **Subtle Surface / Rail:** `#F7F7F5` (`bg-surface-subtle`)
- **Muted Surface:** `#EFEFEB` (`bg-surface-muted`)
- **Hairline Border:** `#E6E6E2` (`border-line`) · Strong `#D1D1CB` (`border-line-strong`)
- **Primary Ink:** `#141413` (`text-ink`)
- **Secondary Ink:** `#666660` (`text-ink-muted`) · Subtle `#8B8B84` (`text-ink-subtle`)
- **Karinderya Accent:** `#B84A14` (`karinderya-600`) · Hover `#9A3B0F` · Soft `#FDF4EE`
- **Sari-Sari Accent:** `#0D7367` (`sarisari-600`) · Hover `#0A5C52` · Soft `#EFFAF8`
- **Semantic States:** Success `#157347` (emerald-700), Warning `#B45309` (amber-700), Danger `#BE123C` (rose-700)

## Typography
- **Font Family:** `Figtree` (Google Fonts) with system sans fallback — single family across headings, controls, and data.
- **Numerals:** `tabular-nums` (`font-variant-numeric: tabular-nums`) on all peso figures, quantities, and totals.
- **Copy Discipline:** Sentence case throughout; zero ALL-CAPS eyebrows; zero middle-dot meta strings; concise 1–3 word labels.

## Layout & Components
- **Shell:** Quiet 224px porcelain desktop rail (`#F7F7F5`) + 5-slot mobile quick bottom bar (`Home`, `Karinderya`, `Sari-Sari`, `Grocery`, `More`).
- **KPIs:** Single ruled horizontal strip (`divide-x divide-line`) rather than stacked drop-shadow cards.
- **Dish Tiles:** 4:3 photography (`frontend/public/dishes/*.jpg` auto-matched by dish/category, or compressed 480×360 camera/gallery upload stored in `menu_items.image_url`), crisp title, and compact serving price buttons.
- **Motion:** 150ms color/state transitions only; respects `prefers-reduced-motion`.
