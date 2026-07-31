/**
 * RxFlow — simplified patient-only backend.
 *
 * Deliberately a single file with in-memory data instead of a real
 * database: no Postgres, no migrations, no Docker, no .env setup. Data
 * resets whenever the server restarts, which is the right tradeoff for a
 * demo/portfolio build — the goal here is a good frontend backed by a
 * simple, honest backend, not a production data layer.
 *
 * A multi-role version (pharmacist and prescriber dashboards, a real
 * Postgres schema, RBAC, audit logging) would need a proper database and
 * auth layer; this file intentionally stays a single-patient demo.
 */

const express = require('express');
const cors = require('cors');
const { checkBinEligibility } = require('./blackboxOptum/insuranceDirectory');
const { searchDrugs, DRUG_DATABASE } = require('./blackboxOptum/drugDatabase');
const { recognizeCardImage } = require('./tesseract');

const app = express();
const PORT = process.env.PORT || 4000;

app.use(cors());
// Insurance-card photos come in as base64 JSON, which inflates a
// multi-megabyte photo well past Express's 100kb default body limit.
app.use(express.json({ limit: '15mb' }));

// ---------------------------------------------------------------------
// Demo auth: in-memory accounts, no real security. This is a
// portfolio/demo build, not a production login — don't reuse this pattern
// anywhere real credentials matter.
//
// Accounts live in a plain array and tokens are a plain Map, same
// deliberate "no database" tradeoff as the rest of this file: everything
// resets when the server restarts. The seeded demo account below is just
// the first entry in that array; accounts created through POST
// /api/signup are ordinary entries alongside it.
// ---------------------------------------------------------------------
const DEMO_TOKEN = 'demo-session-token';

const accounts = [
  {
    id: 'patient-1',
    username: 'patient@rxflow.demo',
    password: 'DemoPass123!',
    fullName: 'Jordan Blake',
    phone: '+15555550142',
    costcoMemberId: 'COSTCO-88214019',
    insurancePlans: [
      { id: 'ins-1', planType: 'pharmacy_insurance', bin: '610014', pcn: 'RXBIN', grp: 'GRP4021', memberId: 'MEMBER-90441207', isPrimary: true },
      { id: 'ins-2', planType: 'manufacturer_coupon', bin: '019876', pcn: null, grp: null, memberId: 'COUPON-55219', isPrimary: false },
    ],
    eligibility: null,
  },
];

// token -> accountId
const sessions = new Map([[DEMO_TOKEN, 'patient-1']]);

function issueToken(accountId) {
  const token =
    accountId === 'patient-1' ? DEMO_TOKEN : `session-${Date.now()}-${Math.random().toString(36).slice(2, 10)}`;
  sessions.set(token, accountId);
  return token;
}

function findAccount(id) {
  return accounts.find((a) => a.id === id);
}

function publicUser(account) {
  return { id: account.id, email: account.username, fullName: account.fullName };
}

function requireAuth(req, res, next) {
  const header = req.headers.authorization || '';
  const token = header.startsWith('Bearer ') ? header.slice(7) : null;
  const accountId = token ? sessions.get(token) : null;
  const account = accountId ? findAccount(accountId) : null;
  if (!account) {
    return res.status(401).json({ error: 'Please sign in again.' });
  }
  req.account = account;
  next();
}

app.post('/api/login', (req, res) => {
  const { email, username, password } = req.body || {};
  const loginId = (username || email || '').trim().toLowerCase();
  const account = accounts.find((a) => a.username.toLowerCase() === loginId && a.password === password);
  if (!account) {
    return res.status(401).json({ error: 'Invalid email or password.' });
  }
  return res.json({ token: issueToken(account.id), user: publicUser(account) });
});

