export interface EligibilityResult {
  bin: string;
  recognized: boolean;
  mailOrderEligible: boolean;
  network: string | null;
  planType: 'pharmacy_insurance' | 'manufacturer_coupon' | null;
  message: string;
}

/** Shared result box for the BIN eligibility check — used on the Profile
 * page's inline BIN check and the insurance-card scan modal so both read
 * the same server response the same way. Distinguishes three outcomes:
 * eligible pharmacy insurance, insurance that needs a local warehouse
 * visit, and a manufacturer copay coupon (which is never primary
 * insurance and never grants mail-order eligibility on its own). */
export function EligibilityBanner({ result }: { result: EligibilityResult }) {
  const isCoupon = result.recognized && result.planType === 'manufacturer_coupon';
  const isEligibleInsurance = result.recognized && result.planType === 'pharmacy_insurance' && result.mailOrderEligible;
  const isLocalOnlyInsurance = result.recognized && result.planType === 'pharmacy_insurance' && !result.mailOrderEligible;

  const boxStyles = isEligibleInsurance
    ? 'border-pine bg-pine/5'
    : isLocalOnlyInsurance
    ? 'border-amber bg-amber-100/60'
    : isCoupon
    ? 'border-ink/30 bg-sage-200/50'
    : 'border-clay bg-clay/5';

  const heading = isEligibleInsurance
    ? '✓ Eligible for Costco Mail Order'
    : isLocalOnlyInsurance
    ? 'Local warehouse pickup required'
    : isCoupon
    ? 'Manufacturer coupon recognized'
    : 'BIN not recognized';

  return (
    <div className={`border rounded-sm p-4 text-sm ${boxStyles}`} role="status">
      <p className="font-medium text-ink mb-1">{heading}</p>
      <p className="text-ink/70">{result.message}</p>
    </div>
  );
}
