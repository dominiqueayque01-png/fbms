# Family Business Management System (FBMS) --- Build Plan

> **Purpose:** This file is the implementation blueprint for building
> the family's Karinderya and Sari-Sari Store management system using
> Antigravity.
>
> **Project status:** Requirements have been agreed at a functional
> level. Build the system incrementally, verify each phase, and do not
> invent business rules for items explicitly deferred below.

------------------------------------------------------------------------

## 1. Project Overview

Build a responsive, browser-based Family Business Management System
(FBMS) for two family-operated business units:

1.  **Karinderya** --- breakfast and lunch food operations, food
    production, sales, and ingredient inventory.
2.  **Sari-Sari Store** --- retail and tingi-tingi product sales,
    purchases, and merchandise inventory.

The businesses share one physical cash pool, but their sales,
collections, purchases, expenses, and performance must be recorded
separately by business unit. The system must also provide a consolidated
view of the shared cash pool.

### Core design principle

**Separate business records, one shared cash pool, and one consolidated
financial overview.**

The application is for practical family-business use. Prioritize fast
daily data entry, clear labels, simple workflows, mobile responsiveness,
and reliable calculations over unnecessary complexity.

## 2. Technology Stack

Use the following stack unless a technical incompatibility is identified
and explained before changing it:

-   **Frontend:** ReactJS
-   **Styling:** Tailwind CSS
-   **Backend:** NestJS REST API
-   **ORM:** TypeORM
-   **Database:** PostgreSQL
-   **Authentication:** JWT
-   **Authorization:** Role-Based Access Control (RBAC)
-   **Language:** TypeScript for frontend and backend where practical
-   **API documentation:** Swagger / OpenAPI for the NestJS API
-   **Validation:** DTO validation on the backend
-   **Testing:** Unit tests for business calculations and integration
    tests for critical workflows
-   **Real-time updates:** Socket.IO / WebSockets (NestJS gateway) for authenticated live updates
-   **Production hosting:** Managed frontend hosting, an internet-accessible NestJS application service, and managed PostgreSQL
-   **Transport security:** HTTPS for all production application and API traffic
-   **Optional install experience:** Progressive Web App (PWA) support so users can add the website to a phone or tablet home screen; it remains a web application

Use a modular monolith initially. Do not introduce microservices.

### 2.1 Environment and hosting architecture

Maintain two clearly separated environments:

1. **Local development:** React frontend, NestJS API, and PostgreSQL run on the developer's laptop (or local development services). Provide documented commands and environment examples. Local data must be clearly identified as development data.
2. **Production:** The frontend, backend API, and PostgreSQL database are hosted online. All family devices connect to the production URL over the internet. The production database is the single source of truth for actual family transactions.

The architecture should support a low-cost or free-tier initial deployment where practical, but **do not promise that a free tier is permanent, always-on, or suitable as the only protection for business records**. Before choosing a provider, verify its current limits, sleep/idle behavior, database expiry or suspension rules, backup/export options, bandwidth, and commercial-use terms. Do not select a service that automatically deletes or expires the only production database without an approved backup and migration plan.

Provider selection is a deployment decision and should be documented in the README/deployment guide. A possible initial arrangement is a static frontend host, a Node-compatible backend host, and a managed PostgreSQL provider. Keep configuration portable. Never expose PostgreSQL directly to the public internet; only the backend service should connect to it.

## 3. Implementation Instructions for Antigravity

1.  **Inspect the existing workspace before changing anything.** If it
    is empty, initialize the project. If code already exists, understand
    it and preserve working functionality.
2.  Create and maintain a clear project structure for frontend and
    backend. A monorepo is acceptable.
3.  Before implementing a phase, briefly state the files/modules to be
    created or modified and the acceptance criteria being addressed.
4.  Implement the project phase by phase in the order specified in this
    plan.
5.  After each phase:
    -   Run the relevant formatter, linter, type checker, and tests.
    -   Fix errors before proceeding.
    -   Verify database migrations against a clean development database.
    -   Summarize what was implemented and any decisions that require
        human approval.
6.  Do not silently invent unresolved financial or operational rules.
    Use configurable settings or mark the feature as not yet configured.
7.  Do not seed fake real-world transactions or present demo values as
    actual family data. Clearly label optional demo data.
8.  Never hardcode menu prices, product prices, staff names, or opening
    cash balances in application logic. Use database records and
    configuration.
9.  Use database transactions for operations that change multiple
    related records, especially sales, payments, purchases, stock
    movements, and cash transactions.
10. Use decimal/numeric database types for money. Do not use
    floating-point arithmetic for financial calculations.