app.post('/api/signup', (req, res) => {
  const { username, password } = req.body || {};
  const trimmedUsername = (username || '').trim();
  if (!trimmedUsername || trimmedUsername.length < 3) {
    return res.status(400).json({ error: 'Choose a username with at least 3 characters.' });
  }
  if (!password || password.length < 8) {
    return res.status(400).json({ error: 'Choose a password with at least 8 characters.' });
  }
  if (accounts.some((a) => a.username.toLowerCase() === trimmedUsername.toLowerCase())) {
    return res.status(409).json({ error: 'An account with that username already exists.' });
  }

  const account = {
    id: `patient-${accounts.length + 1}`,
    username: trimmedUsername,
    password,
    fullName: trimmedUsername,
    phone: '',
    costcoMemberId: `COSTCO-${Math.floor(10000000 + Math.random() * 89999999)}`,
    insurancePlans: [],
    eligibility: null,
  };
  accounts.push(account);

  return res.status(201).json({ token: issueToken(account.id), user: publicUser(account) });
});

// ---------------------------------------------------------------------
// BIN eligibility check — the "server" the Profile page's insurance
// section and the card-scan flow both call. The fake PBM/BIN database
// (hundreds of entries) lives in ./blackboxOptum/insuranceDirectory.js: a
// plan's BIN decides whether it's eligible for Costco Mail Order or is
// local-warehouse-only, and anything unrecognized falls back to
// "needs a local warehouse visit, manual review."
// ---------------------------------------------------------------------
app.post('/api/eligibility/check', requireAuth, (req, res) => {
  const { bin } = req.body || {};
  const result = checkBinEligibility(bin);
  req.account.eligibility = result;
  res.json({ eligibility: result });
});

app.post('/api/insurance/verify-card', requireAuth, (req, res) => {
  const { bin, pcn, grp, memberId } = req.body || {};
  const eligibility = checkBinEligibility(bin);

  // Trust the BIN directory's planType, not whatever the client sent —
  // that's the whole point of checking the BIN against the "server"
  // instead of just taking the user's word for what kind of card it is.
  const planType = eligibility.planType === 'manufacturer_coupon' ? 'manufacturer_coupon' : 'pharmacy_insurance';
  // Coupons are never primary — a patient's primary plan is always their
  // actual pharmacy insurance, if they have one on file.
  const hasPrimaryInsurance = req.account.insurancePlans.some(
    (p) => p.planType === 'pharmacy_insurance' && p.isPrimary
  );

  const plan = {
    id: `ins-${req.account.id}-${req.account.insurancePlans.length + 1}`,
    planType,
    bin: eligibility.bin,
    pcn: pcn || null,
    grp: grp || null,
    memberId: memberId || null,
    isPrimary: planType === 'pharmacy_insurance' && !hasPrimaryInsurance,
  };
  req.account.insurancePlans.push(plan);
  req.account.eligibility = eligibility;

  res.status(201).json({ insurancePlan: plan, eligibility });
});

// ---------------------------------------------------------------------
// Insurance-card OCR — reads a photographed/uploaded card and pulls out
// BIN/PCN/GRP/Member ID server-side via ./tesseract.js. The frontend
// sends the photo as a base64 data URL (or plain base64) rather than a
// multipart upload, to keep this a plain JSON endpoint like the rest of
// the API. Returns extracted fields only — the caller still hits
// /api/insurance/verify-card separately to check eligibility and save.
// ---------------------------------------------------------------------
app.post('/api/insurance/scan-card', requireAuth, async (req, res) => {
  const { imageBase64 } = req.body || {};
  if (!imageBase64 || typeof imageBase64 !== 'string') {
    return res.status(400).json({ error: 'No image provided.' });
  }

  try {
    const base64Data = imageBase64.includes(',') ? imageBase64.split(',')[1] : imageBase64;
    const buffer = Buffer.from(base64Data, 'base64');
    const { extracted, text } = await recognizeCardImage(buffer);
    res.json({ extracted, textPreview: text.slice(0, 500) });
  } catch (err) {
    console.error('Insurance card OCR failed:', err);
    res.status(500).json({ error: 'Could not read that image. Try a clearer photo, or enter details manually.' });
  }
});

