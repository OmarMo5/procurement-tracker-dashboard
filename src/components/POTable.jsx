import React, { useMemo, useState, Fragment } from 'react';
import { Badge, Bar, Icon } from './ui.jsx';
import { money, num, pct, date, days, CUR_SYMBOL } from '../lib/format.js';
import { toCSV } from '../lib/model.js';

function EtaCell({ p }) {
  if (p.noLeadTime) return <Badge>Starts after payment</Badge>;
  if (!p.eta) return <span className="muted">—</span>;
  const d = p.etaDays;
  let tone = 'muted', txt = '';
  if (p.parked) txt = '';
  else if (p.etaIfPaid) txt = 'if paid today';
  else if (p.etaState === 'overdue') { tone = 'red'; txt = `${days(Math.abs(d))} late`; }
  else if (p.etaState === 'soon') { tone = 'amber'; txt = d === 0 ? 'Today' : `in ${days(d)}`; }
  else if (p.fullyReceived) { tone = 'green'; txt = 'Arrived'; }
  else if (d > 0) txt = `in ${days(d)}`;
  return <div className="eta-cell"><span className="num">{date(p.eta)}</span>{txt && <Badge tone={tone}>{txt}</Badge>}</div>;
}

const dash = <span className="muted">—</span>;
const amount = (v, p) => <span className="num">{money(v)} <small className="muted">{p.currency}</small></span>;
const docs = (list) => (list.length ? <span title={list.join(', ')}><Badge tone="green">{list.slice(0, 2).join(', ')}{list.length > 2 && ` +${list.length - 2}`}</Badge></span> : dash);

const parkedAs = (p) => (p.parked && p.parked !== 'Cancelled' ? p.parked : ''); // the sheet status says something else for these