11. Store timestamps consistently and display dates/times in the
    `Asia/Manila` timezone.
12. Provide clear loading, empty, success, and error states in the UI.
13. Add confirmation for destructive or financially significant actions.
    Prefer void/reversal records and audit trails over hard deletion.
14. Keep business logic in backend services, not only in frontend
    calculations.
15. Do not begin the next phase if the current phase has failing
    critical tests.
16. Build and verify locally first, but design for cloud production from
    the beginning. Keep local and production environment variables and
    database credentials separate.
17. Do not use localhost as a hardcoded production API URL. Configure
    the frontend API base URL through environment-specific settings.
18. Use authenticated real-time channels. A user must only receive
    updates for business data they are authorized to view.
19. Emit real-time events only after the related database transaction
    commits successfully. Do not broadcast failed or rolled-back changes.
20. Make transaction creation safe against accidental duplicate
    submissions, especially after a network interruption or reconnect.

## 4. Business Units and Operating Schedule

Create two business units:

-   `KARINDERYA`
-   `SARI_SARI_STORE`

Karinderya operating periods:

  Period                Schedule
  --------------------- -------------------
  Breakfast / Almusal   5:00 AM--10:00 AM
  Lunch / Tanghalian    10:00 AM--2:00 PM

The sari-sari store's hours are not yet configured. Do not assume or
enforce hours for it.

Every relevant transaction must be tagged with its business unit. Some
cash movements, such as savings allocations or shared bills, may be
tagged as `SHARED` or `CONSOLIDATED` rather than arbitrarily assigned to
one business.

## 5. Confirmed Menu and Price Configuration

Seed these as initial configurable menu records. Store prices in the
database so authorized users can update them later without changing
code. Preserve the price charged on historical sale items.

### 5.1 Breakfast

All current breakfast dishes use the same standard prices:

  Serving                  Price
  --------------------- --------
  Regular / one order     ₱25.00
  Half order              ₱15.00

Initial example menu items: - Pancit bihon - Palabok - Sopas -
Champorado

The menu must allow additional breakfast dishes to be added.

### 5.2 Tanghalian

  Category / item   Serving                  Price
  ----------------- --------------------- --------
  Gulay             Regular / one order     ₱50.00
  Gulay             Half order              ₱30.00
  Pork viand        One order               ₱70.00
  Chicken viand     One order               ₱70.00
  Beef viand        One order               ₱70.00

Meat viands do not have a half-serving option under the current rules.

### 5.3 Additional Products

  ------------------------------------------------------------------------
  Product          Serving                          Price Availability
  ---------------- ---------------- --------------------- ----------------
  Palamig          8 oz cup                         ₱5.00 Tanghalian

  Palamig          16 oz plastic                   ₱10.00 Tanghalian
                   with straw                             

  Lumpiang         Per piece                       ₱10.00 Confirmed price;
  shanghai                                                selling period
                                                          can be
                                                          configured
  ------------------------------------------------------------------------

Palamig currently has one flavor and is prepared in batches
approximately 2--3 times daily. Do not assume a fixed batch size.

Lumpiang shanghai production is currently 250 pieces per day. Unsold
pieces may be eaten by the family; they must not automatically be
classified as spoilage.

Chicken Inasal is a planned future menu addition. Keep it out of the
initial detailed workflow and do not build special Chicken Inasal
functionality in the MVP.

## 6. Family Users and Roles

The initial family responsibilities are:

  -----------------------------------------------------------------------
  Family member                       Current operational responsibility
  ----------------------------------- -----------------------------------
  Mother                              Cooks breakfast and lunch;
                                      primarily handles Tanghalian sales

  Older brother                       Cooks Tanghalian meat viands

  Cousin 1                            Prepares lumpiang shanghai and
                                      washes dishes

  Cousin 2                            Prepares palamig, cleaning, and
                                      organizing

  User / system administrator         Grocery purchasing and breakfast
                                      sales

  Sister                              Watches over the sari-sari store
                                      and sometimes assists during
                                      Tanghalian
  -----------------------------------------------------------------------

Do not hardcode these names or responsibilities. Create editable user
accounts and staff assignments.

Initial roles:

-   **Administrator:** Full access, user management, settings, all
    transactions, reports, and financial management.
-   **Staff:** Access to assigned operational functions such as sales,
    purchases, production, and inventory.
-   **Viewer:** Read-only access to permitted dashboards and reports.

Operational responsibilities and application permissions must be
separate concepts. The mother is not required to use the application;
another authorized family member may enter records on her behalf.

