// Fee schedule: a base price per visit type that covers the first 30 minutes,
// then a per-minute rate after that. Insured patients get a discount.
const BASE_CENTS: Record<string, number> = {
  'new-patient': 18000,
  'follow-up': 11000,
  telehealth: 7500,
  procedure: 26000,
};
const INCLUDED_MINUTES = 30;
const EXTRA_MINUTE_CENTS = 250;
const INSURED_DISCOUNT = 0.4;

const LABELS: Record<string, string> = {
  'new-patient': 'New patient visit',
  'follow-up': 'Follow-up visit',
  telehealth: 'Telehealth visit',
  procedure: 'Procedure visit',
};

export function estimate(visitType: string, durationMinutes: number, insured: boolean) {
  const base = BASE_CENTS[visitType] ?? BASE_CENTS['follow-up'];
  const lines = [{ label: `${LABELS[visitType] || 'Visit'} (first ${INCLUDED_MINUTES} min)`, cents: base }];
  const extraMinutes = Math.max(0, durationMinutes - INCLUDED_MINUTES);
  if (extraMinutes > 0) {
    lines.push({ label: `${extraMinutes} extra minutes`, cents: extraMinutes * EXTRA_MINUTE_CENTS });
  }
  const subtotal = lines.reduce((sum, line) => sum + line.cents, 0);
  if (insured) {
    lines.push({ label: `Insurance discount (${INSURED_DISCOUNT * 100}%)`, cents: -Math.round(subtotal * INSURED_DISCOUNT) });
  }
  const totalCents = lines.reduce((sum, line) => sum + line.cents, 0);
  return { lines, totalCents, insured };
}
