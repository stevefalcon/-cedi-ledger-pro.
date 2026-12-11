CEDI LEDGER PRO — VERSION 2.22.16
================================

This package updates the full Cedi Ledger source with the accounting, inventory, import, data-integrity and reporting improvements listed below. It is a local-first Progressive Web App (PWA).

CURRENT RELEASE — 2.22.16
-------------------------
- MoMo statement imports preserve source balances and timestamps, detect incomplete extraction and flag gaps in the consecutive balance chain.
- Blue Penguin rows are excluded from every active ledger and retained only in a separate archive used to explain MoMo statement balances.
- Unknown AI classifications require review; investment transfers are not counted as ordinary income or expenses.
- IC Wealth imports distinguish fund movements, share executions, settlement status and dated holdings snapshots.
- Legacy October seed data cannot overwrite newer IC Wealth statement snapshots or duplicate already-imported fund activity.
- Notebook imports recognise cumulative customer-balance summaries, palm production batches, split processing costs, supplier deposits and advances.


WHAT CHANGED
------------
1. Financial accounting and business reports
   - Palm oil and coconut profit is now calculated using an inventory/COGS estimate rather than subtracting every purchase immediately.
   - Reports show revenue, cost of goods sold, estimated inventory, customer receivables, supplier/cost payables and wallet balances.
   - The report explicitly labels its financial-position view as a snapshot, not a formal audited balance sheet.
   - Export a multi-sheet Excel workbook containing transactions, palm purchases, production, palm sales, coconut harvests/sales, business costs, wallets, debts and summary metrics.

2. Palm oil operations
   - A fruit purchase separately records total value, supplier advance applied, cash actually paid and unpaid balance.
   - Applying an advance reduces the supplier's available prepayment balance; it is not treated as new cash paid.
   - Supplier balances can be settled in part or in full, with date, method and payment history.
   - Production batches validate that edible plus non-edible gallons equal total output and that recorded baskets processed do not exceed recorded fruit purchases.
   - Sales are checked against available edible/non-edible stock.
   - Empty-container returns cannot exceed the customer's outstanding container quantity.

3. Coconut operations
   - Harvests distinguish total nuts from spoiled/rejected/home-use nuts.
   - Coconut sales with recorded quantities are checked against usable harvest stock.
   - Customer statements show credit entries and payment history.
   - Part-payments continue to allocate to the oldest outstanding coconut credit first.
   - Farm costs can be paid down and their outstanding balances tracked.

4. Customer and supplier accounts
   - Palm oil and coconut customer balances are maintained separately.
   - Each newly recorded payment stores date, amount and payment method.
   - Supplier advances, applied advances, cash payments and outstanding supplier balances are separated.
   - Wallet posting remains optional to avoid double-counting a payment that is already present in an imported MoMo statement.

5. Personal finance and wallet controls
   - Added paired transfers between the user's own wallets. Transfers affect wallet balances but are excluded from income/expense totals.
   - Added an audit trail for key business entries, payments, transfers, imports, edits and deletions.
   - Audit trail can be exported as CSV.

6. Import and document extraction
   - Supports CSV, Excel, text PDFs, scanned PDFs and image files through browser-side text extraction/OCR.
   - Extracted text still goes through the staged review flow; OCR output must be checked before saving.
   - Existing MoMo transaction-ID duplicate protection and counterparty grouping remain available.
   - Excel report export and document readers load libraries from CDNs and therefore require an internet connection when first used.

7. Data reliability and security
   - New accounts start with empty records. Sample business and bundled MoMo statement records are no longer silently inserted on first launch. The optional manual business-record loader remains available in Settings.
   - A secondary IndexedDB copy is maintained for recovery if the main localStorage record is missing or unavailable.
   - Restore and reset actions download a backup before replacing or clearing records.
   - New app PINs use salted PBKDF2; existing legacy PIN hashes remain verifiable so an existing PIN should continue to work.
   - Email is described as a local account label unless Google sign-in is actually configured.
   - Optional active-ledger encryption is available using AES-256-GCM, with a separate passphrase and encrypted localStorage + IndexedDB copies. It must be explicitly enabled; app PINs remain interface locks.

8. Financial-position calculation correction
   - Net-worth snapshot now includes estimated palm oil and coconut inventory as assets.
   - It includes outstanding supplier purchase balances and unpaid coconut farm costs as liabilities, in addition to palm oil costs and personal loans.
   - Customer receivables use the recorded balance, with a calculated fallback for older entries.

