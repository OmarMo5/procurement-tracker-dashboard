// Reads the workbook (READ-ONLY) and turns the "Qiddiyah Water Theme Park" sheet
// into clean, typed line items. Nothing is ever written back to the source file.
import * as XLSX from 'xlsx';

// field -> accepted header spellings (normalised: lowercase, letters/digits only)
const FIELDS = {
  category: ['category', 'categor', 'cat'],
  system: ['systemname', 'system'],
  lastStatus: ['laststatus'],
  pn: ['pn', 'partnumber', 'partno'],
  description: ['description', 'desc'],
  qty: ['qty', 'quantity'],
  unitPrice: ['unitprice'],
  total: ['total', 'totalprice'],
  currency: ['currncy', 'curruncy', 'currency', 'curr', 'currancy'],
  pr: ['pr', 'prnum', 'prno'],
  prDate: ['prdate'],
  quoteTotal: ['totalquotepo', 'totalquoteandpo', 'totalpo', 'povalue'],
  paymentTerms: ['paymentterms', 'payment'],
  leadTime: ['leadtime'],
  days: ['days'],
  shipping: ['shipping'],
  market: ['market'],
  supplier: ['supplier', 'vendor'],
  poNum: ['ponum', 'pono', 'ponumber'],
  poDate: ['podate'],
  erpPo: ['erppo'],
  erpPoDate: ['erppodate'],
  poStatus: ['postatus'],
  sentToSupplier: ['senttosupplier'],
  advPaymentDate: ['ifdateofadvpayment', 'advpaymentdate'],
  swiftDate: ['swiftdate'],
  eta: ['eta'],
  amDate: ['amdate'],
  invNum: ['invnum', 'invno', 'invoicenum', 'invoiceno', 'inv'],
  invDate: ['invdate', 'invoicedate'],
  qtyDelivered: ['qtydelivered'],
  systemReceived: ['systemreceived'],
  grn: ['grn'],
  totalQty: ['totalqty'],
  dnNum: ['dnnum', 'dnno', 'dn'],
  dnDate: ['dndate'],
  valueReceived: ['valuereceived'],
  remainingQty: ['remainingqty'],
  remainingValue: ['remainingvalue'],
  status: ['status'],
};

// columns the figures are worked out from, by the name people see in the sheet
const NEEDED = {
  system: 'System Name', lastStatus: 'Last Status', qty: 'QTY', total: 'Total', currency: 'Currency', quoteTotal: 'Total Quote & PO', days: 'Days',
  supplier: 'Supplier', poNum: 'PO Num', poDate: 'PO Date', advPaymentDate: 'If Date Of ADV Payment', eta: 'ETA', qtyDelivered: 'QTY Delivered',
  valueReceived: 'Value Received', invNum: 'INV Num', invDate: 'INV Date', dnNum: 'DN Num', dnDate: 'DN Date',
};

const NUMERIC = new Set(['qty', 'unitPrice', 'total', 'quoteTotal', 'days', 'qtyDelivered', 'totalQty', 'valueReceived', 'remainingQty', 'remainingValue']);
const DATES = new Set(['prDate', 'poDate', 'erpPoDate', 'sentToSupplier', 'advPaymentDate', 'swiftDate', 'eta', 'amDate', 'invDate', 'dnDate']);
// PO-level fields that are safe to carry to the following lines of the same PO
const PO_LEVEL = ['poNum', 'supplier', 'currency', 'poDate', 'erpPo', 'erpPoDate', 'poStatus', 'eta', 'invNum', 'invDate', 'dnNum', 'dnDate', 'market', 'paymentTerms', 'shipping'];

const norm = (s) => String(s ?? '').toLowerCase().replace(/[^a-z0-9]/g, '');

function toNumber(v) {
  if (v == null || v === '') return null;
  if (typeof v === 'number') return Number.isFinite(v) ? v : null;
  // "7\n542 In Transit": what is still on its way has not been delivered
  const all = String(v).split(/[\r\n]+/).map((x) => x.trim()).filter(Boolean);
  const parts = all.filter((x) => !/transit/i.test(x));
  if (!parts.length) return null;
  if (parts.length < all.length) return toNumber(parts.join('\n'));
  // several deliveries typed in one cell, one per line ("176\n3"): add them up
  if (parts.length > 1) {
    if (/return/i.test(String(v))) return null; // returned goods are not a delivered quantity
    const nums = parts.map(toNumber).filter((n) => n != null);
    return nums.length ? nums.reduce((a, b) => a + b, 0) : null;
  }
  const s = String(v).replace(/[,\s]/g, '').replace(/[^\d.\-]/g, '');
  if (!s || s === '-' || s === '.') return null;
  const n = Number(s);
  return Number.isFinite(n) ? n : null;
}

const iso = (d) => (d instanceof Date && !isNaN(d) ? d.toISOString().slice(0, 10) : null);