// ---------------------------------------------------------------------
// Shared config — same values the frontend banner and status bubbles read.
// ---------------------------------------------------------------------
const SHIPPING_EXPECTATIONS = {
  processingDaysMin: 1,
  processingDaysMax: 4,
  shippingDaysMin: 6,
  shippingDaysMax: 10,
  totalDaysMin: 7,
  totalDaysMax: 10,
  summary:
    "Mail-order prescriptions typically take 7-10 days total: 1-4 business days " +
    "for us to review and fill your order, then 6-10 days for standard shipping. " +
    "It's convenient, but getting medication safely to you does take a little time.",
};

const PATIENT_STATUS_GLOSSARY = {
  requested: { bubbleLabel: 'Order received', description: "We've got your order and are getting it started." },
  data_entry: {
    bubbleLabel: 'In process',
    description:
      "We're entering your order into our system and billing your insurance. This step usually " +
      "goes quickly — if your insurance needs anything extra from your doctor, we'll flag it here " +
      'before it goes any further.',
  },
  data_verification: {
    bubbleLabel: 'Pharmacist review',
    description:
      'Your insurance has been billed. A pharmacist is now checking that this prescription is ' +
      'safe and correct for you before we fill it.',
  },
  preparing: { bubbleLabel: 'Preparing your order', description: "We're filling and packaging your medication now." },
  ready: { bubbleLabel: 'Ready for pickup', description: 'Your order is ready to pick up at the pharmacy counter.' },
  shipped: { bubbleLabel: 'Shipped', description: "It's on its way. Use the tracking number below to follow it." },
  delivered: { bubbleLabel: 'Delivered', description: 'Your order has been delivered.' },
  collected: { bubbleLabel: 'Picked up', description: "You've picked this order up. All done." },
  prior_auth_required: {
    bubbleLabel: 'Insurance review needed',
    description:
      "While billing your insurance, we found out your plan needs your doctor to confirm this " +
      "medication is medically necessary before they'll cover it. This happens before a pharmacist " +
      "reviews your order, and it's routine — not a problem with your prescription. We reach out to " +
      "your doctor's office directly, so you usually don't need to do anything. If it's been a few " +
      "business days, it can help to call your doctor's office and your insurance to check on it.",
  },
  on_hold: {
    bubbleLabel: 'On hold',
    description:
      'While billing your insurance, your pharmacy paused this order to double-check something ' +
      'before a pharmacist reviews it. We\'ll follow up shortly with more detail.',
  },
  cancelled: { bubbleLabel: 'Cancelled', description: 'This order was cancelled. See the reason below.' },
};

const CANCELLATION_REASON_GLOSSARY = {
  refill_too_early: {
    label: "It's too early for a refill",
    description:
      "Based on your last fill date, it's not time for a refill yet. You'll be able to " +
      'request it again once you\'re within the refill window.',
  },
  doctor_contact_needed: {
    label: 'We need to hear from your doctor',
    description:
      "We couldn't get the confirmation we needed from your doctor's office to fill this " +
      "safely. Please reach out to your doctor's office directly, or contact your pharmacy.",
  },
  insurance_issue: {
    label: 'An insurance issue came up',
    description:
      "Your insurance didn't approve coverage for this order. Contact your insurance provider " +
      'or your pharmacy to sort out what happened.',
  },
  out_of_stock: {
    label: 'Temporarily out of stock',
    description:
      "We don't have this medication in stock right now. We can transfer your prescription " +
      'to another location or notify you when it\'s back.',
  },
  patient_requested: {
    label: 'Cancelled at your request',
    description: 'This order was cancelled because you (or someone on your behalf) asked us to.',
  },
  other: { label: 'Cancelled', description: 'Contact your pharmacy for details on why this order was cancelled.' },
};

app.get('/api/config/shipping-expectations', (req, res) => {
  res.json({ shippingExpectations: SHIPPING_EXPECTATIONS });
});

// ---------------------------------------------------------------------
// Demo data — one prescription/order per status, so every status bubble
// in the UI has a real example to render.
// ---------------------------------------------------------------------
let nextRxSeq = 1;
let nextOrderSeq = 1;
function nextRxNumber() {
  return `RX-${(100000 + nextRxSeq++).toString(36).toUpperCase()}`;
}

const prescriptions = [];
const orders = [];