const C = {
  poNum: { key: 'poNum', label: 'PO number', sort: (p) => p.poNum, render: (p) => <b className="num">{p.poNum}</b> },
  supplier: { key: 'supplier', label: 'Supplier', sort: (p) => p.supplier, render: (p) => (p.supplier ? <span className="clip" title={p.supplier}>{p.supplier}</span> : dash) },
  system: { key: 'system', label: 'System', sort: (p) => p.systems[0], render: (p) => <span className="clip" title={p.systems.join(' · ')}>{p.systems.join(' · ') || '—'}</span>, csv: (p) => p.systems.join(' | ') },
  value: { key: 'value', label: 'Value', sort: (p) => p.valueSAR, render: (p) => amount(p.value, p), csv: (p) => p.value.toFixed(2) },
  currency: { key: 'currency', label: 'Currency', hidden: true, csv: (p) => p.currency },
  valueSAR: { key: 'valueSAR', label: 'Value (SAR)', sort: (p) => p.valueSAR, render: (p) => <span className="num">{money(p.valueSAR)}</span>, csv: (p) => p.valueSAR.toFixed(2) },
  pct: { key: 'pct', label: 'Supplied %', sort: (p) => p.pct, render: (p) => <div className="pct-cell"><Bar value={p.pct} /><span className="num">{pct(p.pct, 0)}</span>{p.estimated && <span title="Estimated from quantity" className="muted">*</span>}</div>, csv: (p) => (p.pct * 100).toFixed(1) },
  remainingValue: { key: 'remainingValue', label: 'Remaining value', sort: (p) => p.remainingSAR, render: (p) => amount(p.remainingValue, p), csv: (p) => p.remainingValue.toFixed(2) },
  remainingQty: { key: 'remainingQty', label: 'Remaining qty', sort: (p) => p.remainingQty, render: (p) => <span className="num">{num(p.remainingQty)}</span> },
  eta: { key: 'eta', label: 'ETA', sort: (p) => p.eta || '9999', render: (p) => <EtaCell p={p} />, csv: (p) => (p.eta ? p.eta + (p.etaIfPaid ? ' (if paid today)' : '') : '') },
  dueLines: { key: 'dueLines', label: 'Items due', sort: (p) => p.dueLines, render: (p) => <span className="num">{num(p.dueLines)} of {num(p.itemCount)}</span>, csv: (p) => p.dueLines },
  inv: { key: 'inv', label: 'INV', sort: (p) => p.invNums.length, render: (p) => docs(p.invNums), csv: (p) => p.invNums.join(' | ') },
  dn: { key: 'dn', label: 'DN', sort: (p) => p.dnNums.length, render: (p) => docs(p.dnNums), csv: (p) => p.dnNums.join(' | ') },
  lastStatus: { key: 'lastStatus', label: 'Status', sort: (p) => p.lastStatus, render: (p) => <Badge tone={p.parked ? 'red' : p.done ? 'green' : 'muted'}>{parkedAs(p) || p.lastStatus || p.status || '—'}</Badge>, csv: (p) => parkedAs(p) || p.lastStatus },
  // awaiting payment
  payValue: { key: 'payValue', label: 'Waiting for payment', sort: (p) => p.paySAR, render: (p) => amount(p.payValue, p), csv: (p) => p.payValue.toFixed(2) },
  payLines: { key: 'payLines', label: 'Items', sort: (p) => p.payLines, render: (p) => <span className="num">{num(p.payLines)} of {num(p.itemCount)}</span>, csv: (p) => p.payLines },
  terms: { key: 'terms', label: 'Payment terms', sort: (p) => p.paymentTerms, render: (p) => <span className="clip" title={p.paymentTerms}>{p.paymentTerms || '—'}</span>, csv: (p) => p.paymentTerms },
  payDays: { key: 'payDays', label: 'Lead time', sort: (p) => p.payDays || 0, render: (p) => (p.payDays ? <span className="num">{days(p.payDays)}</span> : <Badge>Starts after payment</Badge>), csv: (p) => p.payDays ?? '' },
  payEta: { key: 'payEta', label: 'ETA if paid today', sort: (p) => p.payEta || '9999', render: (p) => (p.payEta ? <b className="num">{date(p.payEta)}</b> : dash), csv: (p) => p.payEta ?? '' },
  payDate: { key: 'payDate', label: 'Advance payment date', sort: (p) => p.payDate || '', render: (p) => (p.payDate ? <span className="num">{date(p.payDate)}</span> : dash), csv: (p) => p.payDate ?? '' },
  // arrived without documents
  noInvWhat: { key: 'noInvWhat', label: 'Missing in invoice', sort: (p) => p.noInvWhat, render: (p) => <Badge tone="amber">{p.noInvWhat}</Badge> },
  noInvLines: { key: 'noInvLines', label: 'Items', sort: (p) => p.noInvLines, render: (p) => <span className="num">{num(p.noInvLines)}</span> },
  noInvValue: { key: 'noInvValue', label: 'Delivered value', sort: (p) => p.noInvSAR, render: (p) => amount(p.noInvValue, p), csv: (p) => p.noInvValue.toFixed(2) },
  noDnWhat: { key: 'noDnWhat', label: 'Missing in DN', sort: (p) => p.noDnWhat, render: (p) => <Badge tone="amber">{p.noDnWhat}</Badge> },
  noDnLines: { key: 'noDnLines', label: 'Items', sort: (p) => p.noDnLines, render: (p) => <span className="num">{num(p.noDnLines)}</span> },
  noDnValue: { key: 'noDnValue', label: 'Delivered value', sort: (p) => p.noDnSAR, render: (p) => amount(p.noDnValue, p), csv: (p) => p.noDnValue.toFixed(2) },
};
const head = [C.poNum, C.supplier, C.system];
export const VIEWS = {
  all: [...head, C.value, C.currency, C.valueSAR, C.pct, C.remainingValue, C.remainingQty, C.eta, C.inv, C.dn, C.lastStatus],
  alerts: [...head, C.eta, C.dueLines, C.value, C.currency, C.pct, C.remainingValue, C.remainingQty, C.lastStatus],
  pay: [...head, C.payValue, C.currency, C.payLines, C.terms, C.payDays, C.payEta, C.payDate, C.lastStatus],
  inv: [...head, C.noInvWhat, C.noInvLines, C.noInvValue, C.currency, C.inv, C.dn, C.lastStatus],
  dn: [...head, C.noDnWhat, C.noDnLines, C.noDnValue, C.currency, C.dn, C.inv, C.lastStatus],
  parked: [...head, C.value, C.currency, C.valueSAR, C.remainingQty, C.lastStatus],
};

function LineEta({ l, parked }) {
  if (parked) return l.sheetEta ? date(l.sheetEta) : '—';
  if (l.etaIfPaid) return l.eta ? `${date(l.eta)} if paid today` : 'Starts after payment';
  return l.eta ? date(l.eta) : '—';
}
const lineStatus = (l) => (l.onHold ? 'On hold' : l.deleted ? 'Deleted' : l.lastStatus || '—');
const lineDoc = (v, miss) => (miss ? <Badge tone="amber">{{ both: 'Missing', number: 'No number', date: `${v} · no date` }[miss]}</Badge> : v || '—');