Record the user who created, edited, voided, or reversed important
transactions.

## 7. Main Functional Modules

### 7.1 Authentication and User Management

Implement: - Login and logout. - Secure password hashing. - JWT-based
authentication. - User creation, editing, deactivation, and password
change. - Role and permission checks on the backend. - Staff
responsibility assignments. - Audit logging for important actions.

Do not expose passwords or password hashes in API responses.

### 7.2 Dashboard

Provide: - Karinderya sales for the selected day. - Sari-sari store
sales for the selected day. - Combined sales. - Collections received,
separately from sales revenue. - Purchases and expenses by business. -
Shared cash pool balance. - Savings allocations. - Working capital
carried forward. - Outstanding partial-payment balances. - Low-stock
alerts. - Food production summaries.

Provide filters for date range and business unit. The default dashboard
should show today's figures and a consolidated overview.

### 7.3 Karinderya Menu Management

Implement: - Menu item name and category. - Operating period
availability. - Serving options and their fixed prices. -
Active/inactive status. - Price history or effective-dated prices. -
Optional description and notes.

Do not calculate half-serving prices as 50% of regular prices. The
configured price is authoritative.

### 7.4 Karinderya Sales

A sale should support multiple sale items.

Workflow: 1. Select breakfast or Tanghalian. 2. Select menu items. 3.
Select an allowed serving size. 4. Enter quantity. 5. Calculate line
totals and order total. 6. Enter amount received. 7. Save the sale and
payment. 8. Update applicable inventory only when the relevant
recipe/stock deduction feature is configured.

For each sale item, save a snapshot of: - Item name - Serving name -
Unit price - Quantity - Line total

The current workflow is pay-as-you-order, but the data model should
support partial payments consistently with the sari-sari store module.

### 7.5 Food Production and Batch Tracking

Record: - Menu item / prepared food - Business unit - Operating period -
Production date and time - Quantity prepared - Unit of measure -
Optional recipe and ingredient usage - Notes - User who recorded
production

Track production adjustments separately: - Sold - Family consumption -
Spoiled - Other documented adjustment - Remaining quantity

Use the balance formula:

`Remaining = Produced - Sold - Family Consumption - Spoiled - Other Deductions`

Prevent negative remaining quantities unless an administrator explicitly
records and approves a correction.

#### Lumpiang Shanghai

Provide a convenient daily production entry with a suggested default of
250 pieces. The default is editable; do not force 250 if actual
production differs.

Example only: - Produced: 250 - Sold: 180 - Family consumption: 20 -
Spoiled: 0 - Remaining: 50

Family consumption is not a customer sale and must not increase sales
revenue.

#### Palamig

Support batch records and sales by serving size: - 8 oz - 16 oz

Do not assume the quantity produced per batch or automatically convert
batch volume to servings until the family defines the recipe/yield.
Record batch quantity and unit explicitly.

### 7.6 Sari-Sari Store Product Management

Store: - Product name - Category - Purchase unit - Selling unit -
Conversion factor - Purchase cost - Selling price - Current stock -
Reorder level - Optional expiry date - Active/inactive status

Support wholesale purchases and retail sales.

#### Tingi-Tingi conversion

Example: - Purchase 1 box of shampoo. - One box contains 24 sachets. -
Add 24 sachets to selling stock. - Sell 8 sachets. - Remaining stock
becomes 16 sachets.

Use explicit unit conversions. Never assume that all products use the
same conversion factor.

### 7.7 Sari-Sari Store Sales

Support two modes:

**A. Individual transaction** - Select products and quantities. -
Calculate the total. - Record amount received. - Record any outstanding
balance. - Deduct product-level stock.

**B. Daily sales summary** - Record aggregate daily sales and
collections. - Allow notes and a clear business date. - Do not deduct
product-level inventory automatically because the specific products sold
are unknown.

Prevent double counting. Each day must clearly distinguish individual
transactions included in the daily total from summary-only sales. Do not
allow the same sale to be entered both ways without an explicit
reconciliation process.

### 7.8 Partial Payments

Support: - Total sale amount - Payment received - Remaining balance -
Payment date - Payment method (configurable) - Optional customer
name/reference - Payment status: unpaid, partially paid, paid

Allow additional payments against an existing sale. The outstanding
balance must be recalculated on the backend.

This is a lightweight payment-balance feature, not a full customer
credit/utang account management system.

### 7.9 Purchasing

Record purchases for either business or shared use.

