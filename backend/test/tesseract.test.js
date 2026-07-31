import { describe, it, expect } from 'vitest';

const { extractFields } = require('../tesseract');

describe('extractFields', () => {
  it('pulls BIN, PCN, GRP, and member ID off labeled OCR text', () => {
    const rawText = `
      COSTCO PHARMACY PLAN
      BIN 610014
      PCN RXBIN
      GRP GRP4021
      MEMBER ID MEMBER-90441207
    `;
    expect(extractFields(rawText)).toEqual({
      bin: '610014',
      pcn: 'RXBIN',
      grp: 'GRP4021',
      memberId: 'MEMBER-90441207',
    });
  });

  it('falls back to the first standalone 6-digit number when there is no BIN label', () => {
    const rawText = 'Some card text with 123456 somewhere in the middle';
    expect(extractFields(rawText).bin).toBe('123456');
  });

  it('accepts "ID" as an alternative label for member ID', () => {
    const rawText = 'BIN: 003858 ID: ABC12345';
    expect(extractFields(rawText).memberId).toBe('ABC12345');
  });

  it('returns empty strings for fields it cannot find, instead of throwing', () => {
    expect(extractFields('completely unrelated text with no card fields')).toEqual({
      bin: '',
      pcn: '',
      grp: '',
      memberId: '',
    });
  });

  it('handles empty or missing OCR text', () => {
    expect(extractFields('')).toEqual({ bin: '', pcn: '', grp: '', memberId: '' });
    expect(extractFields(undefined)).toEqual({ bin: '', pcn: '', grp: '', memberId: '' });
  });
});
