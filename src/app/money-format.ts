/** Format an API DECIMAL amount without converting it to a floating point number. */
export function formatMoney(value: string | number | null | undefined): string {
  if (value === null || value === undefined) return '';
  const raw = String(value).trim();
  const match = /^(-?)(\d+)(?:\.(\d+))?$/.exec(raw);
  if (!match) return raw;
  return `${match[1]}${match[2]!.replace(/\B(?=(\d{3})+(?!\d))/g, ',')}.${(match[3] ?? '').padEnd(2, '0')}`;
}