Fields: - Purchase date - Business unit / shared designation - Supplier
or store name (optional) - Purchase items - Quantity - Purchase unit -
Unit cost - Line total - Overall total - Amount paid - Payment status -
Payment method (configurable) - Receipt reference / attachment
(optional) - Notes - Recorded by

The user commonly purchases groceries from Balintawak each morning.
Sometimes purchases cover two days. A purchase must be recorded once and
stock added once. Subsequent use is recorded as inventory consumption,
not as a duplicate purchase.

Do not treat all purchases as immediate COGS when some items remain in
inventory.

### 7.10 Inventory Management

Use an inventory movement ledger rather than relying only on a manually
editable stock number.

Movement types should include: - Purchase receipt / stock addition -
Sale deduction (only for product-level sales or configured recipes) -
Production consumption - Internal transfer out - Internal transfer in -
Family consumption - Spoilage - Stock adjustment - Return, if
implemented

Each movement should store: - Product / ingredient - Business unit or
inventory location - Quantity and unit - Movement type - Source
reference (purchase, sale, production, transfer, adjustment) -
Date/time - User - Reason or notes when required

Provide current stock views and low-stock alerts.

For the karinderya, support ingredients and supplies. For the sari-sari
store, support merchandise and tingi-tingi stock.

### 7.11 Internal Consumption and Transfers

The family sometimes takes sari-sari store products for household or
karinderya use, including soap, shampoo, and seasonings such as ginisa
mix.

Implement context-based classification:

  Destination / purpose      Classification
  -------------------------- ----------------------------------------
  Karinderya -- cooking      Ingredient / food cost
  Karinderya -- cleaning     Operating expense
  Household / personal use   Family / owner withdrawal
  Other internal use         Classification based on actual purpose

Record: - Source business - Destination or purpose - Product - Quantity
and unit - Cost basis - Date - Person responsible - Notes

Internal consumption is not a customer sale. Do not create fictitious
cash collections or payments. Deduct stock from the source inventory. If
the item is transferred to the karinderya, record the receiving stock
movement where appropriate.

Avoid double counting in consolidated reports. An internal transfer is
not new consolidated revenue or a new consolidated purchase.

### 7.12 Expenses and Bills

Implement expense records with: - Date - Business unit or shared
designation - Category - Description - Amount - Payment status - Payment
date - Payment method (configurable) - Notes - Recorded by

Implement a basic bills register with: - Bill name - Amount - Due date -
Payment date - Status - Notes

The exact bills and allocation rules are intentionally deferred. Keep
these records configurable; do not invent bill names, amounts, or
allocation percentages.

### 7.13 Shared Cash Pool and Financial Management

This is a critical part of the system.

Maintain separate business ledgers for: - Karinderya sales, collections,
purchases, expenses, and performance. - Sari-sari store sales,
collections, purchases, expenses, and performance.

Also maintain one consolidated cash ledger representing the family's
shared cash pool.

**Do not create two independent physical cash balances.** Business tags
are for attribution and reporting; the actual cash pool is shared.

The system should show: 1. Karinderya sales and collections. 2.
Sari-sari store sales and collections. 3. Combined sales and
collections. 4. Business-specific purchases and expenses. 5. Shared cash
balance. 6. Savings allocation. 7. Grocery funds set aside. 8. Bill
funds set aside or paid. 9. Remaining working capital.

Distinguish: - Sales revenue from cash collections. - Inventory
purchases from COGS. - Savings allocation from expense. - Household
withdrawal from business expense. - Internal transfer from external
income/expense.

#### End-of-day allocation rule

At day-end, the family allocates the available shared cash in this
order:

1.  Savings --- flexible amount, with a target of at least **₱1,000 per
    day**.
2.  Money set aside for the next grocery purchase.
3.  Money set aside for monthly bills.
4.  Remaining money stays as working capital for tomorrow.

The remaining working capital must carry forward as the next day's
opening capital.

The savings target is not a mandatory fixed deduction. The actual amount
must be entered by an authorized user.

Represent allocations as transfers or earmarked balances, not as
operating expenses. Avoid counting a set-aside as a cash outflow if the
money remains physically in the shared cash pool; model
available/unallocated cash separately from allocated cash. When money is
actually paid out, record the corresponding cash outflow.

Because the businesses share cash, do not arbitrarily split shared bills
or expenses between the two businesses. Allow a shared designation until
an allocation rule is later approved.

#### Suggested financial concepts

-   **Sales:** value of goods/services sold.
-   **Collections:** actual money received from customers.
-   **COGS:** cost of inventory actually sold/consumed, based on
    inventory records.