9. PWA / mobile
   - Updated service-worker cache version and added an app icon for installation on Android.

IMPORTANT ACCOUNTING NOTES
--------------------------
- Profit and inventory figures are management estimates, not audited financial statements.
- For palm oil, exact cost allocation is best when the user records baskets processed in every production batch. If batch basket usage is missing, the estimate assumes purchased fruit was consumed and spreads its cost across recorded gallons produced.
- For coconut sales that have no quantity recorded, the app conservatively expenses all recorded farm costs instead of inventing a stock valuation. Add sale quantities and harvest records for better unit-cost and inventory estimates.
- The app cannot infer missing historical dates, quantities, payments or stock movements. Review migrated/old records and correct them where needed.

DATA AND DEPLOYMENT
-------------------
- Records remain in the browser/device. There is no cloud sync or automatic MoMo/bank connection.
- Browser storage is tied to the website origin. If you move from one website address/domain to another, export a JSON backup from the old app and restore it in the new app. Do not clear the old site's data before exporting.
- To update an existing deployment on the same origin, back up first, then replace the deployed index.html, manifest.webmanifest and sw.js with the files in this package. Do not clear browser storage. Reload the app and allow the service worker to update.
- For Android installation, host the folder over HTTPS, open it in Chrome, then choose Install app / Add to Home screen.

LIMITATIONS NOT IMPLEMENTED IN THIS STATIC PACKAGE
--------------------------------------------------
- Cloud sync, server-side authentication, multi-user collaboration across devices, automatic MoMo/bank API connections and native APK packaging require a backend/provider credentials and are not included.
- Active financial data is encrypted at rest only after the owner enables Settings > Security & display > Encrypt active financial database. Until then, the ledger remains plaintext in browser storage. Even when enabled, data is decrypted in memory while unlocked; account metadata and separate PIN/staff/TOTP settings are not encrypted by this feature.
- Gemini receipt/AI features send the selected content to Google's API when the user invokes them. The Gemini API key is held in page memory for the current session only and must be re-entered after refresh.
- OCR and Excel/PDF extraction use third-party CDN libraries and require internet access for initial loading.

TESTING
-------
- JavaScript syntax validation: passed.
- Version 1.6 financial-position logic updated and reviewed for inventory assets, supplier payables and coconut cost payables.
- Automatic legacy sample/MoMo importer is now guarded and cannot silently add bundled records.
- Focused accounting tests: passed for palm revenue, COGS estimate, profit and receivables using the supplied example ledger figures.
- PBKDF2 PIN creation and verification tests: passed.
- Full end-to-end testing on the live Remix deployment and the user's Samsung device has not been performed. Test imports, backup/restore and business workflows with a backup copy before relying on the app for official accounts.


CEDI LEDGER PRO v1.7.0 — IMPLEMENTATION UPDATE

- Unified customer receipt allocation now covers both palm oil and coconut sales, oldest open invoice first.
- Each receipt allocation is written to the affected sale's payment history with date, amount and payment method.
- Optional wallet posting is performed once for the total allocated receipt; choose no wallet when the receipt is already present in MoMo or another account.
- Customer receipt actions create an audit-trail entry.
- Smart imports now deduplicate transaction IDs within the same uploaded/pasted batch as well as against previously imported transactions.
- Final import confirmation revalidates dates, amounts, quantities and duplicate IDs to reduce accidental bad imports.
- Backup restore checks for the core ledger structure before replacing current records.
- Service-worker cache version and application title updated to v1.7.0.

IMPORTANT LIMITATIONS
- This remains a local-first app; data is stored on the device/browser. It is not yet a hosted multi-device service.
- OCR and spreadsheet/PDF reading depend on external JavaScript libraries loaded from CDNs and may require an internet connection.
- OCR output must be reviewed before import; scanned statements can be misread.
- Financial profit and inventory estimates depend on complete, accurate quantities and cost records.


CEDI LEDGER PRO v1.8.0 — STORAGE RELIABILITY UPDATE

- IndexedDB recovery-vault writes are now serialized through a single promise queue. This prevents overlapping saves from completing out of order and allowing an older snapshot to overwrite a newer recovery copy.
- Storage metadata now distinguishes save attempts, successful local saves, IndexedDB availability and IndexedDB failures.
- Repeated storage warnings are throttled to avoid flooding the screen.
- Service-worker cache and application title updated to v1.8.0.


