export function isServiceWindowActive(
  lastCustomerMessageAt: Date | null,
  referenceDate = new Date()
): boolean {
  if (!lastCustomerMessageAt) return false;
  const elapsedMs = referenceDate.getTime() - lastCustomerMessageAt.getTime();
  return elapsedMs >= 0 && elapsedMs <= 24 * 60 * 60 * 1000;
}

