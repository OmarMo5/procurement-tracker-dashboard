import { orderRange } from './dates.js';
// All dashboard calculations. Pure functions over the parsed sheet lines (read-only).

export const DEFAULT_FX = { SAR: 1, USD: 3.75, EUR: 4.05, GBP: 4.75, AED: 1.021, CNY: 0.52, EGP: 0.075 };

const DAY = 86400000;
const sum = (arr, f) => arr.reduce((a, x) => a + (Number(f(x)) || 0), 0);
const anyNum = (arr, f) => arr.some((x) => typeof f(x) === 'number');
const first = (arr, f) => { for (const x of arr) { const v = f(x); if (v) return v; } return ''; };
const uniq = (arr) => [...new Set(arr.filter(Boolean))];

export const isCancelled = (s) => /cancel|ملغ/i.test(s || '');
export const isDone = (s) => /closed|complete|delivered|done|cancel|مغلق|مكتمل|ملغ/i.test(s || '');

export function daysUntil(isoDate, today) {
  if (!isoDate) return null;
  const t = Date.UTC(today.getFullYear(), today.getMonth(), today.getDate());
  return Math.round((Date.parse(isoDate) - t) / DAY);
}

export function rateOf(fx, cur) { return fx[cur] ?? 1; }

export function filterItems(items, f) {
  const [from, to] = orderRange(f.from, f.to);
  const inRange = (it) => { const d = it[f.dateField]; return !!d && (!from || d >= from) && (!to || d <= to); };
  // a PO is kept whole when any of its lines falls in the range, so its totals stay complete
  const datedPOs = from || to ? new Set(items.filter((it) => it.poNum && inRange(it)).map((it) => it.poNum.trim())) : null;
  const q = (f.search || '').trim().toLowerCase();
  return items.filter((it) =>
    (!datedPOs || (it.poNum ? datedPOs.has(it.poNum.trim()) : inRange(it))) &&
    (!f.category || it.category === f.category) &&
    (!f.system || it.system === f.system) &&
    (!f.supplier || it.supplier === f.supplier) &&
    (!f.currency || it.currency === f.currency) &&
    (!q || [it.poNum, it.pn, it.description, it.supplier, it.system, it.pr, it.invNum, it.dnNum, it.erpPo]
      .some((v) => String(v || '').toLowerCase().includes(q))));
}

const HOLD = /\bhold\b/i;
const LICENCE = /licen[cs]e|^shipping$/i; // nothing physical arrives, so no delivery note is expected
const INCLUDED = /includ/i;               // covered by the document of another item
// a document number, not just a date such as "to site 5/31/2026"
const hasNo = (s) => /\d/.test(String(s || '').replace(/\b\d{1,2}[/.-]\d{1,2}[/.-]\d{2,4}\b/g, ''));
// one cell can hold several numbers ("623603 623604"): list each once
const docList = (values) => uniq(values.filter(hasNo).flatMap((v) => v.split(/[\s,]+/).filter(hasNo)));

const addDays = (today, n) => new Date(Date.UTC(today.getFullYear(), today.getMonth(), today.getDate() + n)).toISOString().slice(0, 10);