CEDI LEDGER PRO v1.9.0 — CUSTOMER RECEIPT AND IMPORT VALIDATION UPDATE
====================================================================

IMPLEMENTED IN THIS PASS
------------------------
1. Shared business customer receipt allocator
   - Palm oil and coconut receipts now use one common allocation routine.
   - General customer receipts are allocated oldest outstanding sale first.
   - A receipt entered against a particular sale is applied only to that sale.
   - The routine refuses amounts greater than the selected customer's outstanding balance.
   - Every allocation updates the sale's paid amount, remaining balance and payment history.
   - Wallet posting is optional. If no wallet is selected, the business debt is settled without adding a second wallet income entry; this supports payments already imported from MoMo.
   - A single audit entry records the allocation and whether a wallet entry was created.

2. Import confirmation validation
   - Dates must be real calendar dates in YYYY-MM-DD form, not just strings matching a date pattern.
   - Amounts and quantities must be finite and non-negative.
   - Coconut harvest spoilage/use cannot exceed the harvest quantity.
   - Container movements must use whole-number quantities.
   - Palm sales require a customer, positive quantity and value, and a valid paid amount.
   - Palm purchases require a supplier, positive basket quantity and value, and a valid cash-paid amount.
   - Coconut credit and payment rows require a customer; imported coconut payments cannot exceed the currently outstanding customer balance.
   - Imported palm sale payments now include an initial payment-history entry. A sale is treated as unpaid unless its accompanying payment/container note explicitly says it was paid; payment text is parsed when present. The sale is not automatically posted to a wallet, avoiding duplicate cash when the MoMo transaction is imported separately.
   - Imported palm fruit purchases are conservatively recorded as unpaid until a payment is separately confirmed; a matching MoMo expense can be imported into the wallet ledger.
   - Imported customer debt payments update the customer balance but do not default to a wallet, avoiding double-counting a receipt already present in a statement.

3. PWA update
   - Application title and service-worker cache updated to v1.9.0 so browsers can identify the new app shell.

TESTS RUN IN THIS PASS
----------------------
- Inline JavaScript syntax validation with Node.js: passed.
- Focused customer-receipt tests: passed for oldest-first allocation, overpayment rejection, selected-sale targeting, and optional wallet posting.
- ZIP archive integrity check: passed.

KNOWN LIMITATIONS / NEXT WORK
-----------------------------
- The app remains local-first. There is no cloud sync, backend authentication, cross-device collaboration or automatic MoMo/bank API connection.
- A complete browser-based end-to-end test on the user's Samsung phone has not yet been performed.
- Financial reports are management estimates and depend on complete, correctly entered quantities, costs and dates. They are not audited financial statements.
- OCR and spreadsheet/PDF parsing must be reviewed by the user before import; scanned statements can be misread.
- The next implementation passes should focus on MoMo-to-sale reconciliation, supplier/customer statement accuracy, accounting-period reports, stronger local data protection and full mobile workflow testing.

DEPLOYMENT / DATA SAFETY
------------------------
- This ZIP is a standalone source package. No live website has been deployed or modified.
- Keep an exported JSON backup of the ledger before restoring or replacing any existing app data.
- Browser storage is origin-specific. When the app is eventually hosted at a new website address, restore the exported JSON backup into that new origin; do not assume the browser will carry records across domains.


CEDI LEDGER PRO v2.0.0 — PERIOD REPORTING AND SUPPLIER STATEMENTS
=================================================================

IMPLEMENTED IN THIS PASS
------------------------
1. Period-based business income statements
   - Palm oil and coconut statements now calculate opening inventory + period purchases / farm and operating costs - closing inventory to estimate cost of goods sold.
   - Reports show revenue, opening inventory, period costs, closing inventory, estimated COGS and estimated profit for the selected period.
   - This avoids treating all fruit purchases or all farm costs as an immediate expense when inventory remains unsold.

2. Cash-flow classification
   - Operating cash flow excludes internal transfers, loan proceeds, debt repayments and savings / investment movements.
   - Financing and investing movements are shown separately.

3. Supplier statements
   - Supplier account view now shows advance deposits, advances applied to purchases, available prepayment, purchase invoices, cash paid, subsequent payments and outstanding balances.
   - Applying a supplier advance is distinguished from making a new cash payment.