function toDate(v) {
  if (v == null || v === '') return null;
  if (v instanceof Date) return iso(v);
  if (typeof v === 'number' && v > 20000 && v < 80000) {
    const p = XLSX.SSF.parse_date_code(v);
    return p ? iso(new Date(Date.UTC(p.y, p.m - 1, p.d))) : null;
  }
  const s = String(v);
  let m = s.match(/(\d{4})-(\d{1,2})-(\d{1,2})/);
  if (m) return iso(new Date(Date.UTC(+m[1], +m[2] - 1, +m[3])));
  m = s.match(/(\d{1,2})[\/.\-](\d{1,2})[\/.\-](\d{2,4})/); // sheet uses M/D/YYYY
  if (m) {
    let [, a, b, y] = m.map(Number);
    if (y < 100) y += 2000;
    let month = a, day = b;
    if (a > 12 && b <= 12) { month = b; day = a; }
    return iso(new Date(Date.UTC(y, month - 1, day)));
  }
  return null;
}

const text = (v) => {
  if (v == null) return '';
  if (v instanceof Date) return iso(v) ?? '';
  return String(v).replace(/\s+/g, ' ').trim();
};

export function normalizeCurrency(raw, fallback = 'SAR') {
  const s = text(raw).toUpperCase();
  if (!s) return fallback;
  if (/SAR|SR\b|S\.R|RIYAL|ريال|ر\.س/.test(s)) return 'SAR';
  if (/USD|US\$|\$|DOLLAR|دولار/.test(s)) return 'USD';
  if (/EUR|€|EURO|يورو/.test(s)) return 'EUR';
  if (/GBP|£|POUND|STERLING/.test(s)) return 'GBP';
  if (/AED|DIRHAM|درهم/.test(s)) return 'AED';
  if (/CNY|RMB|YUAN/.test(s)) return 'CNY';
  if (/EGP|جنيه/.test(s)) return 'EGP';
  return s.slice(0, 6);
}

// PO-wide clean-up that needs all the lines of a PO at once
function settlePOs(items, defaultCurrency) {
  const pos = new Map();
  for (const it of items) if (it.poNum) pos.set(it.poNum, [...(pos.get(it.poNum) ?? []), it]);
  const near = (a, b) => Math.abs(a - b) <= Math.max(1, Math.abs(b) * 0.005);
  for (const lines of pos.values()) {
    // the first line of a PO often has no currency: use the one on its other lines
    const count = {};
    for (const l of lines) if (l.currency) count[l.currency] = (count[l.currency] ?? 0) + 1;
    const main = Object.entries(count).sort((a, b) => b[1] - a[1])[0]?.[0] ?? defaultCurrency;
    for (const l of lines) l.currency = main;

    // "Total Quote& PO" usually holds the amount before VAT and, on the next line, the same amount
    // with 15% VAT. Keep only the first, so the PO is counted once and matches its line totals.
    const quoted = lines.filter((l) => l.quoteTotal);
    for (const l of quoted) {
      if (quoted.some((o) => o !== l && o.quoteTotal && near(l.quoteTotal, o.quoteTotal * 1.15))) { l.quoteTotalVat = l.quoteTotal; l.quoteTotal = null; }
    }
    const lineTotal = lines.reduce((a, l) => a + (l.total || 0), 0);
    // the same PO total typed on several lines counts once, unless the line totals show that it really adds up
    const kept = quoted.filter((l) => l.quoteTotal);
    if (!near(kept.reduce((a, l) => a + l.quoteTotal, 0), lineTotal)) {
      kept.forEach((l, i) => { if (kept.slice(0, i).some((o) => o.quoteTotal && Math.abs(o.quoteTotal - l.quoteTotal) < 0.01)) l.quoteTotal = null; });
    }
    const left = quoted.filter((l) => l.quoteTotal);
    if (left.length === 1 && lineTotal && near(left[0].quoteTotal, lineTotal * 1.15)) { left[0].quoteTotalVat = left[0].quoteTotal; left[0].quoteTotal = lineTotal; }
    // amount, adjustment, then their sum: keep the sum
    if (left.length > 2) {
      const last = left[left.length - 1];
      if (near(last.quoteTotal, left.slice(0, -1).reduce((a, l) => a + l.quoteTotal, 0))) for (const l of left.slice(0, -1)) l.quoteTotal = null;
    }
  }
  for (const it of items) it.currency ||= defaultCurrency;
}