// Works out, for every sheet line, its share of the PO value and where it stands.
// A PO mixes delivered, unpaid and on-hold items, so everything is decided per line and then added up.
export function prepareLines(items, today) {
  const groups = new Map();
  for (const it of items) { const k = it.poNum ? it.poNum.trim() : `row ${it.row}`; groups.set(k, [...(groups.get(k) ?? []), it]); }
  const out = new Map();
  for (const lines of groups.values()) {
    const poDeleted = lines.some((l) => /\bdeleted\b/i.test(l.poStatus || ''));
    const isItem = (l) => l.qty != null || l.total > 0;
    const gross = sum(lines, (l) => Math.max(l.total || 0, 0));
    let value = sum(lines, (l) => l.quoteTotal), valueSource = 'Total Quote& PO';
    if (!value) { value = sum(lines, (l) => l.total); valueSource = 'Total'; }
    const listed = sum(lines, (l) => l.total);
    // discounts are spread over the items, so supplied + remaining always equals the PO value
    const qtyAll = sum(lines, (l) => (l.qty > 0 ? l.qty : 0));
    const priced = lines.filter(isItem).length || lines.length;
    for (const l of lines) {
      const item = isItem(l);
      const weight = gross ? Math.max(l.total || 0, 0) / gross : qtyAll ? Math.max(l.qty || 0, 0) / qtyAll : item || priced === lines.length ? 1 / priced : 0;
      const value1 = value * weight;
      // "Total Qty" is sometimes left empty although "Qty Delivered" is filled
      const got = Math.max(l.totalQty || 0, l.qtyDelivered || 0);
      const licence = LICENCE.test(l.deliveredText || '');
      const arrived = got > 0 || licence;
      const recorded = licence ? 1 : l.qty > 0 ? Math.min(got / l.qty, 1) : arrived ? 1 : 0;

      const status = l.lastStatus || '';
      const closed = /closed|complete/i.test(status);
      // a closed line is complete, even if its parts were delivered inside another item and never recorded
      const share = closed ? 1 : recorded;
      const restCancelled = /remaining\s+cancel/i.test(status);
      const cancelled = isCancelled(status) && !restCancelled;
      const deleted = !cancelled && poDeleted;
      const onHold = !cancelled && !deleted && !arrived && [l.poNum, status, l.status, l.poStatus, l.sentToSupplierText, l.invNum, l.invDateText, l.dnNum, l.dnDateText].some((v) => HOLD.test(v || ''));
      const open = item && !cancelled && !deleted && !onHold && !closed && !restCancelled && share < 1;
      const awaitingPay = open && /waiting\s+payment/i.test(status);
      // unpaid items are never late, until a date is typed in their ETA cell
      const etaIfPaid = open && !l.etaTyped && (awaitingPay || l.payToday);
      const eta = etaIfPaid ? (l.leadDays ? addDays(today, l.leadDays) : null) : l.eta;

      const live = arrived && !cancelled && !deleted;
      const included = INCLUDED.test(`${l.invNum} ${l.dnNum}`);
      const invNo = hasNo(l.invNum), dnNo = hasNo(l.dnNum);
      out.set(l, {
        ...l, isItem: item, net: value1, netReceived: value1 * share, netRemaining: value1 * (1 - share), netArrived: value1 * recorded,
        arrivedQty: licence ? l.qty || 0 : l.qty > 0 ? Math.min(got, l.qty) : got,
        // nothing more than was ordered counts, so ordered = delivered + remaining
        got: licence || closed ? l.qty || got : Math.min(got, l.qty ?? got), left: licence || closed ? 0 : Math.max((l.qty || 0) - got, 0),
        arrived, cancelled, deleted, onHold, restCancelled, open, awaitingPay, etaIfPaid, eta, sheetEta: l.eta, valueSource, estimated: !gross && value > 0 && share > 0,
        missInv: live && !included && (!invNo || !l.invDate) ? (!invNo && !l.invDate ? 'both' : !invNo ? 'number' : 'date') : '',
        missDn: live && !included && !licence && !LICENCE.test(l.dnNum || '') && (!dnNo || !l.dnDate) ? (!dnNo && !l.dnDate ? 'both' : !dnNo ? 'number' : 'date') : '',
        poTotal: value, poListed: listed, explained: !!l.discountRow,
      });
    }
  }
  return items.map((it) => out.get(it));
}

const missingText = (lines, f) => {
  const k = new Set(lines.map((l) => l[f]).filter(Boolean));
  if (!k.size) return '';
  if (k.size === 1) return { both: 'No number or date', number: 'No number', date: 'No date' }[[...k][0]];
  return k.has('both') || (k.has('number') && k.has('date')) ? 'Number or date missing' : '';
};

function groupByPO(lines) {
  const g = new Map();
  for (const l of lines) if (l.poNum) { const k = l.poNum.trim(); g.set(k, [...(g.get(k) ?? []), l]); }
  return g;
}