4. Safer MoMo duplicate suggestions
   - Potential duplicate income suggestions now require matching amount, close dates and at least partial counterparty-name overlap.
   - This reduces false matches compared with amount-and-date-only matching. Suggestions still require human review; the app does not automatically delete transactions.

TESTS RUN IN THIS PASS
----------------------
- Inline JavaScript syntax validation: passed.
- Focused palm oil period P&L test: passed (GH₵700 revenue, GH₵440 estimated COGS, GH₵260 estimated profit).
- Focused coconut period P&L test: passed (GH₵200 revenue, GH₵80 estimated COGS, GH₵120 estimated profit).
- Full browser/device workflow testing remains pending.

ACCOUNTING LIMITATION
--------------------
- Period profit depends on accurate dated inventory, production, harvest, sale quantities and cost records. If historical quantities or dates are missing, the result remains an estimate. This is a management report, not an audited or tax-certified statement.


CEDI LEDGER PRO v2.1.0 — WALLET RECONCILIATION AND CUSTOMER STATEMENTS
======================================================================

IMPLEMENTED IN THIS PASS
------------------------
1. Per-wallet MoMo reconciliation
   - Personal MoMo and Business MoMo balances are reconciled independently.
   - The app balance is compared with the closing balance entered from that wallet's statement.
   - Each reconciliation is stored against the wallet and included in the audit trail.

2. Customer statement correction
   - Statements calculate outstanding balances using the recorded balance or a fallback of sale total less paid.
   - Payment history entries appear as dated statement lines.
   - Older payments missing a payment-history row are represented as an earlier payment with method/date limitations clearly identified.
   - Statements show total sales, total received, outstanding balance and a running balance.

TESTING
-------
- JavaScript syntax validation: passed.
- Per-wallet reconciliation input validation and audit logging reviewed.
- Customer statement calculations reviewed for legacy missing-balance and missing-payment-history records.
- Full end-to-end browser and Android testing remains pending.


CEDI LEDGER PRO v2.2.0 — LEGACY CUSTOMER BALANCE COMPATIBILITY
=============================================================

IMPLEMENTED IN THIS PASS
------------------------
- Added one shared outstanding-balance calculation for customer sales.
- Older palm oil and coconut sales that have a total and paid amount but no stored balance are now included in the customer book and unified receipt allocator.
- Customer statements calculate legacy paid amounts and balances consistently.
- Legacy unpaid invoices are included in customer invoices and receipt prompts.
- Coconut credit history no longer incorrectly labels a legacy unpaid entry as paid merely because its balance field is missing.
- Customer receipts continue to allocate oldest outstanding sale first and preserve optional wallet posting.

TESTING
-------
- JavaScript syntax validation: passed.
- Legacy missing-balance calculation tests: passed.
- Legacy customer aggregation and FIFO receipt allocation tests: passed.
- Existing customer statement, import, reconciliation and ZIP checks rerun where applicable.

LIMITATIONS
-----------
- This update does not encrypt the local database. PIN protection remains a local access control, not encryption at rest.
- Live website deployment and physical Android testing remain pending.


CEDI LEDGER PRO v2.5.0 — PASSWORD-ENCRYPTED BACKUP
=================================================

IMPLEMENTED IN THIS PASS
------------------------
1. Password-encrypted backup export
   - Added a separate encrypted backup option alongside the existing portable JSON backup.
   - Uses AES-256-GCM authenticated encryption.
   - Derives the encryption key with PBKDF2-HMAC-SHA-256, a random 16-byte salt and 310,000 iterations.
   - Uses a fresh random 12-byte IV for each backup.
   - Excludes the Gemini API key from exported backups.

2. Encrypted backup restore
   - Accepts the .cedi encrypted backup file through Settings and the universal import screen.
   - Requests the backup password before decrypting.
   - Rejects incorrect passwords, altered ciphertext and unsupported backup envelopes.
   - Downloads an encrypted recovery copy of the current ledger using the same password before replacing it.

3. User guidance
   - Explains that losing the backup password makes the encrypted backup unrecoverable.
   - Clearly distinguishes encrypted backup files from live browser storage.

TESTS RUN IN THIS PASS
----------------------
- Inline JavaScript syntax validation: passed.
- Web Crypto AES-GCM round-trip test: passed.
- Wrong-password rejection test: passed.
- Confirmed that the Gemini API key is excluded from the encrypted backup payload.
- Confirmed restored transaction data matches the original test ledger.
- ZIP archive integrity check: passed.