function addDemo({
  medicationName,
  dosage,
  quantity,
  instructions,
  fulfillmentMethod,
  pharmacyName,
  status,
  isControlled = false,
  schedule = null,
  refillsAuthorized = 3,
  refillsRemaining = 3,
  daysSupply = 30,
  extra = {},
}) {
  const prescriptionId = `rx-${prescriptions.length + 1}`;
  const rxNumber = nextRxNumber();
  const expiresAt = new Date(Date.now() + 28 * 86400000).toISOString();

  prescriptions.push({
    id: prescriptionId,
    medicationName,
    rxNumber,
    dosage,
    quantity,
    instructions,
    status: 'issued',
    issuedAt: new Date().toISOString(),
    expiresAt,
    refillsAuthorized,
    refillsRemaining,
    daysSupply,
    isControlledSubstance: isControlled,
    controlledSchedule: schedule,
    requiresIdVerification: isControlled,
    isDeactivated: false,
    deactivatedReason: null,
    prescriberName: 'Dr. Amara Osei',
  });

  const orderId = `ord-${nextOrderSeq++}`;
  orders.push({
    id: orderId,
    prescriptionId,
    medicationName,
    pharmacyName,
    fulfillmentMethod,
    status,
    carrier: null,
    trackingNumber: null,
    etaShipDate: fulfillmentMethod === 'mail_order' ? new Date(Date.now() + 9 * 86400000).toISOString() : null,
    shippedAt: null,
    deliveredAt: null,
    cancellationReasonCategory: null,
    cancellationReason: null,
    priorAuthReason: null,
    requestedAt: new Date().toISOString(),
    updatedAt: new Date().toISOString(),
    ...extra,
  });
}

const RETAIL_PHARMACY = 'Costco Pharmacy #482';
const MAIL_PHARMACY = 'Costco Pharmacy Mail Order Center';

addDemo({
  medicationName: 'Amoxicillin 500mg',
  dosage: '500mg',
  quantity: '21 capsules',
  instructions: 'Three times daily with food',
  fulfillmentMethod: 'pickup',
  pharmacyName: RETAIL_PHARMACY,
  status: 'requested',
  daysSupply: 7,
});

addDemo({
  medicationName: 'Losartan 50mg',
  dosage: '50mg',
  quantity: '30 tablets',
  instructions: 'Once daily',
  fulfillmentMethod: 'mail_order',
  pharmacyName: MAIL_PHARMACY,
  status: 'data_entry',
});

addDemo({
  medicationName: 'Metformin 1000mg',
  dosage: '1000mg',
  quantity: '60 tablets',
  instructions: 'Twice daily with meals',
  fulfillmentMethod: 'mail_order',
  pharmacyName: MAIL_PHARMACY,
  status: 'data_verification',
});

addDemo({
  medicationName: 'Levothyroxine 75mcg',
  dosage: '75mcg',
  quantity: '30 tablets',
  instructions: 'Once daily on an empty stomach',
  fulfillmentMethod: 'pickup',
  pharmacyName: RETAIL_PHARMACY,
  status: 'preparing',
});

addDemo({
  medicationName: 'Omeprazole 20mg',
  dosage: '20mg',
  quantity: '30 capsules',
  instructions: 'Once daily before breakfast',
  fulfillmentMethod: 'pickup',
  pharmacyName: RETAIL_PHARMACY,
  status: 'ready',
});

addDemo({
  medicationName: 'Atorvastatin 40mg',
  dosage: '40mg',
  quantity: '90 tablets',
  instructions: 'Take one tablet at night',
  fulfillmentMethod: 'mail_order',
  pharmacyName: MAIL_PHARMACY,
  status: 'shipped',
  daysSupply: 90,
  extra: {
    carrier: 'ups',
    trackingNumber: '1Z999AA10123456784',
    shippedAt: new Date().toISOString(),
  },
});