function makePO(poNum, lines, fx, today, alertDays, parked = '') {
  const currency = first(lines, (l) => l.currency) || 'SAR';
  const rate = rateOf(fx, currency);
  const cut = (l) => l.restCancelled; // only the delivered part of these lines is still valid
  const received = parked === 'Cancelled' && lines.every(cut) ? 0 : sum(lines, (l) => l.netReceived);
  const remainingValue = parked ? sum(lines, (l) => l.netRemaining) : sum(lines, (l) => (cut(l) ? 0 : l.netRemaining));
  const value = received + remainingValue;
  const qty = sum(lines, (l) => (cut(l) ? (parked ? l.left : l.got) : l.qty));
  const delivered = parked && lines.every(cut) ? 0 : sum(lines, (l) => l.got);
  const remainingQty = parked ? sum(lines, (l) => l.left) : sum(lines, (l) => (cut(l) ? 0 : l.left));

  const lastStatus = first(lines, (l) => l.isItem && l.lastStatus) || first(lines, (l) => l.lastStatus);
  // only items that are paid for and not delivered can be late or about to arrive
  const due = parked ? [] : lines.filter((l) => l.open && !l.etaIfPaid && l.eta);
  const pay = parked ? [] : lines.filter((l) => l.awaitingPay);
  const cond = parked ? [] : lines.filter((l) => l.open && l.etaIfPaid);
  const noInv = parked ? [] : lines.filter((l) => l.missInv), noDn = parked ? [] : lines.filter((l) => l.missDn);
  const etas = uniq(due.map((l) => l.eta)).sort();
  const payEta = uniq(cond.map((l) => l.eta)).sort().pop() || null; // the last item to arrive
  const eta = etas[0] || payEta || (parked ? null : uniq(lines.map((l) => l.eta)).sort()[0]) || null;
  const etaDays = daysUntil(eta, today);
  const etaState = !etas.length ? null : etaDays < 0 ? 'overdue' : etaDays <= alertDays ? 'soon' : null;
  const fullyReceived = value ? remainingValue <= 0.005 * value : qty > 0 && remainingQty <= 0;
  const sar = (arr, f) => sum(arr, f) * rate;

  return {
    poNum, key: poNum + parked, lines, parked, currency, rate, value, valueSAR: value * rate, valueSource: lines[0].valueSource,
    received, receivedSAR: received * rate, remainingValue, remainingSAR: remainingValue * rate,
    estimated: lines.some((l) => l.estimated), qty, delivered, remainingQty,
    pct: value ? received / value : qty ? delivered / qty : 0,
    supplier: first(lines, (l) => l.supplier), systems: uniq(lines.map((l) => l.system)),
    categories: uniq(lines.map((l) => l.category)), market: first(lines, (l) => l.market),
    poDate: first(lines, (l) => l.poDate) || null, erpPo: first(lines, (l) => l.erpPo),
    paymentTerms: first(pay, (l) => l.paymentTerms) || first(lines, (l) => l.paymentTerms),
    lastStatus, status: first(lines, (l) => l.status), poStatus: first(lines, (l) => l.poStatus),
    invNums: docList(lines.map((l) => l.invNum)), dnNums: docList(lines.map((l) => l.dnNum)),
    eta, etaDays, etaState, etaIfPaid: !etas.length && cond.length > 0, noLeadTime: !etas.length && cond.length > 0 && !payEta,
    fullyReceived, arrived: lines.some((l) => l.arrived), done: isDone(lastStatus),
    awaitingPay: pay.length > 0, payLines: pay.length, payValue: sum(pay, (l) => l.netRemaining), paySAR: sar(pay, (l) => l.netRemaining),
    payEta: uniq(pay.map((l) => l.eta)).sort().pop() || null, payDays: Math.max(0, ...pay.map((l) => l.leadDays || 0)) || null,
    leadTime: first(pay, (l) => l.leadTime), payDate: first(pay.filter((l) => !l.payToday), (l) => l.advPaymentDate || l.swiftDate) || null,
    dueLines: due.filter((l) => daysUntil(l.eta, today) <= alertDays).length,
    noInvLines: noInv.length, noInvWhat: missingText(noInv, 'missInv'), noInvValue: sum(noInv, (l) => l.netArrived), noInvSAR: sar(noInv, (l) => l.netArrived),
    noDnLines: noDn.length, noDnWhat: missingText(noDn, 'missDn'), noDnValue: sum(noDn, (l) => l.netArrived), noDnSAR: sar(noDn, (l) => l.netArrived),
    itemCount: lines.filter((l) => l.isItem).length,
    poTotal: lines[0].poTotal, poListed: lines[0].poListed, explained: lines[0].explained, discountRow: lines[0].discountRow,
    firstRow: Math.min(...lines.map((l) => l.row)),
  };
}