SECURITY LIMITATION
-------------------
- This feature encrypts exported backup files only. It does NOT encrypt the active localStorage or IndexedDB ledger database at rest. The app PIN remains an interface lock, not database encryption. Full at-rest encryption requires a separate migration and unlock design, which is not included in this release.
- The encrypted backup feature requires a secure browser context (HTTPS or localhost) with Web Crypto support.
- Keep the password separate from the backup file. There is no password recovery mechanism.

DEPLOYMENT
----------
- This is a standalone development package. No live website was deployed or modified.
- The service-worker cache name was updated to v2.5.0.
- Full browser interaction, physical Android testing and end-to-end backup restore testing remain outstanding.


VERSION 2.5.0 — SESSION-ONLY AI KEY + STRONGER PIN HASHING
- Gemini API keys are no longer persisted in the ledger or included in restored data. They remain in page memory for the current session and must be re-entered after refresh/closing.
- Legacy stored API keys are removed from the profile during normalization.
- New app/till/staff PIN hashes use PBKDF2-SHA-256 with 310,000 iterations and a fresh 16-byte salt.
- New PIN creation fails closed if Web Crypto is unavailable; it no longer creates a weak custom hash fallback. Existing legacy PIN formats remain verifiable for compatibility.
- The live ledger database is still not encrypted at rest. This release does not claim otherwise.


VERSION 2.5.0 — MoMo customer receipt reconciliation
===================================================

- Added a review queue for imported MoMo statement credits that appear to match an open palm-oil or coconut customer balance.
- Matching is a suggestion, not an automatic posting. The user must select the customer and approve the match.
- Approval allocates the statement credit against the customer's oldest open invoices and records an auditable reconciliation link on the imported statement transaction.
- The original statement transaction remains the only wallet-income entry. The reconciliation action deliberately does not create a second wallet transaction.
- Candidates are restricted to statement income entries with a recognizable MoMo counterparty and an amount no greater than the customer's current outstanding balance. Ambiguous or unmatched entries remain untouched.
- This is a code-level implementation. It still requires real statement samples and browser/device testing before operational use.

SECURITY STATUS
---------------
The encrypted backup feature protects exported .cedi files. It does not encrypt the active local financial database at rest. Do not treat the app PIN as database encryption. Active-database encryption remains a separate migration project.

VERSION 2.6.0 — SUPPLIER ACCOUNT RECONCILIATION
------------------------------------------------
- Supplier statements distinguish advance deposits, advance applications, available prepayments and unpaid purchase balances.
- Statements flag older purchase advance applications that have no matching application-history entry, rather than silently treating incomplete history as reconciled.
- Standard purchase entry records the initial cash payment in the purchase payment history.
- Quick-entry fruit purchases now create a linked advance-application record and an auditable purchase record when an advance is consumed.
- Quick-entry cash payments are validated against the purchase value remaining after the advance is applied.
- Service-worker cache and application version were updated to 2.6.0.

LIMITATION
----------
This release improves stock reconciliation and quantity validation. It does not encrypt the active local financial database at rest, and it has not been tested on a physical Samsung device or deployed to a live website.


VERSION 2.7.0 — STOCK RECONCILIATION
- Added a palm-oil and coconut stock reconciliation/valuation panel to each business workspace.
- Displays raw palm fruit baskets, edible and non-edible gallons, coconut harvested/spoiled/sold/available quantities, and estimated stock values.
- Displays the estimated average unit cost and explains the assumptions behind the valuation.
- Coconut harvest and sales quantities now require whole nuts; harvest spoilage/home-use quantities cannot be negative.
- This release does not add active database encryption. The live browser ledger remains unencrypted at rest; password-encrypted backup files remain a separate protection feature.


VERSION 2.8.0 — AUTHENTICATION HARDENING
- Account password hashing now fails closed when Web Crypto is unavailable; it no longer falls back to a fast unsalted/weak SHA-256 construction.
- App PIN sign-in now applies a session-persisted progressive delay after repeated incorrect PIN attempts: the first pause begins after five failures and increases on repeated groups of failures, up to five minutes.
- Successful sign-in clears the failed-attempt counter. The delay is scoped to the active account and browser tab session.
- This is authentication hardening only. It does NOT encrypt the active financial database at rest. Local browser storage remains readable to someone with access to the browser profile/device, and the app PIN is not a database encryption key.
- This release has passed source-level syntax and package checks; full browser, Android-device, account recovery and lockout usability tests remain outstanding.


