# RxFlow

A demo pharmacy patient portal: prescriptions, refill orders, shipping status, and insurance —
built to show clear, low-anxiety status updates so patients call the pharmacy less. It's a
portfolio/demo build with an in-memory backend (no database), plus a static "mock mode" build
that needs no backend at all.

```
backend/    Express API, in-memory data, resets on restart
frontend/   React + Vite + Tailwind app
docs/       Static GitHub Pages build of the mock-mode demo
contracts/  Shared API response-shape contracts, checked by both test suites
```

## Quick start

Backend:

```bash
cd backend
npm install
npm start        # http://localhost:4000
```

Frontend (in a second terminal):

```bash
cd frontend
npm install
npm run dev       # http://localhost:5173
```

By default the frontend talks to the backend at `http://localhost:4000/api` (see
`frontend/.env.example`). Set `VITE_MOCK_MODE=true` to run the frontend with **no backend at
all** — everything is served from an in-memory mock in `frontend/src/mockData.ts` and
`frontend/src/api/client.ts` instead. This is what `docs/` is built with for GitHub Pages.

## Demo account

```
Username: patient@rxflow.demo
Password: DemoPass123!
```

This account comes pre-seeded with prescriptions, orders in every status, and two insurance
plans, so every screen has real example data from the moment the app starts.

## Creating a new account

"Create an account" on the sign-in page asks for a username and password, creates the account,
signs you in, and drops you on your Profile page. Insurance lives entirely on Profile (see
below), so you can add it right away or skip it and come back later.

## Insurance, on the Profile page

The Profile page has two ways to add insurance, both calling the same fake BIN "server":

- **Mail order eligibility** — a plain BIN field inline on the page. Enter a 6-digit BIN and hit
  "Check eligibility" to see whether that plan is eligible for Costco Mail Order or requires a
  local warehouse pickup.
- **Scan insurance card** — opens a popup modal where you take a photo of (or upload an image of)
  an insurance card. It reads the card with [tesseract.js](https://github.com/naptha/tesseract.js)
  (Apache-2.0, free for commercial use) — normally via the backend (`backend/tesseract.js`, see
  below), falling back to running OCR directly in the browser if the backend call fails or in mock
  mode, where there's no backend to upload to. Either way it pulls out the BIN/PCN/Group/Member ID
  with a few label-based regexes and shows them in editable fields — OCR off a photographed card
  is never perfect, so you can correct anything before saving. "Verify eligibility & save" runs
  the same BIN check and adds the plan to your account; the modal closes and the page refreshes
  automatically.

Both work identically in mock mode: the browser-side OCR path is 100% client-side, and
`/eligibility/check` / `/insurance/verify-card` are mocked the same way as everything else.

The eligibility check also tells real pharmacy insurance apart from a manufacturer copay coupon
(the kind of card a drug maker gives out to lower your out-of-pocket cost) — this is decided
server-side from the BIN, not from anything the client claims, so a scanned coupon is correctly
tagged even though the frontend never says what kind of card it's looking at. Coupons are
recognized and shown as such, but never count toward Costco Mail Order eligibility on their own,
and are never saved as your primary plan — that always requires a real insurance BIN.

Test BINs:

| BIN      | Result                                  |
|----------|------------------------------------------|
| `610014` | Pharmacy insurance, eligible for Costco Mail Order |
| `004336` | Pharmacy insurance, eligible for Costco Mail Order |
| `017010` | Pharmacy insurance, eligible for Costco Mail Order |
| `003858` | Pharmacy insurance, local warehouse pickup only |
| `600428` | Pharmacy insurance, local warehouse pickup only |
| `019876` | Manufacturer copay coupon — not primary insurance |
| `610502` | Manufacturer copay coupon — not primary insurance |
| anything else | Not recognized — falls back to "local warehouse, manual review" |

## Server-side OCR (backend)

`backend/tesseract.js` wraps tesseract.js's Node runtime and exports `recognizeCardImage(buffer)`,
used by `POST /api/insurance/scan-card`. A few things worth knowing:

- The English trained-data model is bundled locally via the `@tesseract.js-data/eng` npm package
  instead of relying on tesseract.js's default behavior of fetching it from a CDN on first use —
  fine in a browser, but a backend shouldn't have a hidden runtime dependency on an external CDN
  just to read a photo. After `npm install`, OCR works fully offline.
- tesseract.js's Node worker has a quirk where a recognition failure (e.g. a corrupt or
  unreadable image) throws an *unhandled* exception in addition to rejecting the recognize()
  promise, which would otherwise crash the whole server on a single bad photo. `recognizeCardImage`
  passes an `errorHandler` to `createWorker` to suppress that second throw so a bad upload just
  returns a 500 to that one request instead of taking the server down.