addDemo({
  medicationName: 'Sertraline 50mg',
  dosage: '50mg',
  quantity: '90 tablets',
  instructions: 'Once daily in the morning',
  fulfillmentMethod: 'mail_order',
  pharmacyName: MAIL_PHARMACY,
  status: 'delivered',
  daysSupply: 90,
  extra: {
    carrier: 'usps',
    trackingNumber: '9400111899223197428492',
    shippedAt: new Date(Date.now() - 4 * 86400000).toISOString(),
    deliveredAt: new Date(Date.now() - 1 * 86400000).toISOString(),
  },
});

addDemo({
  medicationName: 'Amlodipine 5mg',
  dosage: '5mg',
  quantity: '30 tablets',
  instructions: 'Once daily',
  fulfillmentMethod: 'pickup',
  pharmacyName: RETAIL_PHARMACY,
  status: 'collected',
});

addDemo({
  medicationName: 'Humira Pen 40mg/0.4mL',
  dosage: '40mg',
  quantity: '2 pens',
  instructions: 'Inject once every 2 weeks as directed',
  fulfillmentMethod: 'mail_order',
  pharmacyName: MAIL_PHARMACY,
  status: 'prior_auth_required',
  daysSupply: 28,
  extra: { priorAuthReason: 'Insurance requires prior authorization for this specialty biologic.' },
});

addDemo({
  medicationName: 'Warfarin 5mg',
  dosage: '5mg',
  quantity: '30 tablets',
  instructions: 'Once daily, dose may vary based on INR results',
  fulfillmentMethod: 'pickup',
  pharmacyName: RETAIL_PHARMACY,
  status: 'on_hold',
  extra: { priorAuthReason: 'Pharmacist is confirming the current dose with the prescriber before filling.' },
});

const cancelledExamples = [
  {
    medicationName: 'Ozempic 0.5mg',
    category: 'out_of_stock',
    note: 'Backordered from manufacturer; check back in 1-2 weeks.',
  },
];

for (const ex of cancelledExamples) {
  addDemo({
    medicationName: ex.medicationName,
    dosage: '1 tablet',
    quantity: '30 tablets',
    instructions: 'As directed',
    fulfillmentMethod: 'pickup',
    pharmacyName: RETAIL_PHARMACY,
    status: 'cancelled',
    extra: {
      cancellationReasonCategory: ex.category,
      cancellationReason: ex.note,
    },
  });
}

// Controlled substance prescription with no order yet, to show the
// ID-required flag on the prescription list on its own.
prescriptions.push({
  id: `rx-${prescriptions.length + 1}`,
  medicationName: 'Lorazepam 1mg',
  rxNumber: nextRxNumber(),
  dosage: '1mg',
  quantity: '10 tablets',
  instructions: 'Take one tablet as needed for anxiety, do not exceed 2 per day',
  status: 'issued',
  issuedAt: new Date().toISOString(),
  expiresAt: new Date(Date.now() + 28 * 86400000).toISOString(),
  refillsAuthorized: 0,
  refillsRemaining: 0,
  daysSupply: null,
  isControlledSubstance: true,
  controlledSchedule: 'IV',
  requiresIdVerification: true,
  isDeactivated: false,
  deactivatedReason: null,
  prescriberName: 'Dr. Amara Osei',
});

const notifications = [];
function pushNotification(type, orderId, body) {
  notifications.unshift({
    id: `notif-${notifications.length + 1}`,
    orderId,
    notificationType: type,
    channel: 'sms',
    body,
    createdAt: new Date().toISOString(),
  });
}

// Seed a couple of example notifications matching the prior-auth and
// cancellation examples above, so the "Recent messages" panel has content
// from the moment the server starts, not just after a new action.
const priorAuthOrder = orders.find((o) => o.status === 'prior_auth_required');
if (priorAuthOrder) {
  pushNotification(
    'prior_auth_required',
    priorAuthOrder.id,
    `Your order for ${priorAuthOrder.medicationName} needs prior authorization before we can fill it. ` +
    "This just means your insurance wants your doctor to confirm this medication is medically " +
    "necessary before they'll cover it — it's a routine step, not a problem with your prescription."
  );
}
const cancelledOrder = orders.find((o) => o.status === 'cancelled');
if (cancelledOrder) {
  const friendly = CANCELLATION_REASON_GLOSSARY[cancelledOrder.cancellationReasonCategory];
  pushNotification(
    'cancellation',
    cancelledOrder.id,
    `Your RxFlow order for ${cancelledOrder.medicationName} has been cancelled. ${friendly.label}: ${friendly.description}`
  );
}