VERSION 2.9.0 — OPTIONAL ACTIVE DATABASE ENCRYPTION
==================================================
1. Added opt-in encryption for the active financial ledger using AES-256-GCM.
2. The encryption key is derived from a separate user passphrase using PBKDF2-HMAC-SHA-256 with 310,000 iterations and a random 16-byte salt. Each save uses a fresh random 12-byte AES-GCM IV.
3. When enabled, both the account's localStorage ledger record and its IndexedDB recovery mirror are written as authenticated ciphertext. The passphrase-derived CryptoKey remains in page memory only and must be entered again after reload/sign-in.
4. Enabling encryption downloads an encrypted recovery backup first, then migrates and verifies both local storage copies. If both encrypted copies cannot be verified, the migration attempts to restore the previous plaintext copies and reports failure.
5. On later sign-in, the app presents a separate ledger-unlock screen before loading financial records. If the primary localStorage copy is absent but the IndexedDB copy is encrypted, the unlock flow can restore from that copy.
6. Storage verification checks that both copies remain encrypted when encryption is enabled.

SECURITY LIMITATIONS AND OPERATING NOTES
----------------------------------------
- Encryption is optional and must be enabled from Settings > Security & display. Existing users remain on the prior storage format until they explicitly enable it.
- The encryption passphrase is not the account sign-in password or app PIN. There is no passphrase reset or server-side recovery. If the passphrase is lost, the encrypted ledger cannot be decrypted; keep the downloaded .cedi recovery file and passphrase separately.
- The normal JSON backup/export is unencrypted. Use the password-encrypted .cedi backup for confidential off-device copies.
- The app must run in a secure browser context (normally HTTPS) with Web Crypto and IndexedDB support. If secure cryptography or storage is unavailable, encryption setup fails.
- The ledger is decrypted in browser memory while the app is unlocked. Encryption at rest does not protect against a compromised browser/device, malicious extensions, injected scripts, or someone using the already-unlocked app.
- Account sign-in metadata and separate PIN/staff/TOTP settings are not part of the encrypted ledger payload. There is no cloud sync, server-side authentication, or remote recovery.
- The migration and cryptographic routines have been code-level checked; real-browser and Android-device testing is still required before treating this as a production deployment.


VERSION 2.9.0 VERIFICATION
--------------------------
- JavaScript syntax validation: passed with Node.js.
- AES-GCM encryption/decryption round trip: passed using the implemented local-vault functions.
- Wrong-passphrase rejection: passed.
- Ciphertext tampering rejection (AES-GCM authentication): passed.
- Fresh IV generation per save: passed.
- Source archive integrity: verified after packaging.
- Browser launch smoke test: pending; physical Samsung Android testing and live deployment have not been performed.


VERSION 2.10.0 — ENCRYPTED RECOVERY RESILIENCE
================================================
- Improved encrypted-ledger startup recovery: when the primary localStorage ciphertext cannot be decrypted, the unlock screen now attempts the secondary IndexedDB encrypted recovery copy using the same passphrase.
- If the secondary encrypted copy opens successfully, it is restored as the primary local record before normal startup continues. The app warns the user to check storage and create a fresh encrypted backup.
- If both copies fail authentication/decryption, the app does not silently create a blank ledger or overwrite either encrypted copy. The unlock attempt fails and the encrypted records remain untouched.
- Updated application version and service-worker cache identifier to 2.10.0.

VERSION 2.10.0 VERIFICATION
---------------------------
- JavaScript syntax validation: pending in this release pass.
- Recovery fallback path: source-level control-flow checks performed; full IndexedDB/browser fault-injection test remains outstanding.
- Physical Android testing and live deployment: not performed.


