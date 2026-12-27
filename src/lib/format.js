const nf0 = new Intl.NumberFormat('en-US', { maximumFractionDigits: 0 });
const nf2 = new Intl.NumberFormat('en-US', { minimumFractionDigits: 2, maximumFractionDigits: 2 });

export const num = (n) => (n == null || isNaN(n) ? '—' : nf0.format(n));
export const money = (n) => (n == null || isNaN(n) ? '—' : nf2.format(n));

export function compact(n) {
  if (n == null || isNaN(n)) return '—';
  const a = Math.abs(n);
  if (a >= 1e9) return (n / 1e9).toFixed(2) + 'B';
  if (a >= 1e6) return (n / 1e6).toFixed(2) + 'M';
  if (a >= 1e3) return (n / 1e3).toFixed(1) + 'K';
  return nf0.format(n);
}

export const pct = (x, d = 1) => (x == null || isNaN(x) ? '—' : (x * 100).toFixed(d) + '%');

const MONTHS = ['Jan', 'Feb', 'Mar', 'Apr', 'May', 'Jun', 'Jul', 'Aug', 'Sep', 'Oct', 'Nov', 'Dec'];
export function date(iso) {
  if (!iso) return '—';
  const [y, m, d] = iso.split('-').map(Number);
  return `${d} ${MONTHS[m - 1]} ${y}`;
}
export function monthLabel(ym) {
  const [y, m] = ym.split('-').map(Number);
  return `${MONTHS[m - 1]} ${String(y).slice(2)}`;
}
export function timeAgo(isoTs, now = Date.now()) {
  if (!isoTs) return '—';
  const s = Math.max(0, Math.round((now - Date.parse(isoTs)) / 1000));
  if (s < 10) return 'just now';
  if (s < 60) return `${s}s ago`;
  if (s < 3600) return `${Math.round(s / 60)}m ago`;
  if (s < 86400) return `${Math.round(s / 3600)}h ago`;
  return `${Math.round(s / 86400)}d ago`;
}
export const days = (n) => `${n} ${Math.abs(n) === 1 ? 'day' : 'days'}`;
export const CUR_SYMBOL = { SAR: 'SAR', USD: '$', EUR: '€', GBP: '£', AED: 'AED', CNY: '¥', EGP: 'E£' };
export const CUR_NAME = { SAR: 'Saudi Riyal', USD: 'US Dollar', EUR: 'Euro', GBP: 'British Pound', AED: 'UAE Dirham', CNY: 'Chinese Yuan', EGP: 'Egyptian Pound' };
