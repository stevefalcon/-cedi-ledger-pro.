# Cedi Ledger Pro v2.26.7

## v2.26.7 MTN MoMo reconciliation and category repair
- Adds a second, idempotent startup migration to repair legacy MTN MoMo classifications and recover known counterparties from the original statement account columns.
- Keeps ordinary MoMo transfers in the single MoMo wallet register; it does not convert incoming transfers into personal income or route investment-provider movements into Savings/Investments.
- Corrects legacy TradeLive transfers that were mislabelled as Airtime, repairs known family counterparty names, and stops assuming every MojoPay payment is a data bundle.
- Preserves amounts, transaction IDs, original statement text, fee rows, user-selected Family categories, and independent IC Wealth records.
- Adds regression coverage for legacy category migration, counterparty recovery, preservation of transaction identity, and migration idempotency.
- Advances the service-worker shell cache and importer asset revision so Android and browser clients fetch the repaired application code.

This repository contains the current Cedi Ledger Pro web and Android source (v2.26.7).

# Cedi Ledger Pro v2.26.6

## v2.26.6 MoMo source identity and production verification
- Distinguishes reused MTN MoMo F_ID values by source wallet, transaction type and statement time.
- Preserves the original zero-value source event in import diagnostics without posting it as cash.
- Adds automated Render production smoke checks for health, application assets and service-worker API isolation.
- Maintains one-wallet MoMo isolation and non-destructive historical-record migration safeguards.


## v2.26.6 security, import integrity, reporting and planning

- Adds recognition for the IC Wealth CSV transaction-history export, preserving separate identical trade executions with stable generated source-row references.

- Adds account-scoped MTN MoMo F_ID duplicate detection, statement-holder balance continuity across FROM-ACCT and TO-ACCT movements, and audit retention for zero-value source events that are not cash movements.
- Adds support for the older IC Wealth Account Portfolio / Transaction History statement layout, including Funds, Fixed Income, Equities, Cash, signed debit settlements, share trades, liquidity contributions, TradeLive funding and client payouts. Fixed-income holdings are kept in a separate portfolio; missing weighted-average cost is not fabricated.

- Adds selected-month performance summaries for Palm Oil and Coconut as separate ledgers, including revenue, inventory-based estimated profit, cost of goods sold, recorded payments against sales and customer receivables.
- Adds independently configurable planning reserve percentages for each business. Estimates apply only to positive estimated profit and are not statutory Ghana tax rates, tax calculations or tax advice.
- Adds an optional Gemini-powered monthly business review using separate Palm Oil and own-farm Coconut figures, with prior-month comparisons and explicit data-quality limitations. The review runs only after the user chooses it and the existing AI consent/backend checks pass.
- Adds deterministic regression tests for reporting periods, ledger separation and reserve calculations. No financial transaction records are migrated or rewritten.
- Strengthens stock controls with explicit expired-versus-expiring-soon labels, duplicate-barcode prevention and rejection of negative stock quantities or thresholds.
- Hardens statement imports for palm-oil customer receipts, supplier advances, production, borrowed-stock movements, container returns and coconut partial payments. Over-allocated supplier advances are rejected without changing either ledger; customer receipts are checked against the full outstanding balance before allocation.
- Replaces vulnerable spreadsheet and PDF parsers with locally served, locked SheetJS 0.20.3 and PDF.js 6.5.438 builds. PDF scripting and spreadsheet formula/embedded-HTML parsing are disabled.
- Limits file imports to 30 MB and PDFs to 250 pages, pins the OCR fallback version, and precaches local parser assets for offline imports.
- Restricts backend static delivery to an explicit asset allowlist, blocks private files and symlink escapes, validates AI request bodies by byte size, and applies an upstream timeout.
- Uses Capacitor 8.7.1, Node.js 22 and a committed npm lockfile. The enforced dependency audit currently reports zero known npm vulnerabilities.
- Corrects IC Wealth statement normalization: ICLF and TradeLive movements stay separate, share trades retain settlement evidence, the three asset-class snapshots are imported without a duplicate aggregate total, and reported holding values/ISINs are preserved for reconciliation.
- Adds a one-time, non-destructive migration that removes legacy MTN MoMo-created investment cash copies and detaches any remaining MoMo-to-investment links. Original MoMo transactions, independent IC Wealth/Databank statement entries, share trades, holdings and portfolio valuations are preserved.
- The same migration normalizes legacy MoMo investment/Forex category labels into MoMo-only activity, retains Forex as transaction context, and preserves genuine loan categories for Loans & Debts.