VERSION 2.11.0 — EXPANDED MANAGEMENT REPORT WORKBOOK
----------------------------------------------------
- Expanded the full Excel export with an Income Statement for the selected reporting period.
- Added a Cash Flow sheet with operating receipts/payments, listed financing and investing movements, and period transaction detail.
- Added a Financial Position management snapshot using the all-workspace net-worth calculation.
- Added customer receivables detail with ageing buckets (0–30, 31–60, 61–90 and over 90 days). Personal receivables without a recorded date are explicitly labelled Date missing.
- Added supplier and operating-cost payables with ageing buckets.
- Added inventory valuation notes and a supplier-advance activity schedule.
- Existing source sheets (transactions, palm purchases/production/sales, coconut harvest/sales, costs, wallets, debts and summary) remain in the workbook.
- Updated application version and service-worker cache identifier to 2.11.0.

ACCOUNTING / REPORTING LIMITATIONS
----------------------------------
- The workbook is a management report, not audited financial statements or a tax return.
- Receivable and payable ageing is based on the recorded transaction date, not contractual due dates. Missing dates are shown as Date missing rather than estimated.
- Cash flow uses wallet transactions actually recorded in the selected period. Business sales or expenses not posted to a wallet are not automatically added to cash flow.
- Income statement values use the app's existing estimated inventory/COGS methods; review quantity and cost completeness before relying on them.

VERSION 2.11.0 VERIFICATION
---------------------------
- JavaScript syntax validation: passed for inline application scripts and service worker.
- Static release checks confirmed all seven added workbook schedules and the 2.11.0 version/cache identifiers.
- Full XLSX generation with live browser/CDN execution and real user data has not been end-to-end tested; verify the exported workbook against a test backup before official reporting.


VERSION 2.12.0 — REPORT AUDITABILITY
- Added Customer Payments worksheet with per-sale payment history and explicit legacy-record labels.
- Added Supplier Payments worksheet with purchase references and payment methods.
- Added Category Summary for the selected reporting period.
- Added Audit Trail export and Customer Reconciliation export for recorded customer-receipt allocations.
- These schedules export recorded source data; missing dates or methods remain labelled as missing/unspecified.
- Workbook schedules are management reports and are not audited financial statements.


VERSION 2.13.0 — DATA QUALITY REVIEW SCHEDULE
--------------------------------------------
- The full Excel workbook adds a Data Quality Checks worksheet.
- Review-only checks flag missing sale/purchase/cost/transaction dates, missing customer or supplier names, invalid or negative values, sale and purchase arithmetic differences, payment-history differences, unavailable wallet references, and supplier advance applications without purchase references.
- The checks do not modify, delete, allocate or automatically correct financial records.
- Items are prompts for source-document review; legacy data may legitimately lack historical detail.
- If no obvious structural issues are detected, the worksheet says so while clarifying that this is not an audit.
- Version and service-worker cache updated to 2.13.0.

SECURITY NOTE
-------------
The encryption passphrase previously shared in chat is not embedded in this application, source code, or release package. Use a new, unique passphrase that is not shared in conversations.


VERSION 2.14.0 — SUPPLIER ADVANCE RECONCILIATION
------------------------------------------------
- Added a Supplier Advance Recon worksheet to the full Excel export.
- The schedule displays supplier advance deposits, separately logged applications, net logged activity, the supplier master available balance, advances recorded on purchases, and applications not separately logged.
- Added review-only data-quality checks for advance applications referencing missing purchase IDs and for differences between purchase-level advance usage and the separate supplier advance activity log.
- The report does not assume an opening supplier balance, automatically adjust supplier balances, or treat missing historical application entries as proof of an incorrect balance.
- Version and service-worker cache updated to 2.14.0.

VERSION 2.14.0 VERIFICATION
--------------------------
- Inline JavaScript syntax validation: pending in release notes; run Node.js syntax check before use.
- Supplier advance reconciliation schedule and review checks: source-level checks performed.
- Full browser XLSX export, live-data reconciliation, and Android device testing: not performed.


VERSION 2.15.0 — BUSINESS UNIT COSTING
-------------------------------------
- Added a Palm Batch Costing worksheet to the full Excel export. Recorded palm fruit purchase cost is allocated using weighted-average cost per basket; shared palm operating costs are allocated by batch basket usage, or by output gallons when basket usage is absent.
- The batch schedule includes edible and non-edible output, estimated fruit cost, allocated operating cost, total estimated batch cost and estimated cost per gallon. It clearly identifies missing dates, missing basket usage and missing purchase quantities.
- Added a Coconut Unit Economics worksheet with harvest, unusable quantity, usable nuts, recorded farm costs, estimated cost per nut, sales volume, average selling price, estimated cost of sales, estimated contribution and closing stock value.
- Both schedules are estimates based on available records. They do not claim direct invoice-to-batch matching, and they do not alter source ledger records.
- Updated application version and service-worker cache to 2.15.0.

