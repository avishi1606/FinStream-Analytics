/** PSP options for financial action report uploads and fee % table. */
export const PAYMENT_GATEWAYS = [
  { id: 'checkout', label: 'Checkout', match: ['checkout', 'checkout.com'] },
  { id: 'triple_a', label: 'Triple A', match: ['triple_a', 'triple a', 'triplea', 'triple-a'] },
  { id: 'payabl', label: 'Payabl', match: ['payabl'] },
  { id: 'nuvei', label: 'Nuvei', match: ['nuvei'] },
  { id: 'razorpay', label: 'Razorpay', match: ['razorpay', 'razor_pay'] },
] as const;

export type PaymentGatewayId = (typeof PAYMENT_GATEWAYS)[number]['id'];

export function normalizeGatewayToken(value: string): string {
  return value.trim().toLowerCase().replace(/\s+/g, '_');
}

export function gatewayMatchesRow(gatewayId: PaymentGatewayId, rowGateway: string): boolean {
  const norm = normalizeGatewayToken(rowGateway);
  const def = PAYMENT_GATEWAYS.find((g) => g.id === gatewayId);
  if (!def) return false;
  return def.match.some(
    (m) => normalizeGatewayToken(m) === norm || norm.includes(normalizeGatewayToken(m)),
  );
}

export function formatPostDateDdMmYy(isoDate: string): string {
  const d = new Date(`${isoDate}T12:00:00.000Z`);
  const day = String(d.getUTCDate()).padStart(2, '0');
  const month = String(d.getUTCMonth() + 1).padStart(2, '0');
  const year = String(d.getUTCFullYear()).slice(-2);
  return `${day}/${month}/${year}`;
}