-   **Operating expenses:** costs of operating the business.
-   **Operating profit:** gross profit less operating expenses.
-   **Shared cash balance:** actual combined cash/funds recorded by the
    system.
-   **Allocated funds:** money earmarked for savings, groceries, or
    bills.
-   **Working capital:** amount retained for ongoing operations.

Do not label sales minus cash expenses as profit. Make clear which
reports are cash-based and which are accrual/inventory-based.

### 7.14 Daily Cash Closing

Provide a day-end closing workflow: 1. Review karinderya sales and
collections. 2. Review sari-sari store sales and collections. 3. Review
purchases and paid expenses. 4. Enter or confirm actual counted cash and
other recorded payment balances. 5. Show expected versus counted cash.
6. Explain any discrepancy. 7. Record savings, grocery, and bill
allocations. 8. Calculate remaining working capital. 9. Carry forward
the remaining working capital to the next opening record.

Do not silently overwrite the expected cash balance. Save closing
records and discrepancy explanations.

### 7.15 Reports

Build: - Daily sales by business - Breakfast and Tanghalian sales -
Sari-sari individual sales and daily summaries - Sales by menu/product -
Purchases by business - Inventory on hand and movement history -
Low-stock report - Food production and remaining quantities - Family
consumption and spoilage - Partial payment balances - Expenses and
bills - Savings history - Daily cash closing - Shared cash flow -
Business-specific performance - Consolidated financial overview

When individual sari-sari product details are not recorded, show that
product-level quantities and exact product profitability are unavailable
rather than fabricating them.

## 8. Financial and Inventory Rules

Implement and test these rules centrally in backend services.

### 8.1 Money

-   Use PostgreSQL `NUMERIC`/decimal columns for money.
-   Use a decimal-safe library or integer centavos for calculations.
-   Format display values as Philippine Peso.
-   Never use JavaScript floating-point arithmetic for authoritative
    financial calculations.

### 8.2 Sales and Payments

For each sale:

`Outstanding Balance = Sale Total - Total Payments Received`

A sale can be unpaid, partially paid, or paid.

Sales revenue and collections must be reported separately.

### 8.3 Production

`Remaining Quantity = Produced - Sold - Family Consumption - Spoiled - Other Deductions`

Validate that quantities and units are consistent.

### 8.4 Inventory

Calculate stock from the movement ledger:

`Current Stock = Sum of Stock In - Sum of Stock Out`

Use a consistent base unit for each inventory item. Apply conversion
factors when purchases and sales use different units.

### 8.5 Profitability

At a minimum:

`Gross Profit = Net Sales - COGS`

`Operating Profit = Gross Profit - Operating Expenses`

Do not claim exact COGS or profitability when required inventory/recipe
data is missing. Label such values as estimated or unavailable.

### 8.6 Shared Cash

The shared cash balance must be derived from actual cash inflows and
outflows. Internal allocations that remain in the same cash pool must
not reduce physical cash. Track earmarked funds separately from
unallocated working cash.

Internal transfers between business units must not create consolidated
income or expense.

## 9. Suggested Database Entities

Design the relational database and ERD before implementing the modules.
Names may be refined, but preserve the required relationships and
accounting distinctions.

### Identity and Configuration

-   `users`
-   `roles`
-   `permissions` (if using granular permissions)
-   `user_roles`
-   `business_units`
-   `staff_assignments`
-   `operating_periods`

### Menu and Products

-   `menu_categories`
-   `menu_items`
-   `menu_item_servings` or `menu_prices`
-   `product_categories`
-   `products`
-   `units_of_measure`
-   `unit_conversions`
-   `recipes`
-   `recipe_ingredients`

### Operations and Inventory

-   `production_batches`
-   `production_adjustments`
-   `purchases`
-   `purchase_items`
-   `inventory_locations` (optional if needed)
-   `inventory_movements`
-   `internal_consumptions`

### Sales and Payments

-   `sales`
-   `sale_items`
-   `payments`
-   `daily_sales_summaries` (or a clearly typed sales record with
    reconciliation safeguards)

### Finance

-   `expenses`
-   `bills`
-   `cash_accounts` (one shared pool initially)
-   `cash_transactions`
-   `daily_cash_closings`
-   `fund_allocations` (savings, grocery, bills, working capital)
-   `savings_transactions`

### Audit

-   `audit_logs`

Important modeling requirements: - Every applicable business transaction
has a `business_unit_id`. - Shared cash is represented by one cash
account initially. - A cash transaction may reference a business
transaction and its business unit. - A shared expense can have a shared
designation without forced allocation. - Sale item prices are
snapshots. - Payments are separate records from sales. - Inventory
movements reference the originating transaction where possible. -
Reversals/voids are traceable. - Store created/updated timestamps and
user IDs.

