import { describe, expect, it } from 'vitest';
import { render, screen } from '@testing-library/react';
import { EligibilityBanner, type EligibilityResult } from '../../src/components/EligibilityBanner';

function result(overrides: Partial<EligibilityResult>): EligibilityResult {
  return {
    bin: '610014',
    recognized: true,
    mailOrderEligible: false,
    network: null,
    planType: null,
    message: 'test message',
    ...overrides,
  };
}

describe('EligibilityBanner', () => {
  it('renders the eligible state for mail-order-eligible pharmacy insurance', () => {
    render(
      <EligibilityBanner
        result={result({ planType: 'pharmacy_insurance', mailOrderEligible: true, network: 'Costco Health Solutions' })}
      />
    );
    expect(screen.getByText(/eligible for costco mail order/i)).toBeInTheDocument();
  });

  it('renders the local-warehouse-only state for pharmacy insurance without mail-order eligibility', () => {
    render(
      <EligibilityBanner
        result={result({ planType: 'pharmacy_insurance', mailOrderEligible: false, network: 'CVS Caremark' })}
      />
    );
    expect(screen.getByText(/local warehouse pickup required/i)).toBeInTheDocument();
  });

  it('renders the manufacturer coupon state distinctly from pharmacy insurance', () => {
    render(
      <EligibilityBanner
        result={result({ planType: 'manufacturer_coupon', mailOrderEligible: false, network: 'BrandSaver Coupon Network' })}
      />
    );
    expect(screen.getByText(/manufacturer coupon recognized/i)).toBeInTheDocument();
  });

  it('renders the unrecognized state when the BIN was not found', () => {
    render(<EligibilityBanner result={result({ recognized: false, planType: null })} />);
    expect(screen.getByText(/bin not recognized/i)).toBeInTheDocument();
  });

  it('always renders the result message so the reasoning is visible, not just the label', () => {
    render(<EligibilityBanner result={result({ message: 'A very specific explanation.' })} />);
    expect(screen.getByText('A very specific explanation.')).toBeInTheDocument();
  });
});