// ---------------------------------------------------------------------
// Routes. Prescriptions/orders/notifications stay a single shared demo
// data set (no :patientId params) so every account sees the same example
// statuses; profile and insurance are per-account via req.account.
// ---------------------------------------------------------------------
app.get('/api/prescriptions', requireAuth, (req, res) => {
  res.json({ prescriptions });
});

app.get('/api/orders', requireAuth, (req, res) => {
  const enriched = orders.map((o) => ({
    ...o,
    statusBubble: PATIENT_STATUS_GLOSSARY[o.status] || null,
    cancellationDetail:
      o.status === 'cancelled'
        ? CANCELLATION_REASON_GLOSSARY[o.cancellationReasonCategory] || CANCELLATION_REASON_GLOSSARY.other
        : null,
  }));
  res.json({ orders: enriched, shippingExpectations: SHIPPING_EXPECTATIONS });
});

app.post('/api/orders', requireAuth, (req, res) => {
  const { prescriptionId, fulfillmentMethod } = req.body || {};
  const rx = prescriptions.find((p) => p.id === prescriptionId);
  if (!rx) {
    return res.status(404).json({ error: 'Prescription not found.' });
  }
  if (rx.isDeactivated || new Date(rx.expiresAt) < new Date() || rx.refillsRemaining <= 0) {
    return res.status(400).json({ error: 'This prescription is not eligible for a refill right now.' });
  }

  const method = fulfillmentMethod === 'mail_order' ? 'mail_order' : 'pickup';
  const order = {
    id: `ord-${nextOrderSeq++}`,
    prescriptionId,
    medicationName: rx.medicationName,
    pharmacyName: method === 'mail_order' ? MAIL_PHARMACY : RETAIL_PHARMACY,
    fulfillmentMethod: method,
    status: 'requested',
    carrier: null,
    trackingNumber: null,
    etaShipDate: method === 'mail_order' ? new Date(Date.now() + 9 * 86400000).toISOString() : null,
    shippedAt: null,
    deliveredAt: null,
    cancellationReasonCategory: null,
    cancellationReason: null,
    priorAuthReason: null,
    requestedAt: new Date().toISOString(),
    updatedAt: new Date().toISOString(),
  };
  orders.unshift(order);
  rx.refillsRemaining -= 1;

  res.status(201).json({ order, shippingExpectations: method === 'mail_order' ? SHIPPING_EXPECTATIONS : null });
});

app.get('/api/profile', requireAuth, (req, res) => {
  res.json({
    profile: {
      fullName: req.account.fullName,
      email: req.account.username,
      phone: req.account.phone,
      costcoMemberId: req.account.costcoMemberId,
      eligibility: req.account.eligibility,
    },
  });
});

app.get('/api/insurance', requireAuth, (req, res) => {
  res.json({ insurancePlans: req.account.insurancePlans });
});

app.get('/api/notifications', requireAuth, (req, res) => {
  res.json({ notifications });
});

// ---------------------------------------------------------------------
// Drug formulary search — the few-hundred-row catalog lives in
// ./blackboxOptum/drugDatabase.js; this just calls searchDrugs() with
// whatever the client typed.
// ---------------------------------------------------------------------
app.get('/api/drugs', requireAuth, (req, res) => {
  const { q } = req.query;
  res.json({ drugs: searchDrugs(typeof q === 'string' ? q : '', 50), total: DRUG_DATABASE.length });
});

app.get('/health', (req, res) => res.json({ status: 'ok' }));

// Only bind a real port when this file is run directly (`npm start`) —
// not when it's require()'d by a test file, which drives the app
// in-process via supertest instead.
if (require.main === module) {
  app.listen(PORT, () => {
    console.log(`RxFlow (simplified) API listening on port ${PORT}`);
  });
}

module.exports = app;