## 10. User Interface and Navigation

Use a clean, responsive layout suitable for phones, tablets, and
desktop.

Suggested primary navigation: - Dashboard - Karinderya - Sales - Menu -
Food Production - Ingredients / Inventory - Sari-Sari Store - Sales -
Products - Inventory - Purchases - Internal Consumption - Expenses and
Bills - Cash Management - Daily Closing - Shared Cash Pool - Savings and
Allocations - Reports - User Management - Settings

UI guidelines: - Use clear, familiar wording. - Make sales entry the
fastest workflow. - Use large touch-friendly controls. - Show the
selected business clearly. - Provide a consolidated dashboard without
hiding the separate business views. - Use tables for desktop and
readable cards/forms on mobile where appropriate. - Include search and
date filters on transaction lists. - Provide confirmation before voiding
or reversing records. - Avoid clutter and unnecessary animations.

### 10.1 Multi-device and real-time behavior

The system must work through current mobile and desktop browsers on phones, tablets, and laptops. The karinderya and home networks are separate; devices do not need to be on the same Wi-Fi because production access is through the hosted application.

Implement the following:

- Use Socket.IO / WebSockets through a NestJS gateway for live dashboard and transaction updates.
- Broadcast events such as `sale.created`, `sale.voided`, `payment.recorded`, `purchase.created`, `inventory.updated`, `production.updated`, `expense.recorded`, and `cash_closing.completed` after successful database commits.
- Include the business-unit context and relevant record identifiers in events. Do not send unnecessary personal or financial details in broadcast payloads; clients can fetch authorized details through the API.
- Authenticate socket connections and enforce the same role and business-data permissions used by REST endpoints.
- On connection or reconnection, refresh the affected data from the API so missed events do not leave a device permanently stale.
- Show connection status (connected / reconnecting / offline) in the interface. Clearly distinguish a saved transaction from a pending or failed submission.
- Prevent duplicate sales and payments using server-side idempotency protection or an equivalent reliable request strategy.
- Use database constraints and transactions to prevent two devices from creating inconsistent stock or cash balances when acting at nearly the same time.
- Do not rely on WebSocket messages as the permanent record. PostgreSQL remains the source of truth.
- Do not add offline transaction queues or automatic offline synchronization in the MVP. Treat offline-first behavior as a future, separately approved feature.

### 10.2 PWA and device experience

If practical, configure a PWA manifest and installable experience. The PWA must not cache authenticated financial data or sensitive API responses in a way that exposes them to another person using the device. PWA installation is a convenience only; normal browser access must continue to work.

## 11. Security, Reliability, and Audit

-   Hash passwords using a modern password-hashing algorithm.
-   Validate all incoming API data.
-   Enforce permissions in backend guards/services, not only by hiding
    UI elements.
-   Use parameterized database access through TypeORM.
-   Protect secrets with environment variables.
-   Do not commit `.env` files or credentials.
-   Add audit records for changes to sales, payments, purchases,
    inventory, expenses, cash closings, and user permissions.
-   Use database transactions for multi-record operations.
-   Provide database migrations and seed scripts.
-   Add backup and restore instructions before production use.
-   Enforce HTTPS in production and configure secure cookies or securely
    managed tokens appropriate to the authentication design.
-   Apply production CORS rules to the known frontend origin(s); do not
    use unrestricted origins with credentials.
-   Keep PostgreSQL private to the backend network/provider connection;
    never expose database ports to family devices or the public internet.
-   Rate-limit authentication and sensitive endpoints, and avoid logging
    passwords, tokens, or full payment/customer details.
-   Configure automated database backups or scheduled exports, retain
    independent copies outside the database provider, and document a
    tested restore procedure. A backup is not complete until restoration
    has been tested.
-   Monitor backend errors, database availability, and failed background
    jobs/backup tasks where applicable.

## 12. Testing Requirements

At minimum, add automated tests for these scenarios:

1.  Breakfast regular serving is priced at ₱25.
2.  Breakfast half serving is priced at ₱15, not a calculated 50%.
3.  Gulay regular is ₱50 and half is ₱30.
4.  Meat viands are ₱70 and do not offer half serving.
5.  Palamig 8 oz is ₱5 and 16 oz is ₱10.
6.  Lumpiang shanghai production balance calculates correctly.
7.  Family consumption is not counted as a customer sale.
8.  One box of 24 shampoo sachets adds 24 selling units.
9.  Selling 8 of 24 sachets leaves 16.
10. A partial payment leaves the correct outstanding balance.
11. An additional payment updates the balance correctly.
12. Daily sales summaries do not deduct product-level stock.
13. Individual sari-sari sales deduct the correct stock.
14. Purchases are recorded once even when stock is intended for two
    days.