// Live POs, and what is cancelled, on hold or deleted kept completely apart.
export function buildPOs(lines, fx, today, alertDays) {
  const live = [], parked = [];
  for (const [poNum, all] of groupByPO(lines)) {
    const real = all.filter((l) => l.isItem);
    const cancelled = all.filter((l) => l.cancelled), hold = all.filter((l) => l.onHold), deleted = all.filter((l) => l.deleted), rest = all.filter((l) => l.restCancelled && !l.deleted && l.isItem && l.left > 0);
    const active = all.filter((l) => !l.cancelled && !l.onHold && !l.deleted);
    const activeReal = active.some((l) => l.isItem) || !real.length;
    if (active.length && activeReal) live.push(makePO(poNum, active, fx, today, alertDays));
    if (cancelled.length) parked.push(makePO(poNum, cancelled, fx, today, alertDays, 'Cancelled'));
    if (rest.length) parked.push(makePO(poNum, rest, fx, today, alertDays, 'Cancelled'));
    if (hold.length) parked.push(makePO(poNum, hold, fx, today, alertDays, 'On hold'));
    if (deleted.length) parked.push(makePO(poNum, deleted, fx, today, alertDays, 'Deleted'));
  }
  const byValue = (a, b) => b.valueSAR - a.valueSAR;
  return { live: live.sort(byValue), parked: parked.sort(byValue) };
}