export default function POTable({ rows, view: COLS = VIEWS.all, title, note, emptyText = 'No data', all = false, fileName = 'export', defaultSort = { key: 'valueSAR', dir: -1 } }) {
  const [sort, setSort] = useState(defaultSort);
  const [page, setPage] = useState(0);
  const [open, setOpen] = useState(null);
  const size = 15;

  const sorted = useMemo(() => {
    const col = COLS.find((c) => c.key === sort.key);
    if (!col?.sort) return rows;
    return [...rows].sort((a, b) => {
      const x = col.sort(a), y = col.sort(b);
      return (typeof x === 'number' ? x - y : String(x ?? '').localeCompare(String(y ?? ''))) * sort.dir;
    });
  }, [rows, sort, COLS]);

  const pages = Math.max(1, Math.ceil(sorted.length / size));
  const cur = Math.min(page, pages - 1);
  const shown = all ? sorted : sorted.slice(cur * size, cur * size + size); // a printed report lists every row
  const visible = COLS.filter((c) => !c.hidden);

  const exportCsv = () => {
    const csv = toCSV(sorted, COLS);
    const url = URL.createObjectURL(new Blob([csv], { type: 'text/csv;charset=utf-8' }));
    const a = Object.assign(document.createElement('a'), { href: url, download: `${fileName}.csv` });
    a.click();
    URL.revokeObjectURL(url);
  };

  return (
    <div className="table-wrap">
      <div className="table-toolbar">
        <span className="muted small">{title} · <b className="num">{num(rows.length)}</b> {rows.length === 1 ? 'PO' : 'POs'}</span>
        {/* phones show each PO as a card without column headers, so sorting moves here */}
        <select className="select sort-select" aria-label="Sort by" value={sort.key} onChange={(e) => setSort({ key: e.target.value, dir: ['eta', 'payEta', 'poNum', 'supplier', 'system'].includes(e.target.value) ? 1 : -1 })}>
          {visible.filter((c) => c.sort).map((c) => <option key={c.key} value={c.key}>Sort: {c.label}</option>)}
        </select>
        <button className="btn ghost sm" onClick={exportCsv} disabled={!rows.length}><Icon name="download" size={15} /> Export CSV</button>
      </div>
      {note && <p className="table-note muted small">{note}</p>}
      <div className="table-scroll">
        <table className="table">
          <thead>
            <tr>
              {visible.map((c) => (
                <th key={c.key} onClick={() => c.sort && setSort((s) => ({ key: c.key, dir: s.key === c.key ? -s.dir : -1 }))}
                  className={c.sort ? 'sortable' : ''}>
                  {c.label}{sort.key === c.key && <span className="sort">{sort.dir > 0 ? '▲' : '▼'}</span>}
                </th>
              ))}
            </tr>
          </thead>
          <tbody>
            {shown.map((p) => (
              <Fragment key={p.key}>
                <tr className={`${p.etaState ? 'row-' + p.etaState : ''} ${open === p.key ? 'open' : ''}`} onClick={() => setOpen(open === p.key ? null : p.key)}>
                  {visible.map((c) => <td key={c.key} data-label={c.label}>{c.render ? c.render(p) : p[c.key]}</td>)}
                </tr>
                {open === p.key && (
                  <tr className="detail"><td colSpan={visible.length}>
                    <div className="detail-grid">
                      <div><span className="muted">ERP PO</span><b className="num">{p.erpPo || '—'}</b></div>
                      <div><span className="muted">PO date</span><b>{date(p.poDate)}</b></div>
                      <div><span className="muted">Payment terms</span><b>{p.paymentTerms || '—'}</b></div>
                      <div><span className="muted">Market</span><b>{p.market || '—'}</b></div>
                      <div><span className="muted">Value source</span><b>{p.valueSource}</b></div>
                      {p.discountRow && <div><span className="muted">Discount</span><b className="num">Sheet row #{p.discountRow}</b></div>}
                      <div><span className="muted">Sheet row</span><b className="num">#{p.firstRow}</b></div>
                    </div>
                    <div className="inner-scroll"><table className="table inner">
                      <thead><tr><th>Row</th><th>PN</th><th>Description</th><th>Status</th><th>Qty</th><th>Delivered</th><th>Remaining</th><th>Value supplied</th><th>Value remaining</th><th>ETA</th><th>INV</th><th>DN</th></tr></thead>
                      <tbody>
                        {p.lines.filter((l) => l.isItem || p.lines.length === 1).map((l) => (
                          <tr key={l.row}>
                            <td className="num muted">{l.row}</td><td className="num">{l.pn || '—'}</td>
                            <td className="clip wide" title={l.description}>{l.description}</td>
                            <td>{lineStatus(l)}</td>
                            <td className="num">{num(l.qty)}</td><td className="num">{l.arrived ? num(l.arrivedQty) : '—'}</td>
                            <td className="num">{num(l.left)}</td><td className="num">{money(l.netReceived)}</td><td className="num">{money(l.netRemaining)}</td>
                            <td className="num"><LineEta l={l} parked={p.parked} /></td><td className="num">{lineDoc(l.invNum, l.missInv)}</td><td className="num">{lineDoc(l.dnNum, l.missDn)}</td>
                          </tr>
                        ))}
                      </tbody>
                    </table></div>
                  </td></tr>
                )}
              </Fragment>
            ))}
            {!shown.length && <tr><td colSpan={visible.length} className="empty-row">{emptyText}</td></tr>}
          </tbody>
        </table>
      </div>
      {pages > 1 && (
        <div className="pager">
          <button className="btn ghost sm" disabled={cur === 0} onClick={() => setPage(cur - 1)}>Previous</button>
          <span className="num muted small">{cur + 1} / {pages}</span>
          <button className="btn ghost sm" disabled={cur >= pages - 1} onClick={() => setPage(cur + 1)}>Next</button>
        </div>
      )}
    </div>
  );
}

export { CUR_SYMBOL };
