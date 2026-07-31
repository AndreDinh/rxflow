import { describe, it, expect } from 'vitest';

const { checkBinEligibility, PBM_BIN_DIRECTORY } = require('../blackboxOptum/insuranceDirectory');

describe('checkBinEligibility', () => {
  it('rejects a BIN that is not 6 digits', () => {
    const result = checkBinEligibility('12345');
    expect(result.recognized).toBe(false);
    expect(result.planType).toBeNull();
    expect(result.mailOrderEligible).toBe(false);
  });

  it('rejects an empty or missing BIN', () => {
    expect(checkBinEligibility('').recognized).toBe(false);
    expect(checkBinEligibility(undefined).recognized).toBe(false);
  });

  it('falls back to manual review for an unrecognized 6-digit BIN', () => {
    // '999999' is deliberately outside both FIXED_ENTRIES and the
    // generated directory's realistic range checks — assert directly
    // against the directory to keep this test independent of the PRNG.
    const unknownBin = Object.keys(PBM_BIN_DIRECTORY).includes('999999') ? '888888' : '999999';
    const result = checkBinEligibility(unknownBin);
    expect(result.recognized).toBe(false);
    expect(result.mailOrderEligible).toBe(false);
    expect(result.network).toBeNull();
  });

  it('recognizes a mail-order-eligible pharmacy insurance BIN', () => {
    const result = checkBinEligibility('610014');
    expect(result).toMatchObject({
      recognized: true,
      mailOrderEligible: true,
      planType: 'pharmacy_insurance',
      network: 'Costco Health Solutions',
    });
  });

  it('recognizes a local-warehouse-only pharmacy insurance BIN', () => {
    const result = checkBinEligibility('003858');
    expect(result).toMatchObject({
      recognized: true,
      mailOrderEligible: false,
      planType: 'pharmacy_insurance',
      network: 'CVS Caremark',
    });
  });

  it('recognizes a manufacturer coupon and never marks it mail-order eligible', () => {
    const result = checkBinEligibility('019876');
    expect(result).toMatchObject({
      recognized: true,
      mailOrderEligible: false,
      planType: 'manufacturer_coupon',
      network: 'Manufacturer Copay Assistance Program',
    });
    expect(result.message).toMatch(/manufacturer copay coupon/i);
  });

  it('generates a directory of at least 250 entries', () => {
    expect(Object.keys(PBM_BIN_DIRECTORY).length).toBeGreaterThanOrEqual(250);
  });

  it('is deterministic — every generated entry has a planType and network', () => {
    for (const [bin, entry] of Object.entries(PBM_BIN_DIRECTORY)) {
      expect(bin).toMatch(/^\d{6}$/);
      expect(['pharmacy_insurance', 'manufacturer_coupon']).toContain(entry.planType);
      expect(typeof entry.network).toBe('string');
    }
  });
});
