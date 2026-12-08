# Neufin Instant Quote

A working prototype for the Neufin Product Engineer case study.

**Live demo:** https://neufin-instant-quote.vercel.app · try consumer number `TPM-HT-100231`, OTP `123456` ·
admin at [/admin](https://neufin-instant-quote.vercel.app/admin)

An energy manager at a Tata Power Mumbai HT-I industrial site shares **verified electricity credentials** through a consented
India Energy Stack (IES) flow, gets an **indicative savings estimate** from their consumption history, and submits a
**request to proceed** with a Neufin plan. That request is the **energy transaction** this MVP counts.

> **Prototype notice.** IES is mocked. All consumer records, credentials and consumption data are synthetic.
> The 12-month Meter Digest payload is a mock assumption, not guaranteed production IES data. Quotes are indicative.

![Architecture](docs/architecture.png)

## Run it

You need Node 20+ and Docker (or any local Postgres).

```bash
npm install
cp .env.example .env          # then set MOCK_IES_ISSUER_SEED (see the file)
docker compose up -d          # starts Postgres on localhost:5432
npm run db:setup              # creates the 6 tables
npm run dev                   # http://localhost:3000
npm test                      # 16 unit tests (quote math, eligibility, credential checks)
```

Admin page: http://localhost:3000/admin

### Deploy with Neon + Vercel

1. **Neon:** create a project at neon.tech. Dashboard → **Connect** → turn on **Connection pooling** → copy the
   connection string (host contains `-pooler`, ends with `?sslmode=require`).
2. **Create the tables on Neon:** put that string in `.env` as `DATABASE_URL`, then run `npm run db:setup`.
   It prints the host it is using, so you can confirm it's Neon.
3. **Vercel:** import the GitHub repo → Environment Variables:
   - `DATABASE_URL` = the Neon pooled connection string
   - `MOCK_IES_ISSUER_SEED` = a fresh value from `openssl rand -hex 32` (the app refuses to start without one)
4. Deploy, then open the link and run through demo site `TPM-HT-100231` (OTP `123456`).

To start fresh before a demo, run `npm run db:setup` again (it drops and recreates the tables).

### Demo sites (mock Tata Power registry)

The mock OTP is **123456**.

| Consumer number | What happens |
| --- | --- |
| `TPM-HT-100231` | Eligible HT-I factory, full flow |
| `TPM-HT-100458` | Eligible, larger site |
| `TPM-HT-100903` | Eligible, smaller site (800 kVA) |
| `TPM-HT-100772` | Verified, but uses ~8,250 kWh/month, below the plan's 10,000-unit minimum |
| `TPM-HT-200115` | HT-II hotel; out of MVP scope, stopped at step 1 |

## The flow

| Screen | User clicks | Backend does | API |
| --- | --- | --- | --- |
| 1. Check your site | Continue (once to send the code, once to enter it) | Registry lookup, mock OTP ownership check, HT-I scope check, saves the site | `POST /api/lookup`, `POST /api/verify-otp` |
| 2. Share your data | Allow / Deny | Saves consent (scope, purpose, 30-day expiry). On Allow, the mock wallet presents two signed credentials | `POST /api/consents` |
| 3. Verify data | See my quote | Nothing runs until the click. Then: verifies every credential, requires exactly 12 months, stores the usage, checks plan eligibility, **calculates and saves the quote** | `POST /api/credentials/verify` |
| 4. Savings | Proceed with this plan | Shows the saved quote; creates **one** procurement request (the energy transaction) | `POST /api/transactions` |
| 5. Done | Nothing required (a "Send again" button tests a retry; "Start a new quote" resets) | Same reference on retry, double click or page refresh; still one transaction. The flow is kept in `sessionStorage`, so a refresh reopens the same screen | `POST /api/transactions` |
| Admin | Open a request, Revoke | Live counts from the database. Clicking a request opens its quote, consent, credentials and site. Revoking blocks later credential checks and new quotes | `GET /api/admin/metrics`, `GET /api/admin/transactions/:reference`, `POST /api/admin/consents/:id/revoke` |

## How the code is organised

```
db/schema.sql                      6 tables + the uniqueness rules
src/lib/config.ts                  every rate and assumption, with sources
src/lib/ies-adapter.ts             the ONLY door to IES (today: the mock)
src/lib/mock-ies/fixtures.ts       synthetic "utility records" for 5 sites
src/lib/mock-ies/issuer.ts         mock Tata Power issuer: signs credentials with Ed25519
src/lib/mock-ies/wallet.ts         mock consumer wallet (stands in for DigiLocker)
src/lib/credentials.ts             credential format, canonical JSON, sign/verify helpers
src/lib/verify.ts                  Neufin's 5 checks on each credential (pure function)
src/lib/eligibility.ts             plan eligibility: tariff category + average monthly kWh (pure function)
src/lib/quote.ts                   the savings formula, priced in kVAh (pure function)
src/app/api/**/route.ts            one file per API endpoint
src/lib/admin-detail.ts            one request's full chain: quote, consent, credentials, site
src/app/page.tsx                   the 5 customer screens
src/app/admin/page.tsx             Neufin's admin page
src/components/                    sidebar, header, savings chart, admin detail panel, shadcn/ui primitives
tests/                             unit tests
```

### Mock IES: issuer → wallet → present → verify

1. The **mock issuer** (Tata Power) signs two credentials with its Ed25519 **private** key:
   an *Energy Passport* (connection, premise, meter, tariff category) and a *Meter Digest* (12 months of kWh and kVAh).
2. The **mock wallet** holds them. When the customer clicks Allow, it presents only what the consent scope covers.
3. Neufin stores what was presented and, on screen 3, **verifies** each one with the issuer's **public** key
   (`src/lib/verify.ts`):
   - consent is active and not expired
   - the credential type is inside the consent scope
   - issued by the trusted issuer, and the signature matches (any edit to the data breaks it)
   - the credential itself hasn't expired
   - the credential's subject is this site's consumer number

Only then is the usage stored and used.

The issuer is a **demonstration issuer, not a production trust system**: its key comes from `MOCK_IES_ISSUER_SEED`,
which you generate per environment (`openssl rand -hex 32`); no seed is committed. Tests generate a random seed on each
run, so they don't depend on any fixed key. In real IES, the utility holds its own key and Neufin only ever sees
the published public key. The rest of the app talks to IES only through `ies-adapter.ts`, so the boundary
is in one place. A live integration would still need participant onboarding and credential-format compatibility.

### Savings estimate

```
Estimated savings = 60% × (Tata Power base variable tariff − Neufin delivered price) × annual kVAh
```

| Input | Value | Source |
| --- | --- | --- |
| Tata Power HT-I base variable tariff, FY 2026-27 | ₹6.36/kVAh (₹5.67 energy + ₹0.69 wheeling) | MERC MYT Order, Case No. 210 of 2024 (TPC-D), Annexure 3 |
| Neufin delivered price | ₹5.10/kVAh | **Illustrative assumption**, incl. assumed open-access costs; not a supplier-confirmed price |
| Neufin supply share | 60% of annual consumption | **Assumption**, configurable in `src/lib/config.ts` |
| Plan minimum | 10,000 kWh/month (average of the 12 verified months) | Neufin website: "Plans starting from just 10,000 units per month". **Assumption:** one unit = one kWh |
| Annual kVAh | Sum of the 12 monthly records; exactly 12 months are required, otherwise no quote | Meter Digest (mock) |

**kWh for eligibility, kVAh for pricing.** Neufin publishes a minimum of 10,000 electricity units per month; the
prototype reads one unit as one kWh for plan eligibility (`src/lib/eligibility.ts`). Tata Power's HT-I tariff is
charged per kVAh, so the quote stays in kVAh (`src/lib/quote.ts`). The synthetic Meter Digest carries both, with
kWh derived from kVAh using an assumed average power factor of 0.97 (a synthetic-data assumption, not a universal
figure). Both measurements are synthetic, and this payload is not a guarantee of what production IES data contains.

**Scope: variable charges only** (energy + wheeling). The quote screen says so above the comparison; it is not a full
electricity bill. Excluded from both sides, so they cancel: demand charges (₹400/kVA/month, assumed unchanged), time-of-day adjustments,
FAC, bulk-consumption rebates, duty and taxes. Money is stored in paise as integers.

### The energy transaction, and why it can't be double counted

**One energy transaction = one customer-confirmed request to proceed with a Neufin plan, for one site and one supply
period.** It is procurement intent, not a signed agreement or delivered electricity.

Three layers stop double counting (`db/schema.sql`, `src/app/api/transactions/route.ts`):

1. **Idempotency key.** The browser sends one `Idempotency-Key` per "Proceed" intent; the column is `UNIQUE`.
   A retry with the same key returns the original transaction.
2. **One request per quote.** `transactions.quote_id` is `UNIQUE`.
3. **One active request per site and supply period.** A partial unique index on `(site_id, supply_start) WHERE status = 'requested'`.

The app checks 1 and 2 first and returns the existing row. If two clicks race past those checks, Postgres rejects the
second insert (`23505`) and the API returns the row that won. Tested with 5 parallel requests: one row.

**Counting for the Q1 target:** `SELECT count(*) FROM transactions WHERE status = 'requested' AND created_at` within the quarter.

## Tech choices

- **Next.js + TypeScript:** screens and API in one project and one deploy; types catch mistakes in data shapes.
- **PostgreSQL with plain SQL (`pg`):** uniqueness and partial indexes enforce the no-double-counting rule in the database
  itself; plain SQL keeps every query visible.
- **Node `crypto` Ed25519:** real public/private-key signatures with no extra library, so the verify step is genuine.
- **Vitest:** fast unit tests for the two pure functions that matter most: the quote and the credential checks.

## Deliberately left out

Real IES/DigiLocker integration, other utilities and tariff categories, a full pricing engine across suppliers,
contract signing, payments, production login, 15-minute interval data, production-grade retry infrastructure and monitoring.

**Admin access.** `/admin` and its APIs have no login, and the request panel shows each site's contact email. That is
acceptable for a prototype on synthetic data only; production would put admin behind Neufin staff sign-in with
role-based access, and audit who viewed or revoked what.

## Screenshots

| | |
| --- | --- |
| ![Step 1](docs/screen-1.png) | ![Step 2](docs/screen-2.png) |
| ![Step 3](docs/screen-3.png) | ![Step 4](docs/screen-4.png) |
| ![Step 5](docs/screen-5.png) | ![Admin](docs/screen-admin.png) |