- The frontend's `InsuranceCardScanModal` calls this endpoint first and only falls back to
  browser-side tesseract.js (see above) if the request fails — so day to day, OCR happens on the
  backend.

## Fake third-party vendor (backend)

Two reference datasets live under `backend/blackboxOptum/` and are `require()`'d by `server.js`
rather than inlined. The folder is named and structured as if it were a real third-party PBM
vendor integration (the "Optum" nod is deliberate) — the point is to give the rest of the backend
a stable, opaque "external API" to call, the same shape a real vendor integration would have, even
though it's just local, deterministic fake data with no real network dependency:

- **`backend/blackboxOptum/insuranceDirectory.js`** — the PBM/BIN directory behind the eligibility
  check above. Each entry has a `planType` of `pharmacy_insurance` or `manufacturer_coupon` in
  addition to its network and mail-order-eligible flag. A handful of BINs (the ones in the test
  table) are fixed and documented; the rest of the ~250-entry directory is generated from a seeded
  PRNG at startup (about 1 in 8 as a coupon, the rest real insurance), so it's a big, varied
  dataset but stable across restarts — the same BIN always gives the same answer. Exports
  `PBM_BIN_DIRECTORY` and `checkBinEligibility(bin)`.
- **`backend/blackboxOptum/drugDatabase.js`** — a fake drug formulary: ~130 real generic
  medications (drug class, form, standard strengths, DEA controlled-substance schedule where
  applicable), expanded into one catalog row per strength/form (~340 rows total). Exports
  `DRUG_DATABASE` and
  `searchDrugs(query)`, used by `GET /api/drugs?q=` to search the formulary by name, generic
  name, or drug class.

Note: the frontend's mock mode (`VITE_MOCK_MODE=true`, used for the GitHub Pages `docs/` build)
still uses the smaller, original 7-entry insurance directory in `frontend/src/mockData.ts` — it
wasn't expanded to match, since mock mode doesn't need hundreds of test cases. The documented
test BINs behave identically in both.

## Testing

The app has two independent implementations of the same API — the real Express backend and the
static mock used for the GitHub Pages build (`VITE_MOCK_MODE=true`) — and they can drift apart
without anyone noticing, since a passing "it works" check against one doesn't tell you anything
about the other. That's the specific problem this test setup targets: catching a broken contract
between frontend and backend before it ships, not just verifying each side works in isolation.

Both packages use [Vitest](https://vitest.dev) (a faster, Vite-native alternative to Jest with the
same `describe`/`it`/`expect` API):

```bash
cd backend && npm test     # unit tests + integration tests against the real Express app
cd frontend && npm test    # unit tests + mock-mode contract tests
```

**Backend (`backend/test/`)**

- `insuranceDirectory.test.js`, `drugDatabase.test.js`, `tesseract.test.js` — unit tests for the
  fake BIN directory, drug formulary search, and OCR field-extraction regexes.
- `server.test.js` — integration tests that drive the real Express app in-process via
  [supertest](https://github.com/ladjs/supertest) (no port binding, no mocking): login/signup,
  eligibility checks, insurance card verification, order creation, and a regression test for the
  tesseract.js crash fix (a corrupt image upload must return a clean 500, not take the server
  down).

**Frontend (`frontend/test/`)**

- `components/EligibilityBanner.test.tsx` — renders all four eligibility states (eligible,
  local-warehouse-only, manufacturer coupon, unrecognized).
- `api/client.test.ts` — exercises mock mode end-to-end through the public `apiRequest()`
  function, covering the same scenarios as the backend's integration tests.

**Shared contracts (`contracts/apiContracts.js`)**

This is the piece that actually connects the two suites. It's a small, dependency-free set of
response-shape checkers — one per endpoint — and both `server.test.js` (real backend) and
`client.test.ts` (mock mode) validate their responses against the exact same contract objects.
Neither side is a copy of the other; they're two implementations checked against one shared
definition of what a valid response looks like. Writing these turned up a real bug: the real
backend only includes `shippingExpectations` on mail-order refills (`null` on pickup), but the
mock always returned it — fixed in `frontend/src/api/client.ts` and now covered by a test that
checks both cases explicitly.

## Notes

- All data is in-memory and resets on restart (backend) or page reload (mock mode). There's no
  database, no real PBM/clearinghouse integration, and no real security — don't reuse the auth
  pattern anywhere real credentials matter.
- `docs/` is a pre-built static copy of the mock-mode frontend for GitHub Pages; see
  `docs/PUBLISHING.md`. Rebuild it with `VITE_MOCK_MODE=true npx vite build --outDir ../docs/app`
  from `frontend/` after making changes you want reflected there.