This repository contains the current Cedi Ledger Pro web and Android source (v2.26.6).

## Run locally or on a Node.js host

- Requires Node.js 22 or later.
- Install the exact audited dependency set with `npm ci`.
- Configure the Gemini backend using the environment variables in `.env.example`.
- Start the application with `npm start`.
- Run the backend checks with `npm test`.

The web application is served by `server.js` from an explicit allowlist of browser assets. Repository files, environment files, tests and configuration are not public. Spreadsheet and PDF parsers are installed from the audited lockfile and served locally. Keep API credentials on the server and never place them in browser code.

See `README.txt` for the detailed application guide and `README-AI-SETUP.md` for Gemini backend setup. This remains a local-first ledger. Optional encrypted cloud backup is available only after the user signs in to a separate cloud account and explicitly confirms an upload; it does not provide direct bank/MoMo API connectivity. The cloud encryption passphrase is separate from the cloud account password and cannot be reset by the app. Ledger records are not application-encrypted by default: account sign-in and the app PIN protect access to the interface but do not encrypt local storage. Enable active database encryption in Settings and keep its separate passphrase plus encrypted recovery file safe.

## v2.21 usability and notification improvements

- Global search across wallet transactions, accounts, customers, debts, suppliers and business sales.
- Dashboard quick actions for quick transactions, transfers, palm oil, coconut and imports.
- Persistent in-app notification centre for upcoming/overdue personal debt dates, aged customer balances, low stock, storage warnings and objectively invalid ledger values.
- Optional browser notifications, configurable alert categories, and an optional daily summary. Browser notifications are delivered while the app is active; background push requires a separately configured push service and is not claimed by this release.
- Light/dark display preference. Existing ledger records are retained; enhancements add notification preferences and alert history only.

Run `npm test` to execute the automated checks.


## Accounting integrity review

The Settings screen includes a read-only integrity review for transaction amount validity, wallet references, duplicate transaction IDs, palm-oil and coconut sale arithmetic, customer balances, supplier purchase balances, coconut harvest quantities, and local backup status. Findings are exported as JSON for follow-up. The review does not auto-correct or delete records. Reconcile all flagged items against original receipts, statements and physical stock counts.

The integrity review module is cached for offline use. Existing import workflows continue to stage extracted Excel, PDF/OCR, image/OCR and pasted records for user confirmation. Existing local and encrypted backup/restore controls remain in place.


## v2.22.2 reporting and import-review improvements

- Financial reports now provide separate Personal transactions CSV and Business operations CSV exports. Business export distinguishes palm-oil purchases, production, operating costs, sales, own-farm coconut harvests, farm costs and coconut sales.
- Reports and period statements support print-to-PDF using the device/browser print dialog. Choose Save as PDF where available.
- Import staging now displays an entry count, indicative mixed-entry total, entry-type counts and missing-date warnings before confirmation. The total is explicitly not presented as a cash balance.
- These are additive export and review features; existing financial records are not migrated or rewritten.


## v2.22.30 integrity improvements

- Palm fruit baskets, edible oil gallons, non-edible oil gallons and unclassified oil are reported as separate stock units; they are never added together.
- Personal and business dashboards share one reporting-period state.
- Customer balance questions support explicitly configured customer aliases and return ambiguity rather than guessing.
- Import duplicate checks remain review-only; no candidate is silently deleted.
- Backup restore uses the existing validation and recovery-copy flow; the new preflight helper reports record counts and does not mutate data.
- Run `npm test` to include the ledger-core regression cases.


