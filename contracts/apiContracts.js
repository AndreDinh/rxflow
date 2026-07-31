'use strict';

/**
 * Shared response-shape contracts for the RxFlow API.
 *
 * The app has two independent implementations of the same API: the real
 * Express backend (backend/server.js) and the static mock used for the
 * no-server GitHub Pages build (frontend/src/api/client.ts +
 * frontend/src/mockData.ts). Nothing enforces that they stay in sync —
 * a field can be renamed, dropped, or made nullable in one place without
 * touching the other, and it won't surface until a user hits whichever
 * path wasn't updated.
 *
 * These contracts are the fix: one shape per endpoint response, defined
 * once here, and checked from both sides —
 * backend/test/server.test.js runs them against the real Express app via
 * supertest, and frontend/test/api/client.test.ts runs them against
 * mockRequest(). A field that only one implementation returns correctly
 * fails a contract test immediately instead of surfacing as a runtime bug
 * in only one of the two build modes.
 */

function isString(v) {
  return typeof v === 'string';
}

function isBoolean(v) {
  return typeof v === 'boolean';
}

function isNumber(v) {
  return typeof v === 'number' && !Number.isNaN(v);
}

function oneOf(...allowed) {
  return (v) => allowed.includes(v);
}

function nullable(checker) {
  return (v) => v === null || checker(v);
}

function arrayOf(checker) {
  return (v) => Array.isArray(v) && v.every(checker);
}

function shape(spec) {
  return (v) => {
    if (typeof v !== 'object' || v === null) return false;
    return Object.entries(spec).every(([key, checker]) => checker(v[key]));
  };
}

// Walks a value against a spec and collects human-readable problems
// (empty array = valid) — used by assertContract to produce error
// messages that name the exact field that broke, instead of just
// reporting a boolean pass/fail.
function collectErrors(value, spec, path = '') {
  if (typeof value !== 'object' || value === null) {
    return [`${path || '(root)'}: expected an object, got ${JSON.stringify(value)}`];
  }
  const errors = [];
  for (const [key, checker] of Object.entries(spec)) {
    const fullPath = path ? `${path}.${key}` : key;
    if (!(key in value)) {
      errors.push(`${fullPath}: missing from response`);
      continue;
    }
    if (!checker(value[key])) {
      errors.push(`${fullPath}: unexpected value ${JSON.stringify(value[key])}`);
    }
  }
  return errors;
}

function assertContract(value, contractSpec, label) {
  const errors = collectErrors(value, contractSpec);
  if (errors.length > 0) {
    throw new Error(`${label} response contract violation:\n  - ${errors.join('\n  - ')}`);
  }
}

// --- Shared field-level shapes -----------------------------------------

const authUser = shape({
  id: isString,
  email: isString,
  fullName: isString,
});

const eligibilityResult = shape({
  bin: isString,
  recognized: isBoolean,
  mailOrderEligible: isBoolean,
  network: nullable(isString),
  planType: nullable(oneOf('pharmacy_insurance', 'manufacturer_coupon')),
  message: isString,
});

const insurancePlan = shape({
  id: isString,
  planType: oneOf('pharmacy_insurance', 'manufacturer_coupon'),
  bin: isString,
  pcn: nullable(isString),
  grp: nullable(isString),
  memberId: nullable(isString),
  isPrimary: isBoolean,
});

const statusBubble = nullable(
  shape({
    bubbleLabel: isString,
    description: isString,
  })
);

const cancellationDetail = nullable(
  shape({
    label: isString,
    description: isString,
  })
);

const order = shape({
  id: isString,
  prescriptionId: isString,
  status: isString,
  fulfillmentMethod: oneOf('pickup', 'mail_order'),
  carrier: nullable(isString),
  trackingNumber: nullable(isString),
  etaShipDate: nullable(isString),
  requestedAt: isString,
  medicationName: isString,
  pharmacyName: isString,
});

const prescription = shape({
  id: isString,
  medicationName: isString,
  quantity: isString,
  status: isString,
  refillsRemaining: isNumber,
});

const shippingExpectations = shape({
  processingDaysMin: isNumber,
  processingDaysMax: isNumber,
  shippingDaysMin: isNumber,
  shippingDaysMax: isNumber,
  totalDaysMin: isNumber,
  totalDaysMax: isNumber,
  summary: isString,
});

const drug = shape({
  id: isString,
  name: isString,
  genericName: isString,
  drugClass: isString,
  form: isString,
  strength: isString,
  isControlledSubstance: isBoolean,
});

// --- Top-level endpoint response contracts ------------------------------

const contracts = {
  loginResponse: shape({ token: isString, user: authUser }),
  signupResponse: shape({ token: isString, user: authUser }),
  eligibilityCheckResponse: shape({ eligibility: eligibilityResult }),
  verifyCardResponse: shape({ insurancePlan, eligibility: eligibilityResult }),
  drugsResponse: shape({ drugs: arrayOf(drug), total: isNumber }),
  prescriptionsResponse: shape({ prescriptions: arrayOf(prescription) }),
  ordersResponse: shape({
    orders: arrayOf(
      shape({
        id: isString,
        prescriptionId: isString,
        status: isString,
        fulfillmentMethod: oneOf('pickup', 'mail_order'),
        carrier: nullable(isString),
        trackingNumber: nullable(isString),
        etaShipDate: nullable(isString),
        requestedAt: isString,
        medicationName: isString,
        pharmacyName: isString,
        statusBubble,
        cancellationDetail,
      })
    ),
    shippingExpectations,
  }),
  // Pickup orders have no mail-order shipping window, so
  // shippingExpectations is nullable here — this is the one field where
  // the real backend and the frontend mock previously disagreed (the
  // mock always returned it; the real backend returns null for pickup).
  createOrderResponse: shape({
    order,
    shippingExpectations: nullable(shippingExpectations),
  }),
  insuranceListResponse: shape({ insurancePlans: arrayOf(insurancePlan) }),
  profileResponse: shape({
    profile: shape({
      fullName: isString,
      email: isString,
      phone: isString,
      costcoMemberId: isString,
      eligibility: nullable(eligibilityResult),
    }),
  }),
  shippingExpectationsResponse: shape({ shippingExpectations }),
};

// assertContract() and contracts are the module's real public surface —
// the only two things backend/test/server.test.js and
// frontend/test/api/client.test.ts actually import. The type-checker
// helpers and per-field shapes above (isString, shape, authUser, order,
// etc.) are implementation details used to build `contracts` and stay
// module-private.
module.exports = { assertContract, contracts };
