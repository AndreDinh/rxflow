import { describe, it, expect } from 'vitest';

const { searchDrugs, DRUG_DATABASE } = require('../blackboxOptum/drugDatabase');

describe('searchDrugs', () => {
  it('returns the full catalog for an empty query, capped at the limit', () => {
    const results = searchDrugs('', 10);
    expect(results).toHaveLength(10);
  });

  it('expands the base list into a few hundred catalog rows', () => {
    expect(DRUG_DATABASE.length).toBeGreaterThan(300);
  });

  it('matches by brand/generic name, case-insensitively', () => {
    const results = searchDrugs('metformin');
    expect(results.length).toBeGreaterThan(0);
    expect(results.every((d) => d.genericName.toLowerCase() === 'metformin')).toBe(true);
  });

  it('matches by drug class', () => {
    const results = searchDrugs('statin');
    expect(results.length).toBeGreaterThan(0);
    expect(results.every((d) => d.drugClass.toLowerCase().includes('statin'))).toBe(true);
  });

  it('flags controlled substances with their DEA schedule', () => {
    const results = searchDrugs('oxycodone');
    expect(results.length).toBeGreaterThan(0);
    expect(results[0].isControlledSubstance).toBe(true);
    expect(results[0].controlledSchedule).toBe('II');
  });

  it('returns an empty array for a query that matches nothing', () => {
    expect(searchDrugs('not-a-real-drug-xyz')).toEqual([]);
  });

  it('respects the limit parameter', () => {
    expect(searchDrugs('a', 3)).toHaveLength(3);
  });
});