// `items` must come from prepareLines()
export function buildModel(items, { fx, today = new Date(), alertDays = 5 }) {
  const { live, parked } = buildPOs(items, fx, today, alertDays);
  const activeItems = items.filter((i) => !i.cancelled && !i.onHold && !i.deleted);

  const byCurrency = {};
  for (const p of live) {
    const c = (byCurrency[p.currency] ??= { currency: p.currency, rate: p.rate, count: 0, value: 0, received: 0, remaining: 0, valueSAR: 0 });
    c.count++; c.value += p.value; c.received += p.received; c.remaining += p.remainingValue; c.valueSAR += p.valueSAR;
  }

  const totalSAR = sum(live, (p) => p.valueSAR);
  const receivedSAR = sum(live, (p) => p.receivedSAR);
  const remainingSAR = sum(live, (p) => p.remainingSAR);
  const qty = sum(live, (p) => p.qty);
  const delivered = sum(live, (p) => p.delivered);
  const remainingQty = sum(live, (p) => p.remainingQty);

  // POs whose total in the sheet differs from the sum of their lines, with no discount row that explains it
  const mismatched = live.filter((p) => !p.explained && p.poListed && Math.abs(p.poTotal - p.poListed) > Math.max(1, p.poTotal * 0.01));
  const awaitingPay = live.filter((p) => p.awaitingPay);
  const noInv = live.filter((p) => p.noInvLines);
  const noDn = live.filter((p) => p.noDnLines);
  const soon = live.filter((p) => p.etaState === 'soon').sort((a, b) => a.etaDays - b.etaDays);
  const overdue = live.filter((p) => p.etaState === 'overdue').sort((a, b) => a.etaDays - b.etaDays);

  // lines not yet on a PO
  const noPo = activeItems.filter((i) => !i.poNum && i.isItem);

  // by system (SAR)
  const sys = new Map();
  for (const p of live) {
    const share = 1 / Math.max(p.systems.length, 1);
    for (const s of p.systems.length ? p.systems : ['—']) {
      const r = sys.get(s) ?? { name: s, received: 0, remaining: 0, total: 0, count: 0 };
      r.received += p.receivedSAR * share; r.remaining += p.remainingSAR * share; r.total += p.valueSAR * share; r.count++;
      sys.set(s, r);
    }
  }
  const bySystem = [...sys.values()].sort((a, b) => b.total - a.total);

  const sup = new Map();
  for (const p of live) {
    const k = p.supplier || 'Unspecified';
    const r = sup.get(k) ?? { name: k, total: 0, received: 0, count: 0, late: 0 };
    r.total += p.valueSAR; r.received += p.receivedSAR; r.count++; if (p.etaState === 'overdue') r.late++;
    sup.set(k, r);
  }
  const bySupplier = [...sup.values()].sort((a, b) => b.total - a.total);

  // monthly PO value trend
  const months = new Map();
  for (const p of live) {
    if (!p.poDate) continue;
    const m = p.poDate.slice(0, 7);
    const r = months.get(m) ?? { month: m, value: 0, count: 0 };
    r.value += p.valueSAR; r.count++; months.set(m, r);
  }
  const trend = [...months.values()].sort((a, b) => a.month.localeCompare(b.month));

  const statusDist = countBy(activeItems.filter((i) => i.isItem), (i) => i.lastStatus || 'No status');

  // stage funnel
  const funnel = [
    { key: 'po', label: 'POs issued', value: live.length },
    { key: 'sent', label: 'Sent to supplier', value: live.filter((p) => p.lines.some((l) => l.sentToSupplier || l.sentToSupplierText)).length },
    { key: 'dn', label: 'Arrived (all or part)', value: live.filter((p) => p.arrived).length },
    { key: 'inv', label: 'Invoiced (INV)', value: live.filter((p) => p.invNums.length).length },
    { key: 'full', label: 'Fully supplied', value: live.filter((p) => p.fullyReceived).length },
  ];

  return {
    live, parked, cancelled: parked.filter((p) => p.parked === 'Cancelled'), onHold: parked.filter((p) => p.parked === 'On hold'), deleted: parked.filter((p) => p.parked === 'Deleted'), byCurrency: Object.values(byCurrency).sort((a, b) => b.valueSAR - a.valueSAR),
    totalSAR, receivedSAR, remainingSAR, supplyPct: totalSAR ? receivedSAR / totalSAR : 0,
    qty, delivered, remainingQty, qtyPct: qty ? delivered / qty : 0,
    awaitingPay, payLines: sum(awaitingPay, (p) => p.payLines), paySAR: sum(awaitingPay, (p) => p.paySAR), soon, overdue,
    noInv, noInvLines: sum(noInv, (p) => p.noInvLines), noInvSAR: sum(noInv, (p) => p.noInvSAR),
    noDn, noDnLines: sum(noDn, (p) => p.noDnLines), noDnSAR: sum(noDn, (p) => p.noDnSAR),
    mismatched, noPo, bySystem, bySupplier, trend, statusDist, funnel,
    estimatedCount: live.filter((p) => p.estimated).length,
    unknownCurrencies: Object.keys(byCurrency).filter((c) => fx[c] == null),
  };
}

function countBy(arr, f) {
  const m = new Map();
  for (const x of arr) { const k = f(x); m.set(k, (m.get(k) || 0) + 1); }
  return [...m].map(([name, value]) => ({ name, value })).sort((a, b) => b.value - a.value);
}

export function toCSV(rows, cols) {
  const esc = (v) => { const s = String(v ?? ''); return /[",\n]/.test(s) ? `"${s.replace(/"/g, '""')}"` : s; };
  return '\uFEFF' + [cols.map((c) => esc(c.label)).join(','), ...rows.map((r) => cols.map((c) => esc(c.csv ? c.csv(r) : r[c.key])).join(','))].join('\n');
}
