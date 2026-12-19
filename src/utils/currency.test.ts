import { describe, expect, it } from 'vitest';
import {
  formatInr,
  formatShortInr,
  getStandardIncrementRupees,
} from './currency';

describe('currency utilities (INR Rupees)', () => {
  it('formats crores and lakhs accurately from integer Rupees', () => {
    expect(formatInr(1_200_000_000)).toBe('₹120.00 Cr');
    expect(formatInr(20_000_000)).toBe('₹2.00 Cr');
    expect(formatInr(7_500_000)).toBe('₹75 Lakh');
    expect(formatInr(3_000_000)).toBe('₹30 Lakh');
    expect(formatShortInr(15_000_000)).toBe('₹1.5Cr');
    expect(formatShortInr(5_000_000)).toBe('₹50L');
  });

  it('computes standard auction increments across Rupee tiers', () => {
    expect(getStandardIncrementRupees(5_000_000)).toBe(500_000);
    expect(getStandardIncrementRupees(15_000_000)).toBe(1_000_000);
    expect(getStandardIncrementRupees(30_000_000)).toBe(2_000_000);
    expect(getStandardIncrementRupees(70_000_000)).toBe(2_500_000);
    expect(getStandardIncrementRupees(120_000_000)).toBe(5_000_000);
  });
});