VERSION 2.15.0 VERIFICATION
--------------------------
- Run inline JavaScript syntax validation before use.
- Workbook schedules use recorded purchase, production, harvest, sale and cost arrays.
- Browser execution of the XLSX export, reconciliation against live ledger data, and Android device testing remain outstanding.


VERSION 2.16.0 — TWELVE-MONTH BUSINESS PERFORMANCE TRENDS
-------------------------------------------------------
- Added a Monthly Trends worksheet to the full Excel workbook covering the last 12 calendar months ending in the current reporting month.
- Separately reports recorded wallet income and expenses (excluding internal transfers), palm oil sales, palm fruit purchases, palm operating costs, palm production gallons, coconut sales, coconut farm costs and coconut harvest quantities.
- Adds a 12-month total row and counts source records with missing or invalid dates.
- Keeps wallet cash movements separate from business sales and costs. Sales can include credit sales; costs and purchases can be unpaid. The schedule deliberately does not present their simple difference as profit.
- Records outside the 12-month window are excluded. Missing dates are not inferred or fabricated.
- Updated application version and service-worker cache identifier to 2.16.0.

VERSION 2.16.0 VERIFICATION
---------------------------
- Inline JavaScript syntax validation and service-worker syntax validation: run before release.
- Monthly trend aggregation is tested with synthetic month-boundary, missing-date, wallet-transfer exclusion, and business-sales/cost records.
- Full browser XLSX export, comparison with a real ledger, and Samsung Android testing remain outstanding.


VERSION 2.17.0 — OPENAI AI BACKEND AND APPROVAL-FIRST AUTOMATION
------------------------------------------------------------------
- Replaced direct browser-to-Gemini requests with a same-origin Node.js backend that calls the OpenAI Responses API.
- OpenAI API credentials are read only from the backend environment variable OPENAI_API_KEY. They are not stored in the browser, PWA source, backups or app settings.
- Added a separate backend access token. The user enters this token in Settings; it is held in page memory only and must be entered again after reload.
- Added an explicit AI data-sharing consent setting. AI requests are blocked until consent is enabled.
- Statement parsing produces staged import rows for user review; the AI does not write directly to the ledger. Receipt extraction opens a draft for manual review. Coach and monthly review are read-only.
- Added an allowlisted backend task interface, request size limits, same-origin checks, per-IP rate limiting, token validation and receipt image MIME validation.
- Added README-AI-SETUP.md, .env.example, server.js, package.json and backend tests.

VERSION 2.17.0 VERIFICATION
---------------------------
- Inline application JavaScript syntax validation: passed.
- Backend JavaScript syntax validation: passed.
- Backend tests: passed for health/ping, server-side OpenAI credential use, Responses API request, invalid access token, task allowlist, input-size limit and receipt MIME validation.
- Frontend source scan: no OpenAI API key, bearer secret or direct Gemini API endpoint in the browser bundle.
- ZIP archive integrity: passed.
- Live OpenAI call, cloud deployment, browser workflow, XLSX execution and Samsung Android testing remain outstanding.

IMPORTANT
---------
The package is not deployed. A hosting service that supports Node.js 20+, your own OpenAI Platform API key, and a separate random AI_GATE_TOKEN are required. ChatGPT subscription access does not include API usage; API billing is separate. Do not put OPENAI_API_KEY in the app or upload .env to a public repository. See README-AI-SETUP.md.


VERSION 2.19.0 — GEMINI-ONLY FREE-TIER CONFIGURATION
---------------------------------------------------
- Replaced the OpenAI Responses API backend with Google Gemini generateContent API.
- Default model: gemini-2.5-flash-lite; free-tier use is prioritised, subject to Google quotas and availability.
- Gemini API key is server-side only; no OpenAI or Claude fallback is active.
- Added explicit warning that free-tier submitted content may be used by Google to improve products.
- AI extraction remains approval-first; no direct ledger writes.
- Automated backend tests updated for Gemini text and image requests.


v2.19.0: AI extraction retains structured business fields; supplier advances, palm operating costs and production, coconut cash sales and personal receivables have dedicated import paths. Identical staged records are deduplicated. Month-only dates are not guessed; set an exact date before saving. Review all staged entries.