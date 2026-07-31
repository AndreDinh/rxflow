/**
 * Fake PBM / insurance BIN directory.
 *
 * This module stands in for a third-party PBM eligibility API that
 * RxFlow would normally call over the network (the "Optum" in this
 * folder's name is a nod to that — a real pharmacy benefit manager
 * RxFlow has no actual integration with). Nothing here talks to a real
 * vendor; it's a local, deterministic fake that RxFlow's own backend
 * calls the same way it would call a real one, so the rest of the app
 * can be built and tested against a stable "third-party" response
 * without a live integration.
 *
 * Given a 6-digit BIN off an insurance card, it reports which network
 * the BIN belongs to, whether it's real pharmacy insurance or a
 * manufacturer copay coupon, and — for real insurance — whether that
 * plan can use Costco Mail Order or requires a local warehouse pharmacy
 * visit. This is the "server" the Profile page's eligibility check and
 * the insurance-card scan both check against.
 *
 * A handful of well-known BINs are kept fixed and explicit (these are
 * the ones documented in the project README's test-BIN table, so they
 * must never shift). The rest of the ~250-entry directory is generated
 * from a seeded PRNG at module load time — deterministic, so the
 * directory is identical every time the server restarts, but written as
 * a generator instead of hand-typing a few hundred object literals.
 */

// Deterministic PRNG (mulberry32) so the generated portion of the
// directory never reshuffles between restarts.
function mulberry32(seed) {
  return function random() {
    seed |= 0;
    seed = (seed + 0x6d2b79f5) | 0;
    let t = Math.imul(seed ^ (seed >>> 15), 1 | seed);
    t = (t + Math.imul(t ^ (t >>> 7), 61 | t)) ^ t;
    return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
  };
}

// Real pharmacy-benefit networks, used for planType: 'pharmacy_insurance'.
const INSURANCE_NETWORKS = [
  'Express Scripts',
  'CVS Caremark',
  'OptumRx',
  'Prime Therapeutics',
  'MedImpact Healthcare Systems',
  'Navitus Health Solutions',
  'EnvisionRxOptions',
  'MagellanRx',
  'WellCare Rx',
  'Humana Pharmacy Solutions',
  'Elevance Health Rx (Anthem)',
  'UnitedHealthcare Rx',
  'Aetna Pharmacy Management',
  'Cigna Pharmacy',
  'Kaiser Permanente Rx',
  'TRICARE Pharmacy',
  'Costco Health Solutions',
  'Health Net Pharmacy',
  'Molina Healthcare Rx',
  'Centene Rx',
  'Highmark Rx',
  'Blue Cross Blue Shield Rx',
  'Independence Blue Cross Rx',
  'EmblemHealth Rx',
  'MVP Health Care Rx',
  'Capital Rx',
  'RxBenefits',
  'Elixir Rx Solutions',
  'Benecard Services',
  'ProCare Rx',
  'MaxorPlus',
  'Argus Health Systems',
  'Change Healthcare Rx',
];

// Manufacturer copay-assistance programs, used for planType:
// 'manufacturer_coupon'. These reduce out-of-pocket cost at the register
// but are never primary insurance and never independently qualify a
// patient for Costco Mail Order.
const COUPON_NETWORKS = [
  'Manufacturer Copay Assistance Program',
  'BrandSaver Coupon Network',
  'PatientAssist Copay Card',
  'RxSavingsCard Manufacturer Program',
  'CopayComplete Assistance Network',
  'GoodStart Manufacturer Savings',
];

// Fixed, documented BINs — referenced by the README test-BIN table and
// used throughout the sign-up / card-scan flows during development.
// Kept explicit rather than generated so they're stable and greppable.
const FIXED_ENTRIES = {
  '610014': { network: 'Costco Health Solutions', planType: 'pharmacy_insurance', mailOrderEligible: true },
  '004336': { network: 'Express Scripts', planType: 'pharmacy_insurance', mailOrderEligible: true },
  '017010': { network: 'OptumRx', planType: 'pharmacy_insurance', mailOrderEligible: true },
  '003858': { network: 'CVS Caremark', planType: 'pharmacy_insurance', mailOrderEligible: false },
  '600428': { network: 'Elevance Health Rx (Anthem)', planType: 'pharmacy_insurance', mailOrderEligible: false },
  '019876': { network: 'Manufacturer Copay Assistance Program', planType: 'manufacturer_coupon', mailOrderEligible: false },
  '610502': { network: 'BrandSaver Coupon Network', planType: 'manufacturer_coupon', mailOrderEligible: false },
};

const TARGET_SIZE = 250;
// Real-world mix: coupon BINs show up far less often than actual
// pharmacy-insurance BINs.
const COUPON_SHARE = 0.12;

function buildDirectory() {
  const directory = { ...FIXED_ENTRIES };
  const random = mulberry32(0xc057c0de);

  while (Object.keys(directory).length < TARGET_SIZE) {
    const bin = String(100000 + Math.floor(random() * 900000));
    if (directory[bin]) continue;

    const isCoupon = random() < COUPON_SHARE;
    if (isCoupon) {
      const network = COUPON_NETWORKS[Math.floor(random() * COUPON_NETWORKS.length)];
      directory[bin] = { network, planType: 'manufacturer_coupon', mailOrderEligible: false };
    } else {
      const network = INSURANCE_NETWORKS[Math.floor(random() * INSURANCE_NETWORKS.length)];
      // Skew slightly toward eligible, same texture as real PBM mixes.
      const mailOrderEligible = random() < 0.55;
      directory[bin] = { network, planType: 'pharmacy_insurance', mailOrderEligible };
    }
  }

  return directory;
}

const PBM_BIN_DIRECTORY = buildDirectory();

function checkBinEligibility(binRaw) {
  const bin = (binRaw || '').trim();
  if (!/^\d{6}$/.test(bin)) {
    return {
      bin,
      recognized: false,
      mailOrderEligible: false,
      network: null,
      planType: null,
      message: 'That doesn’t look like a valid 6-digit BIN. Double check the card and try again.',
    };
  }

  const match = PBM_BIN_DIRECTORY[bin];
  if (!match) {
    return {
      bin,
      recognized: false,
      mailOrderEligible: false,
      network: null,
      planType: null,
      message:
        "We couldn't verify this BIN automatically. You can still fill prescriptions at a local " +
        'Costco warehouse pharmacy; mail order eligibility will need manual review.',
    };
  }

  if (match.planType === 'manufacturer_coupon') {
    return {
      bin,
      recognized: true,
      // Coupons reduce copay but are never sufficient on their own for
      // Costco Mail Order — that always requires primary insurance.
      mailOrderEligible: false,
      network: match.network,
      planType: 'manufacturer_coupon',
      message:
        `Recognized (${match.network}) — this is a manufacturer copay coupon, not primary pharmacy ` +
        "insurance. It can lower your cost at checkout, but you'll still need to add your primary " +
        'insurance BIN separately to be eligible for Costco Mail Order.',
    };
  }

  return {
    bin,
    recognized: true,
    mailOrderEligible: match.mailOrderEligible,
    network: match.network,
    planType: 'pharmacy_insurance',
    message: match.mailOrderEligible
      ? `Recognized (${match.network}). You're eligible for Costco Mail Order.`
      : `Recognized (${match.network}). This plan requires picking up prescriptions at a local Costco warehouse pharmacy.`,
  };
}

module.exports = { PBM_BIN_DIRECTORY, checkBinEligibility };
