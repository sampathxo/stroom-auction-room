export const LAKH_IN_RUPEES = 100_000;
export const CRORE_IN_RUPEES = 10_000_000;

export function lakhsToRupees(lakhs: number): number {
  return Math.round(lakhs * LAKH_IN_RUPEES);
}

export function rupeesToLakhs(rupees: number): number {
  return Math.round(rupees / LAKH_IN_RUPEES);
}

/**
 * Formats an integer INR rupee amount into readable Indian cricket auction display:
 * - 1_200_000_000 -> "₹120.00 Cr"
 * - 20_000_000    -> "₹2.00 Cr"
 * - 7_500_000     -> "₹75 Lakh"
 */
export function formatInr(amountInRupees: number): string {
  if (!Number.isFinite(amountInRupees) || amountInRupees <= 0) {
    return '₹0 Lakh';
  }
  if (amountInRupees >= CRORE_IN_RUPEES) {
    const crores = amountInRupees / CRORE_IN_RUPEES;
    return `₹${crores.toFixed(2)} Cr`;
  }
  const lakhs = amountInRupees / LAKH_IN_RUPEES;
  return `₹${Math.round(lakhs)} Lakh`;
}

export function formatShortInr(amountInRupees: number): string {
  if (!Number.isFinite(amountInRupees) || amountInRupees <= 0) {
    return '₹0L';
  }
  if (amountInRupees >= CRORE_IN_RUPEES) {
    const crores = amountInRupees / CRORE_IN_RUPEES;
    const formatted = Number.isInteger(crores)
      ? crores.toString()
      : crores.toFixed(2).replace(/\.?0+$/, '');
    return `₹${formatted}Cr`;
  }
  return `₹${Math.round(amountInRupees / LAKH_IN_RUPEES)}L`;
}

/**
 * Standard mega-auction bid increment ladder (returns Rupees).
 */
export function getStandardIncrementRupees(currentBidInRupees: number): number {
  if (currentBidInRupees < 10_000_000) return 500_000; // +₹5L below ₹1Cr
  if (currentBidInRupees < 20_000_000) return 1_000_000; // +₹10L ₹1Cr–₹2Cr
  if (currentBidInRupees < 50_000_000) return 2_000_000; // +₹20L ₹2Cr–₹5Cr
  if (currentBidInRupees < 100_000_000) return 2_500_000; // +₹25L ₹5Cr–₹10Cr
  return 5_000_000; // +₹50L above ₹10Cr
}

export const QUICK_INCREMENT_OPTIONS_RUPEES = [
  500_000,
  1_000_000,
  2_000_000,
  2_500_000,
  5_000_000,
  10_000_000,
] as const;
