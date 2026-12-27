import { date } from './format.js';

export const DATE_FIELDS = [
  { key: 'poDate', label: 'PO date' },
  { key: 'eta', label: 'Expected arrival' },
  { key: 'invDate', label: 'Invoice date' },
  { key: 'dnDate', label: 'Delivery note date' },
];
export const fieldLabel = (key) => DATE_FIELDS.find((f) => f.key === key)?.label ?? key;

const PAST = [
  { key: 'last7', label: 'Last 7 days' }, { key: 'last30', label: 'Last 30 days' }, { key: 'last90', label: 'Last 90 days' },
];
const NEXT = [
  { key: 'next7', label: 'Next 7 days' }, { key: 'next30', label: 'Next 30 days' }, { key: 'next90', label: 'Next 90 days' },
];
// only arrivals lie in the future
export const periodsFor = (field) => [
  { key: '', label: 'All dates' }, { key: 'today', label: 'Today' },
  ...(field === 'eta' ? NEXT : PAST),
  { key: 'month', label: 'This month' }, { key: 'prevMonth', label: 'Last month' },
  ...(field === 'eta' ? [{ key: 'nextMonth', label: 'Next month' }] : []),
  { key: 'quarter', label: 'This quarter' }, { key: 'year', label: 'This year' }, { key: 'prevYear', label: 'Last year' },
  { key: 'custom', label: 'Custom range' },
];

const iso = (d) => `${d.getFullYear()}-${String(d.getMonth() + 1).padStart(2, '0')}-${String(d.getDate()).padStart(2, '0')}`;

export function periodRange(key, now = new Date()) {
  const y = now.getFullYear(), m = now.getMonth(), d = now.getDate();
  const r = (a, b) => ({ from: iso(a), to: iso(b) });
  const n = Number(key.match(/^(?:last|next)(\d+)$/)?.[1]);
  if (key === 'today') return r(now, now);
  if (key.startsWith('last') && n) return r(new Date(y, m, d - n + 1), now);
  if (key.startsWith('next') && n) return r(now, new Date(y, m, d + n - 1));
  if (key === 'month') return r(new Date(y, m, 1), new Date(y, m + 1, 0));
  if (key === 'prevMonth') return r(new Date(y, m - 1, 1), new Date(y, m, 0));
  if (key === 'nextMonth') return r(new Date(y, m + 1, 1), new Date(y, m + 2, 0));
  if (key === 'quarter') { const q = m - (m % 3); return r(new Date(y, q, 1), new Date(y, q + 3, 0)); }
  if (key === 'year') return r(new Date(y, 0, 1), new Date(y, 11, 31));
  if (key === 'prevYear') return r(new Date(y - 1, 0, 1), new Date(y - 1, 11, 31));
  return { from: '', to: '' };
}

// a range typed backwards still works
export const orderRange = (from, to) => (from && to && from > to ? [to, from] : [from, to]);

export function rangeText(a, b) {
  const [from, to] = orderRange(a, b);
  if (from && to) return from === to ? date(from) : `${date(from)} – ${date(to)}`;
  return from ? `from ${date(from)}` : `up to ${date(to)}`;
}
