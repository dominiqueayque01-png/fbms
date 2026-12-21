# Product

<!-- impeccable:product-schema 1 -->

## Platform

web

## Users

- **Primary users:** A Filipino family operating two adjacent businesses (a **Karinderya** eatery and a **Sari-Sari Store**), plus family members shopping for ingredients at **Balintawak Market**.
- **Usage context:** Mostly operated on mobile phones in a bright daytime *tindahan* during busy breakfast (5–10 AM) and lunch (10 AM–2 PM) rushes, plus desktop/laptop at home for cash closing, inventory checks, and reporting.

## Product Purpose

FBMS (Family Business Management System) tracks sales, menus, retail products, purchases, shared cash, expenses, bills, and Balintawak market grocery lists across two separate business units (**Karinderya** and **Sari-Sari Store**) backed by one shared physical cash pool and one consolidated overview. Success means a family member can ring up an order, toggle today's dishes, check stock, or generate a Balintawak PDF invoice in seconds with minimal reading and zero confusion.

## Positioning

Unlike generic POS or enterprise accounting tools, FBMS separates **Karinderya** and **Sari-Sari Store** records while modeling a single real-world family cash box (**Shared Cash Pool**) with working-capital carry-forward, daily-resetting rotating ulam alongside everyday staples, Filipino sari-sari tingi-tingi unit conversions, and a no-weights Balintawak market budget list with instant PDF/text invoices.

## Operating Context

- **Environment:** Bright daytime countertop and open-air market lighting; one-handed mobile phone tapping during service; PC/laptop review at home.
- **Rituals:**
  - Setting Today's Menu each morning (rotating ulam resets daily; Everyday items like Palamig and Lumpiang Shanghai stay pinned).
  - Fast tap-to-add ordering in Karinderya Sales (with dish photography for instant visual recognition) and Sari-Sari Sales (category pills + buyer tags).
  - Balintawak grocery planning by ingredient name and peso budget (plus fare), saved as daily PDF/text invoices while keeping Always-in-List staples.
  - End-of-day Shared Cash Pool closing with expected vs. counted cash and in-pool earmarks.

## Capabilities and Constraints

- **Separate business records, shared cash pool:** Karinderya and Sari-Sari Store track sales, purchases, and expenses independently while sharing one physical cash ledger.
- **Dish imagery:** Built-in Filipino dish photos matched automatically by dish/category, plus per-dish camera/file photo upload persisted across cloud restarts.
- **Minimal copy ("less characters"):** Eliminate verbose descriptions, explanatory paragraphs, and SaaS filler; keep labels to 1–3 clear words and let numbers, photos, and controls carry the screen.
- **Real-time sync & reliability:** Live WebSocket updates, optimistic UI toggles with zero full-page reload flash, Decimal.js monetary precision, and `Asia/Manila` business dates.
- **Trimmed scope:** Internal Consumption is removed from the interface; items taken from the Sari-Sari Store by family or Karinderya are recorded directly as Sari-Sari Sales with a buyer tag.

## Evidence on Hand

- Running React + Vite + Tailwind frontend (`frontend/`) and NestJS + TypeORM + PostgreSQL backend (`backend/`), deployed to Vercel + Render + Neon.
- Seeded Karinderya menu categories/pricing rules and Filipino Sari-Sari Store categories (`frontend/src/constants/sari-sari-categories.ts`).

## Product Principles

1. **Glance, tap, done:** Every screen serves fast daytime phone operation—photos, numbers, and primary actions lead; prose disappears.
2. **Two stalls, one cash box:** Karinderya and Sari-Sari remain visually distinct at a glance without fighting each other.
3. **Zero reload friction:** Toggles, cart taps, and checklists respond immediately in place.
4. **Honest numbers, zero clutter:** Exact Philippine Peso figures (`tabular-nums`), clear state feedback, and no decorative widgets.