15. Internal consumption deducts stock without recording a customer sale
    or cash collection.
16. Internal transfers do not inflate consolidated revenue or expenses.
17. Karinderya and sari-sari store reports remain separate.
18. Consolidated reports combine both businesses correctly.
19. The system maintains one shared cash pool.
20. Savings and grocery/bill earmarks do not incorrectly reduce physical
    cash when the money remains in the pool.
21. Actual payments out of the cash pool reduce cash correctly.
22. Remaining working capital carries forward to the next day's opening
    balance.
23. Unauthorized users cannot access administrator functions.
24. Voided/reversed financial records remain auditable.
25. A sale entered on one authorized device appears on another connected
    device without manual refresh after the server confirms it.
26. A disconnected device shows its connection state and does not claim
    an unsaved transaction succeeded.
27. After reconnecting, the client refreshes current server data and does
    not duplicate transactions submitted before the interruption.
28. Unauthorized users cannot subscribe to or receive protected
    real-time events.

## 13. Deferred Items --- Do Not Block the Initial Build

The family has agreed to set aside other unresolved details for now. Do
not invent values or business rules for these items.

Deferred for later configuration or discussion: - Exact monthly bill
names, amounts, and due dates. - Final allocation rules for shared bills
and expenses. - Which payment methods the family accepts. - Exact
opening cash and starting inventory values. - Who performs final cash
verification. - Whether the serving bowl is a standardized portion
measure. - Exact recipes and ingredient quantities. - Palamig batch
yields and preparation quantities. - Final confirmation of lumpiang
shanghai selling period. - Complete sari-sari product catalog and each
product's unit conversions. - Supplier and receipt capture
requirements. - Final detailed user permissions.

For these items: - Build flexible fields/settings only where useful. -
Do not seed invented data. - Do not make the application depend on these
values to run. - Clearly indicate when a feature has not yet been
configured. - Allow the administrator to configure them later.

## 14. Recommended Build Phases

### Phase 0 --- Workspace Inspection and Environment Foundation

-   Inspect workspace.
-   Set up frontend and backend.
-   Configure PostgreSQL connection for local development.
-   Create separate `.env.example` templates and configuration validation
    for local development and production; never commit real secrets.
-   Configure linting, formatting, and tests.
-   Configure TypeORM migrations.
-   Add Swagger.
-   Configure environment-based frontend API URLs; no hardcoded
    production `localhost` references.
-   Add deployment-ready health-check endpoints and production build
    scripts.
-   Document the intended cloud topology and compare providers against
    current free-tier limits and data-retention terms before selecting
    them.
-   Verify the application can start locally.

**Exit criteria:** Frontend, backend, and database connect successfully;
a migration can run on a clean database; local and production
configurations are separated and documented.

### Phase 1 --- Database Design, Authentication, and Business Units

-   Produce ERD and explain key relationships.
-   Implement users, roles, business units, and operating periods.
-   Implement login and protected routes.
-   Implement audit-log foundation.
-   Seed the two business units and karinderya operating periods.
-   Establish the authenticated NestJS WebSocket gateway and permission
    model, even if only basic connection testing is included in this
    phase.

**Exit criteria:** Authorized users can log in; access control works;
both business units are available.

### Phase 2 --- Menu, Products, and Sales

-   Implement karinderya menu and serving prices.
-   Implement sari-sari products and unit conversions.
-   Implement karinderya sales.
-   Implement sari-sari individual sales.
-   Implement sari-sari daily sales summaries with double-counting
    safeguards.
-   Implement payments and partial balances.

**Exit criteria:** Sales and payments are saved accurately; separate
business sales reports are correct.

### Phase 3 --- Purchases and Inventory

-   Implement purchase records and purchase items.
-   Implement inventory movement ledger.
-   Implement product stock and low-stock alerts.
-   Implement unit conversions.
-   Implement inventory adjustments and audit history.

**Exit criteria:** Purchases add stock correctly; sales and authorized
movements update stock correctly.

### Phase 4 --- Food Production and Internal Consumption

-   Implement production batches.
-   Implement production adjustments.
-   Implement lumpiang shanghai tracking.
-   Implement palamig batch and serving tracking.
-   Implement internal consumption and stock transfers.

