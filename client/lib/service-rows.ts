/**
 * How many cards each row holds on wide screens: as few rows of at most five as fit them, as even as
 * possible, the shorter rows first. Nine → 4 + 5 (the design), seven → 3 + 4, eleven → 3 + 4 + 4,
 * thirteen → 4 + 4 + 5: every row is full, so a new service never leaves a hole at the end.
 */
export function balancedRows(n: number): number[] {
  if (n <= 0) return [];
  const count = Math.ceil(n / 5);
  const base = Math.floor(n / count);
  const longer = n % count;
  return Array.from({ length: count }, (_, r) => (r < count - longer ? base : base + 1));
}