## v2.22.30 balance-safety hardening

- Customer debt answers now withhold a definitive total whenever any matching sale has conflicting total, paid and saved-balance figures; the answer identifies the records requiring reconciliation instead of summing suspect balances.
- Palm stock checks now detect product-specific overselling (edible, non-edible or unclassified), not only an overall stock shortage.
- Duplicate candidate detection ignores empty/incomplete rows and recognises additional source transaction ID field names. It remains review-only.
- Reporting period selection rejects impossible month values.
- No existing transaction or ledger record is automatically changed.


## v2.22.30 business-ledger audit improvements

- The read-only integrity review now checks palm-oil sale arithmetic, payment-history totals, missing/invalid sale dates and negative values.
- Palm-oil stock review compares recorded fruit purchases with processing and edible/non-edible production with sales by product class.
- Coconut stock review compares recorded harvest quantities (less spoiled produce) with recorded sales and explicitly treats missing opening stock or harvest entries as possible explanations.
- Coconut sale calculations derive a missing paid or balance field from the other saved field instead of creating a false discrepancy.
- All findings are review prompts. No sales, harvests, production batches, payments or balances are changed automatically.


## v2.23.0 personal financial planning suite

- Added a dedicated Financial plan workspace with a personal-only safe-to-spend calculation. It excludes business wallets and reserves upcoming personal bills, subscriptions, debt repayments and planned savings before calculating the daily allowance.
- Added a historical budget builder based on the average of the three completed months before the selected month. Existing budgets are never overwritten; suggestions are staged for confirmation and can be reviewed in Budgets.
- Added separately managed weekly, monthly and yearly bill/subscription schedules, upcoming obligation visibility and mark-paid history. These schedules do not create wallet transactions; actual payments must still be recorded separately.
- Added a conservative 30-day personal cash forecast and an annual Money Wrapped summary with personal cash flow and separate palm-oil / own-farm coconut sales.
- New planning data is additive (`recurringPlans`). Existing financial records, account identities, customer balances, sales, production and import history are not migrated, rewritten or deleted.
- Personal budget progress excludes business transactions. Daily cash-up follows the selected Personal, Business or Both workspace; older cash-ups are labelled `Workspace not recorded (legacy)` rather than guessed.
- The planning module is precached for offline use and covered by deterministic calculation and integration regression tests.


## v2.24.0–v2.26.1 statement-import integrity

- MTN MoMo and IC Wealth statement imports retain valid source transactions before categorisation. Unknown categories remain reviewable instead of being dropped.
- Source transaction type, direction, F_ID, timestamp, counterparty, reference, balances and separately stated fees/levies are retained where supplied by the statement.
- Genuine loan disbursements and repayments may update Loans & Debts while the original MTN MoMo transaction remains in the MoMo register. No ordinary MoMo movement is copied, linked or synchronised into Personal Income, Expenses, Savings, Investments, Forex, Business or another mode. IC Wealth, Databank and other investment statements are independent sources and populate only their own investment registers; they are never automatically matched to or mirrored from MoMo. Forex is transaction context only.
- Investment movements are matched conservatively. Ambiguous matches and repayments without confirmed principal details remain flagged for review rather than being guessed.
- A public, non-sensitive `GET /api/health` endpoint reports service readiness and the deployed app version for production smoke checks. It exposes no credentials or financial records.
- The Node and Android workflows run the same automated ledger regression suite before building the APK.


## Optional encrypted cloud backup and recovery
- The app remains local-first; cloud backup is an explicit user action and never uploads automatically.
- Users can create/sign in to a separate cloud account, then choose to encrypt and upload a device ledger or download and restore an existing encrypted cloud revision.
- The cloud account password and ledger-encryption passphrase are separate. The encryption passphrase is required to decrypt the backup and cannot be reset by the app; keep it in a separate safe place.
- Every first upload and every replacement upload requires an explicit confirmation. Restoring an existing cloud ledger also requires confirmation.
- Cloud payloads are encrypted in the browser before upload; database row-level security restricts each account to its own ledger.
