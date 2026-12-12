CEDI LEDGER PRO v2.26.1 — GEMINI-ONLY AI BACKEND
=================================================

This release uses the Google Gemini Interactions API with Gemini 3.5 Flash-Lite. OpenAI and Claude are not called and there is no paid-provider fallback. The default model is gemini-3.5-flash-lite, selected to prioritise the Gemini API free tier where this model and free quota are available to the Google AI Studio project. Google can change eligibility, model availability and quotas; check https://ai.google.dev/gemini-api/docs/pricing before use.

SECURITY AND PRIVACY
-------------------
- GEMINI_API_KEY is read only by server.js from the server environment/.env. It is never sent to the browser.
- AI_GATE_TOKEN is a separate random backend access token. The user enters it in Settings; it is held only in page memory and cleared by refreshing/closing the app.
- The app requires explicit AI data-sharing consent. Disable consent to stop AI requests.
- The AI does not directly write to the ledger. Statement extraction stages entries for review; receipt reading opens a draft; coach and monthly review are read-only.
- The Gemini API free tier may use submitted content to improve Google products. Do not submit identifiable customer/financial information unless you accept Google's applicable terms. Anonymise names and references where possible. Never submit PINs, passwords, full card numbers or identity documents.
- The backend does not persist statement text or receipt images.

SETUP
-----
1. Deploy this Node.js 22+ service on a private HTTPS host. The same service serves the PWA and /api/ai endpoint.
2. Add GEMINI_API_KEY using your host's environment-variable/secret settings. Do not put it in index.html, GitHub, or chat.
3. Set GEMINI_MODEL to gemini-3.5-flash-lite (default). The backend calls the Gemini Interactions API and disables server-side interaction storage for submitted prompts.
4. Generate AI_GATE_TOKEN with at least 32 random characters and add it as a server secret. Never use your Gemini API key as this token.
5. Install the locked dependencies with npm ci, then start with npm start. In Cedi Ledger Pro > Settings > Gemini AI Assistant, leave backend URL blank when app and API share the same domain. Enter AI_GATE_TOKEN, review the data-sharing notice, enable consent and Test connection.
6. Do not configure OpenAI or Claude variables. This release ignores them.

FREE-TIER BEHAVIOUR
-------------------
- Uses the configured Gemini model only. No OpenAI or Claude fallback.
- On HTTP 429, the app reports that the Gemini quota/rate limit was reached. Wait for quota reset; do not retry in a tight loop.
- Free tier has limited model access and rate limits. It is not a guaranteed unlimited or production SLA.
- Google states free-tier content may be used to improve products. This matters for sensitive personal and business financial data.

APPROVAL WORKFLOW
-----------------
- MoMo/statement extraction remains staged in the import preview. Verify names, dates, amounts, fees, IDs and categories before confirming.
- Receipt extraction opens a draft form; inspect and save manually.
- Sika Coach and monthly review are read-only.

LIMITATIONS
-----------
- This archive contains backend source but is not deployed. A Node.js hosting service and a Gemini API key are still required for AI calls.
- Free-tier eligibility and quotas depend on Google's current terms, region, account and model. No promise of unlimited free use.
- The ledger remains local-first; only data explicitly sent for an AI task leaves the device.
- Automated regression tests and the Android APK build run in GitHub Actions. A physical-device acceptance test and live Gemini/production-host test still require the deployed service, its secrets and a real device.


v2.19.0: AI extraction retains structured business fields; supplier advances, palm operating costs and production, coconut cash sales and personal receivables have dedicated import paths. Identical staged records are deduplicated. Month-only dates are not guessed; set an exact date before saving. Review all staged entries.