export function parseWorkbook(buffer, opts = {}) {
  const { sheetName = 'Qiddiyah Water Theme Park', defaultCurrency = 'SAR', fillDownPO = true } = opts;
  const wb = XLSX.read(buffer, { type: 'buffer', cellDates: true, dense: false });
  const name = wb.SheetNames.find((n) => n.trim().toLowerCase() === sheetName.trim().toLowerCase())
    ?? (wb.SheetNames.length === 1 ? wb.SheetNames[0] : undefined);
  if (!name) throw new Error(`The file has no sheet named "${sheetName}".`);
  const ws = wb.Sheets[name];
  const grid = XLSX.utils.sheet_to_json(ws, { header: 1, raw: true, defval: null, blankrows: true, UTC: true });

  // merged cells: copy the top-left value to the whole range (identifier fields only, below)
  const merged = new Map();
  for (const m of ws['!merges'] ?? []) {
    const v = grid[m.s.r]?.[m.s.c];
    for (let r = m.s.r; r <= m.e.r; r++) for (let c = m.s.c; c <= m.e.c; c++) {
      if (r !== m.s.r || c !== m.s.c) merged.set(`${r}:${c}`, v);
    }
  }

  // locate header row (the one that has "PO Num" or "System Name")
  let headerRow = grid.findIndex((row) => row?.some((c) => ['ponum', 'systemname'].includes(norm(c))));
  if (headerRow < 0) headerRow = 0;
  const headers = (grid[headerRow] ?? []).map(norm);
  const col = {};
  for (const [field, aliases] of Object.entries(FIELDS)) {
    const idx = headers.findIndex((h) => aliases.includes(h));
    if (idx >= 0) col[field] = idx;
  }
  const missing = Object.keys(FIELDS).filter((f) => col[f] == null);
  // without these the figures would be wrong, not just incomplete: refuse the file, so the last good copy stays on screen
  const lost = Object.entries(NEEDED).filter(([f]) => col[f] == null).map(([, label]) => label);
  if (lost.length) throw new Error(`The sheet is missing ${lost.length === 1 ? 'a column' : 'columns'} the dashboard needs: ${lost.join(', ')}.`);

  const cellAt = (r, f) => (col[f] == null ? null : ws[XLSX.utils.encode_cell({ r, c: col[f] })]);

  const items = [];
  const sections = [];
  let section = null;
  let prev = null;

  for (let r = headerRow + 1; r < grid.length; r++) {
    const row = grid[r] ?? [];
    const raw = (f, allowMerge = false) => {
      const c = col[f];
      if (c == null) return null;
      const v = row[c];
      if ((v == null || v === '') && allowMerge) return merged.get(`${r}:${c}`) ?? null;
      return v;
    };
    const item = { row: r + 1 };
    for (const f of Object.keys(col)) {
      const v = raw(f, !NUMERIC.has(f));
      item[f] = NUMERIC.has(f) ? toNumber(v) : DATES.has(f) ? toDate(v) : text(v);
      if (DATES.has(f)) item[f + 'Text'] = text(v);
      // ETA is a formula (advance payment date + days): with no payment date yet it gives a date in 1899/1900, which means "not known yet"
      if (DATES.has(f) && item[f] && item[f] < '2000') { item[f] = null; item[f + 'Text'] = ''; }
    }
    const hasAny = Object.keys(col).some((f) => item[f] !== null && item[f] !== '');
    if (!hasAny) continue;

    // section/title rows: no qty, no PN and either no category or description == system
    const isSection = item.qty == null && !item.pn && !item.poNum &&
      (!item.category || (item.description && item.description === item.system));
    if (isSection) {
      section = item.description || item.system;
      sections.push({ row: r + 1, title: section, system: item.system });
      prev = null;
      continue;
    }

    // Carry PO-level info down to continuation lines of the same PO (same system + status)
    if (fillDownPO && !item.poNum && prev?.poNum && prev.system === item.system && prev.lastStatus === item.lastStatus && !item.pr) {
      for (const f of PO_LEVEL) if (!item[f]) item[f] = prev[f];
      item.inherited = true;
    }
    // "If Date Of ADV Payment" holds =TODAY() until the payment is made: the ETA next to it then means "if we paid today"
    item.payToday = /TODAY\(/i.test(cellAt(r, 'advPaymentDate')?.f ?? '');
    // the ETA column is a formula; a date typed over it means the client set it on purpose
    item.etaTyped = !!item.eta && !cellAt(r, 'eta')?.f;
    item.leadDays = item.days > 0 ? item.days : null;
    // text typed where a delivered quantity is expected ("Licence", "Shipping")
    item.deliveredText = typeof raw('qtyDelivered') === 'string' ? text(raw('qtyDelivered')) : '';
    // some PO amounts are typed with their currency ("USD 77,300.00")
    item.currency = normalizeCurrency(item.currency || (/^[A-Z]{3}\s*\d/.test(text(raw('quoteTotal'))) ? text(raw('quoteTotal')).slice(0, 3) : ''), '');
    item.section = section || item.system;
    items.push(item);
    prev = item;
  }

  if (!items.length) throw new Error('The sheet has no order lines.');
  settlePOs(items, defaultCurrency);
  // a discount typed in the row right under a PO (often without its PO number) explains a total lower than the lines
  const last = new Map();
  for (const it of items) if (it.poNum) last.set(it.poNum, it);
  for (const [po, end] of last) {
    const lines = items.filter((i) => i.poNum === po);
    const quote = lines.reduce((a, l) => a + (l.quoteTotal || 0), 0);
    const diff = quote - lines.reduce((a, l) => a + (l.total || 0), 0);
    const below = toNumber(grid[end.row]?.[col.total]);
    if (quote && below < 0 && Math.abs(below - diff) <= Math.max(1, quote * 0.002)) for (const l of lines) l.discountRow = end.row + 1;
  }
  return { sheet: name, sheets: wb.SheetNames, headerRow: headerRow + 1, columns: col, missing, sections, items };
}
