# FBMS PostgreSQL Entity-Relationship Design (ERD)

This document captures the relational design for the Family Business Management System, preserving:
- Separate business-unit records (`KARINDERYA` and `SARI_SARI_STORE`) plus explicit `SHARED` scope where applicable
- One shared physical cash pool (`cash_accounts`)
- Separation of sales revenue (`sales`) from cash collections (`payments`)
- Append-only inventory movement history (`inventory_movements`)
- Non-sale internal consumption & transfers (`internal_consumptions`)
- Daily cash closing, fund earmarks, and working-capital carry-forward
- Role- and business-unit-scoped permissions for REST and WebSockets
- Audit logging and server-side idempotency protection

All money columns use PostgreSQL `NUMERIC(12,2)` (and `NUMERIC(12,4)` for unit costs and unit conversion factors). Timestamps use `TIMESTAMPTZ` (UTC stored, displayed in `Asia/Manila`).

## Phase 1 Core Tables (Implemented in Phase 1)

- `users` — Login accounts (`username`, `full_name`, `password_hash`, `is_active`)
- `roles` — `ADMIN`, `STAFF`, `VIEWER`
- `permissions` — Granular permission codes (e.g., `users:manage`, `karinderya:sales:write`, `finance:cash:read`, `audit:read`)
- `user_roles` & `role_permissions` — RBAC join tables
- `user_business_unit_access` — Optional per-user read/write scope per business unit (also governs Socket.IO room authorization)
- `business_units` — `KARINDERYA`, `SARI_SARI_STORE`
- `operating_periods` — Karinderya Breakfast (`05:00–10:00`) and Lunch/Tanghalian (`10:00–14:00`); Sari-Sari hours left unconfigured
- `staff_assignments` — Editable operational responsibilities decoupled from login accounts (`user_id` nullable so family members who do not log in, such as Mother, can still be referenced)
- `cash_accounts` — Seeded with one shared pool (`SHARED_CASH_POOL`)
- `audit_logs` — Immutable change history (`actor_user_id`, `entity_type`, `entity_id`, `action`, `before_state`, `after_state`, `reason`)
- `idempotency_keys` — Prevents duplicate financial writes on retries/reconnects

## Planned Tables (Phases 2–5)

- **Phase 2 (Menu, Products, Sales, Payments):** `menu_categories`, `menu_items`, `menu_item_servings`, `menu_serving_price_history`, `units_of_measure`, `inventory_items`, `unit_conversions`, `payment_methods`, `sales`, `sale_items`, `payments`, `daily_sales_summaries`
- **Phase 3 (Purchases & Inventory):** `purchases`, `purchase_items`, `inventory_movements`
- **Phase 4 (Production & Internal Consumption):** `recipes`, `recipe_ingredients`, `production_batches`, `production_adjustments`, `internal_consumptions`
- **Phase 5 (Expenses, Bills, Shared Cash & Closing):** `expenses`, `bills`, `cash_transactions`, `daily_cash_closings`, `fund_allocations`, `savings_transactions`

## Key Database Constraints

1. **Shared vs. Business-Scoped Attribution:** Tables supporting shared entries (`purchases`, `expenses`, `bills`, `cash_transactions`) enforce:
   ```sql
   CHECK (
     (allocation_scope = 'BUSINESS_UNIT' AND business_unit_id IS NOT NULL)
     OR (allocation_scope = 'SHARED' AND business_unit_id IS NULL)
   )
   ```
2. **Sale Item Snapshots:** `sale_items` persists `item_name_snapshot`, `serving_name_snapshot`, and `unit_price_snapshot` so later menu price updates never alter historical sales.
3. **Earmarks vs. Physical Cash Outflows:** `fund_allocations` tracks earmarked Savings, Grocery, and Bill funds inside the shared pool (`is_physical_outflow = false`) without decreasing the physical cash balance in `cash_transactions`.
4. **Soft Voids / Reversals:** Financial tables use status fields (`ACTIVE`/`VOIDED`, `POSTED`/`REVERSED`) paired with `audit_logs` instead of hard deletion.