**Exit criteria:** Production balances and internal movements are
correct and do not create fictitious sales.

### Phase 5 --- Shared Cash Pool and Financial Management

-   Implement expenses and bills with configurable fields.
-   Implement one shared cash account.
-   Implement cash transaction ledger.
-   Implement daily cash closing and reconciliation.
-   Implement savings, grocery, bill, and working-capital allocations.
-   Carry forward working capital to the next day.
-   Implement separate business financial views and consolidated cash
    view.

**Exit criteria:** Business records remain separate while all actual
cash movements reconcile against one shared pool.

### Phase 6 --- Real-Time Updates, Reports, Validation, and Usability

-   Implement real-time events for sales, payments, purchases, inventory,
    production, expenses, and cash closing.
-   Verify that events are emitted only after successful database commits.
-   Implement reconnect behavior, API refresh after reconnect, visible
    connection status, and duplicate-submission protection.
-   Implement all core reports.
-   Add filters and export/print options if practical.
-   Test mobile, tablet, and desktop layouts.
-   Test simultaneous use from multiple browsers/devices, including
    devices on different internet connections.
-   Run the full automated test suite.
-   Perform end-to-end testing using clearly labeled sample data.
-   Write local setup, deployment, backup, restore, and family user
    instructions.

**Exit criteria:** Core workflows pass tests; live updates work across
multiple devices; the family can perform a controlled trial.

### Phase 7 --- Cloud Deployment and Production Readiness

-   Select the actual frontend, backend, and managed PostgreSQL
    providers after checking current free-tier and paid-tier terms.
-   Configure production environment variables, secrets, CORS, and
    allowed frontend origins.
-   Configure HTTPS and a production domain or provider URL.
-   Configure private backend-to-database connectivity.
-   Configure automated backups/exports and verify a restore into a
    separate test database.
-   Deploy frontend, backend, and database migrations.
-   Create initial administrator account securely; do not hardcode
    default production credentials.
-   Test login, permissions, sales, payments, inventory, and real-time
    updates from the karinderya and home networks.
-   Test backup recovery and document provider-specific limitations,
    including sleep behavior, quotas, and possible downtime on free
    plans.
-   Confirm that production records are stored only in the production
    database and are not overwritten by development seeds or migrations.

Deploy a controlled production trial only after local workflows and
critical tests pass. Do not enter real family transactions until
production security, backup, restore, and multi-device tests pass.

## 15. Definition of Done

The initial system is ready for family trial use when:

-   Users can log in with appropriate permissions.
-   Both business units can record sales separately.
-   Combined sales and collections are calculated correctly.
-   Purchases and inventory movements are traceable.
-   Tingi-tingi conversions work.
-   Food production and family consumption are tracked separately.
-   Partial payments are supported.
-   Internal consumption is classified correctly.
-   One shared cash pool is maintained.
-   Daily allocations and remaining working capital are recorded.
-   Remaining capital carries forward to the next day.
-   Core reports reconcile with transaction records.
-   Critical automated tests pass.
-   The application works on mobile, tablet, and desktop browsers.
-   Authorized family members can access the same production system
    from the karinderya and home over separate internet connections.
-   Saved changes appear on other connected devices without manual
    refresh.
-   Connection loss and reconnection are clearly handled without
    silently losing or duplicating transactions.
-   Production uses HTTPS and a private database connection.
-   Automated backups/exports and a tested restore procedure exist.
-   Setup, deployment, backup, restore, and user instructions are
    documented.

------------------------------------------------------------------------

## 16. First Task for Antigravity

**Do not generate the entire application in one step.**

Start with **Phase 0 and Phase 1 planning**:

1.  Inspect the workspace and report what already exists.
2.  Propose the folder structure for the React frontend and NestJS
    backend.
3.  Design the initial PostgreSQL ERD, paying particular attention to:
    -   Separate business-unit records.
    -   One shared cash account.
    -   Sales versus collections.
    -   Inventory movement history.
    -   Internal consumption.
    -   Daily cash closing and fund allocations.
    -   User permissions for real-time events.
4.  Propose the local-development and cloud-production architecture,
    including environment configuration and provider-neutral deployment
    requirements. Do not commit to a free provider until its current
    limits and data-retention terms have been checked.
5.  Identify any data-model or architecture conflicts with this plan.
6.  Implement Phase 0 and Phase 1 only after presenting the proposed
    structure and ERD.
7.  Run migrations and tests, then report the results.

**Important:** Preserve this plan as the project's source of truth. If a
requirement appears ambiguous, ask for clarification or leave it
configurable. Do not silently change the agreed financial rules.
