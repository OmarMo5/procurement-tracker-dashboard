import React, { useEffect, useMemo, useRef, useState } from 'react';
import { useLiveData } from './hooks/useLiveData.js';
import { buildModel, filterItems, prepareLines, DEFAULT_FX } from './lib/model.js';
import { money, num, pct, compact, date, days, timeAgo, CUR_NAME } from './lib/format.js';
import { Card, Bar, Icon, Select, AnimNum } from './components/ui.jsx';
import { SystemChart, StatusChart, SupplierChart, TrendChart } from './components/Charts.jsx';
import Water, { TANK } from './components/Water.jsx';
import Outlook from './components/Outlook.jsx';
import River from './components/River.jsx';
import DateFilter from './components/DateFilter.jsx';
import { fieldLabel, rangeText } from './lib/dates.js';
import POTable, { VIEWS } from './components/POTable.jsx';

const ALERT_DAYS = 5;
const FULL = 0.86; // how high in the headline picture 100% sits
const NO_FILTERS = { category: '', system: '', supplier: '', currency: '', search: '', dateField: 'poDate', period: '', from: '', to: '' };
const load = (k, d) => { try { return JSON.parse(localStorage.getItem(k)) ?? d; } catch { return d; } };

export default function App({ user, onLogout, onExpired }) {
  const { data, status, conn, pulse, refresh, upload } = useLiveData(onExpired);
  const [theme, setTheme] = useState(() => load('qd-view', 'dark'));
  const [fx, setFx] = useState(() => ({ ...DEFAULT_FX, ...load('qd-fx', {}) }));
  const [filters, setFilters] = useState(NO_FILTERS);
  const [tab, setTab] = useState('alerts');
  const [showFx, setShowFx] = useState(false);
  const [toast, setToast] = useState(null);
  const [, tick] = useState(0);
  const tableRef = useRef(null);
  const [parkedTab, setParkedTab] = useState('cancelled');

  useEffect(() => { document.documentElement.dataset.theme = theme; localStorage.setItem('qd-view', JSON.stringify(theme)); }, [theme]);
  useEffect(() => { localStorage.setItem('qd-fx', JSON.stringify(fx)); }, [fx]);
  useEffect(() => { const t = setInterval(() => tick((x) => x + 1), 5000); return () => clearInterval(t); }, []);
  useEffect(() => {
    if (!pulse) return;
    setToast('Data updated from the sheet');
    const t = setTimeout(() => setToast(null), 3500);
    return () => clearTimeout(t);
  }, [pulse]);

  const dayKey = new Date().toDateString(); // a page left open overnight moves on to the new day
  const today = useMemo(() => new Date(), [dayKey]);
  const items = useMemo(() => prepareLines(data?.items ?? [], today), [data, today]);
  const filtered = useMemo(() => filterItems(items, filters), [items, filters]);
  const m = useMemo(() => buildModel(filtered, { fx, today, alertDays: ALERT_DAYS }), [filtered, fx, today]);

  const opts = useMemo(() => {
    const u = (f) => [...new Set(items.map(f).filter(Boolean))].sort();
    return { category: u((i) => i.category), system: u((i) => i.system), supplier: u((i) => i.supplier), currency: u((i) => i.currency) };
  }, [items]);

  // browser notification for new ETA alerts
  const notified = useRef(new Set());
  useEffect(() => {
    if (!('Notification' in window) || Notification.permission !== 'granted') return;
    for (const p of m.soon) {
      const k = `${p.poNum}:${p.eta}`;
      if (notified.current.has(k)) continue;
      notified.current.add(k);
      new Notification(`Arrival alert: ${p.poNum}`, { body: `${p.supplier || ''} · expected ${date(p.eta)} (in ${days(p.etaDays)})` });
    }
  }, [m.soon]);

  const goTab = (t) => { setTab(t); setTimeout(() => tableRef.current?.scrollIntoView({ behavior: 'smooth', block: 'start' }), 30); };
  const setF = (k) => (v) => setFilters((f) => ({ ...f, [k]: v }));
  const dated = !!(filters.from || filters.to);
  const anyFilter = dated || ['category', 'system', 'supplier', 'currency', 'search'].some((k) => filters[k]);
  // POs hidden only because the chosen date is empty in the sheet
  const undated = useMemo(() => {
    if (!dated) return 0;
    const all = new Set(), have = new Set();
    for (const it of filterItems(items, { ...filters, from: '', to: '' })) if (it.poNum) { all.add(it.poNum.trim()); if (it[filters.dateField]) have.add(it.poNum.trim()); }
    return all.size - have.size;
  }, [items, filters, dated]);

  const open = m.live.filter((p) => p.remainingValue > 0.005 || p.remainingQty > 0);
  const tabs = {
    alerts: { label: 'Arrival alerts', rows: [...m.overdue, ...m.soon], view: 'alerts', empty: `Nothing is late or expected within ${ALERT_DAYS} days`, sort: { key: 'eta', dir: 1 },
      note: 'Paid items that have not been delivered. Items waiting for payment are not counted as late unless their ETA was set by hand in the sheet.' },
    pay: { label: 'Awaiting payment', rows: m.awaitingPay, view: 'pay', empty: 'Nothing is waiting for payment', sort: { key: 'payValue', dir: -1 },
      note: 'The advance or a later payment is still due, so these are not supplier delays. The ETA is the date to expect if payment is made today.' },
    inv: { label: 'Arrived, no invoice', rows: m.noInv, view: 'inv', empty: 'Every delivered item has an invoice', sort: { key: 'noInvValue', dir: -1 },
      note: 'Items that arrived with no invoice number or no invoice date in the sheet.' },
    dn: { label: 'Arrived, no delivery note', rows: m.noDn, view: 'dn', empty: 'Every delivered item has a delivery note', sort: { key: 'noDnValue', dir: -1 },
      note: 'Items that arrived with no DN number or no DN date in the sheet.' },
    remaining: { label: 'Not fully supplied', rows: open, view: 'all' },
    all: { label: 'All POs', rows: m.live, view: 'all' },
  };
  const parkedTabs = {
    cancelled: { label: 'Cancelled', rows: m.cancelled, empty: 'No cancelled items' },
    hold: { label: 'On hold', rows: m.onHold, empty: 'No items on hold' },
    deleted: { label: 'Deleted', rows: m.deleted, empty: 'No deleted POs' },
  };
  const attention = [
    { tab: 'alerts', tone: 'red', label: 'Late deliveries', n: m.overdue.length, foot: <><b className="num">{num(m.soon.length)}</b> more due within {ALERT_DAYS} days</> },
    { tab: 'pay', tone: 'blue', label: 'Awaiting payment', n: m.awaitingPay.length, foot: <>{num(m.payLines)} items worth <b className="num">{compact(m.paySAR)}</b> SAR</> },
    { tab: 'inv', tone: 'amber', label: 'Arrived, no invoice', n: m.noInv.length, foot: <>{num(m.noInvLines)} items worth <b className="num">{compact(m.noInvSAR)}</b> SAR</> },
    { tab: 'dn', tone: 'amber', label: 'Arrived, no delivery note', n: m.noDn.length, foot: <>{num(m.noDnLines)} items worth <b className="num">{compact(m.noDnSAR)}</b> SAR</> },
  ];
  const share = (v) => (m.totalSAR ? Math.max(0, v / m.totalSAR) : 0);
  const split = [
    { key: 'supplied', label: 'Supplied', value: m.receivedSAR },
    { key: 'unpaid', label: 'Waiting for payment', value: m.paySAR },
    { key: 'open', label: 'Still to be delivered', value: Math.max(0, m.remainingSAR - m.paySAR) },
  ];
  const fileName = (k) => `qiddiyah-${k}${dated ? `-${filters.dateField}-${filters.from || 'start'}-to-${filters.to || 'now'}` : ''}`;

  const empty = !items.length;

  return (
    <div className="app">
      {pulse > 0 && <div key={pulse} className="sync-line" aria-hidden="true" />}
      <header className={`topbar ${empty ? '' : 'over'}`}>
        <div className="brand">
          <div className="logo"><Icon name="wave" size={26} stroke={2.2} /></div>
          <div>
            <h1>Qiddiyah Water Theme Park</h1>
            <p className="muted small">Procurement &amp; supply tracking dashboard</p>
          </div>
        </div>
        <div className="top-actions">
          <div className={`live-pill ${conn} ${status.error ? 'warn' : ''}`} title={status.error || ''}>
            <span className="live-dot" />
            <span>{conn === 'live' ? (status.error ? 'Online · sheet fetch failed' : 'Live') : conn === 'connecting' ? 'Connecting…' : 'Offline'}</span>
            <span className="muted small">· {status.source === 'sharepoint' ? 'checked' : 'updated'} {timeAgo(status.source === 'sharepoint' ? status.lastCheck : status.lastChange)}</span>
          </div>
          <button className="icon-btn" title="Refresh now" onClick={refresh}><Icon name="refresh" /></button>
          <label className="icon-btn" title="Upload a copy of the sheet (xlsx)">
            <Icon name="upload" />
            <input type="file" accept=".xlsx,.xlsm,.xls" hidden onChange={async (e) => {
              const f = e.target.files?.[0]; if (!f) return;
              try { await upload(f); } catch (err) { setToast(err.message); }
              e.target.value = '';
            }} />
          </label>
          <button className="icon-btn" title="Exchange rates" onClick={() => setShowFx(true)}><Icon name="settings" /></button>
          <button className="icon-btn" title="Print / PDF" onClick={() => window.print()}><Icon name="print" /></button>
          {'Notification' in window && Notification.permission === 'default' && (
            <button className="icon-btn" title="Enable alert notifications" onClick={() => Notification.requestPermission()}><Icon name="bell" /></button>
          )}
          <button className="icon-btn" title="Theme" onClick={() => setTheme(theme === 'dark' ? 'light' : 'dark')}><Icon name={theme === 'dark' ? 'sun' : 'moon'} /></button>
          <div className="user-chip" title={user?.username}>
            <span className="avatar">{(user?.name || user?.username || '?').trim().charAt(0).toUpperCase()}</span>
            <span className="user-name">{user?.name || user?.username}</span>
            <button className="logout" onClick={onLogout} title="Sign out"><Icon name="logout" size={16} /></button>
          </div>
        </div>
      </header>

      {empty ? (
        <EmptyState status={status} conn={conn} upload={upload} />
      ) : (
        <main>
          {/* headline: supply progress as the level of the water */}
          <section className="hero" aria-label="Supply progress">
            <Water scene={TANK} level={Math.min(1, share(m.receivedSAR)) * FULL} />
            <div className="hero-main">
              <h2>Supplied so far</h2>
              <div className="hero-figure num"><AnimNum value={m.supplyPct} format={pct} /></div>
              <p><b className="num"><AnimNum value={m.receivedSAR} format={compact} /></b> of <b className="num"><AnimNum value={m.totalSAR} format={compact} /></b> SAR, before VAT</p>
              <dl className="hero-facts">
                <div><dt>Purchase orders</dt><dd className="num"><AnimNum value={m.live.length} format={num} /></dd></div>
                <div><dt>By quantity</dt><dd className="num">{pct(m.qtyPct)}</dd></div>
                <div><dt>Units remaining</dt><dd className="num"><AnimNum value={m.remainingQty} format={num} /></dd></div>
                <div><dt>Lines without a PO</dt><dd className="num">{num(m.noPo.length)}</dd></div>
              </dl>
            </div>
            <ul className="gauge" style={{ '--full': FULL }}>
              {split.map((x) => (
                <li key={x.key} className={`g-${x.key} ${share(x.value) < 0.09 ? 'thin' : ''}`} style={{ '--s': share(x.value) }} title={`${x.label}: ${money(x.value)} SAR`}>
                  <span>{x.label}</span><b className="num"><AnimNum value={x.value} format={compact} /> <small>SAR</small></b>
                </li>
              ))}
            </ul>
            <div className="attention" role="group" aria-label="Needs attention">
              {attention.map((x) => (
                <button key={x.tab} type="button" className={`att t-${x.n ? x.tone : 'none'}`} onClick={() => goTab(x.tab)}>
                  <span className="att-value num"><AnimNum value={x.n} format={num} /></span>
                  <span className="att-label">{x.label} <Icon name="arrowRight" size={16} stroke={2.2} /></span>
                  <span className="att-foot">{x.foot}</span>
                </button>
              ))}
            </div>
          </section>

          {/* filters */}
          <div className="filter-bar"><div className="filters">
            <div className="search">
              <Icon name="search" size={16} />
              <input placeholder="Search by PO number, PN, supplier, description…" value={filters.search} onChange={(e) => setF('search')(e.target.value)} />
            </div>
            <Select value={filters.category} onChange={setF('category')} options={opts.category} placeholder="All categories" />
            <Select value={filters.system} onChange={setF('system')} options={opts.system} placeholder="All systems" />
            <Select value={filters.supplier} onChange={setF('supplier')} options={opts.supplier} placeholder="All suppliers" />
            <Select value={filters.currency} onChange={setF('currency')} options={opts.currency} placeholder="All currencies" />
            <DateFilter value={filters} onChange={(patch) => setFilters((f) => ({ ...f, ...patch }))} />
            {anyFilter && <button className="btn ghost sm" onClick={() => setFilters(NO_FILTERS)}><Icon name="x" size={14} /> Clear</button>}
          </div></div>

          <div className="content">

          {dated && (
            <div className="range-note" role="status">
              <b>{fieldLabel(filters.dateField)}: {rangeText(filters.from, filters.to)}</b>
              <span className="muted">
                {m.live.length + m.parked.length === 0 ? 'No POs in this range'
                  : <>{num(m.live.length)} {m.live.length === 1 ? 'PO' : 'POs'}, each shown with its full value</>}
                {undated > 0 && <> · {num(undated)} without this date in the sheet not included</>}</span>
            </div>
          )}

          <Card title="Delivery outlook" subtitle="Orders still to arrive, on their expected date. A bigger circle means more value to supply. Select one to open its list."><Outlook pos={m.live} today={today} onPick={goTab} /></Card>

          <Card title="Value by currency" subtitle="Original value and its SAR equivalent" actions={<button className="btn ghost sm" onClick={() => setShowFx(true)}>Exchange rates</button>}>
            <div className="cur-grid">
              {m.byCurrency.map((c) => (
                <div key={c.currency} className="cur-card">
                  <div className="cur-head"><b>{c.currency}</b><span className="muted small">{CUR_NAME[c.currency] ?? ''} · {num(c.count)} {c.count === 1 ? 'PO' : 'POs'}</span></div>
                  <div className="cur-value num"><AnimNum value={c.value} format={money} /></div>
                  <div className="muted small num">{c.currency === 'SAR' ? 'Base currency' : <>{money(c.valueSAR)} SAR at {c.rate}</>}</div>
                  <Bar value={c.value ? c.received / c.value : 0} />
                  <div className="cur-foot small"><span>Supplied {pct(c.value ? c.received / c.value : 0, 0)}</span><span>Remaining <b className="num">{compact(c.remaining)}</b></span></div>
                </div>
              ))}
              {!m.byCurrency.length && <p className="muted">No values</p>}
            </div>
          </Card>

          <Card title="Order pipeline" subtitle="How many purchase orders reached each stage"><River stages={m.funnel} /></Card>

          <div className="grid g-2">
            <Card title="Supply by system" subtitle="Top 10 systems by value · supplied vs remaining (SAR)"><SystemChart data={m.bySystem} /></Card>
            <Card title="Line status" subtitle="Last Status of active items"><StatusChart data={m.statusDist} /></Card>
          </div>
          <div className="grid g-2">
            <Card title="Top suppliers by value" subtitle="PO value in SAR"><SupplierChart data={m.bySupplier} /></Card>
            <Card title="Monthly PO value" subtitle="By PO date">{m.trend.length ? <TrendChart data={m.trend} /> : <p className="muted">No PO dates</p>}</Card>
          </div>

          {/* tables */}
          <section ref={tableRef} className="card tabs-card orders">
            <div className="tabs">
              {Object.entries(tabs).map(([k, t]) => (
                <button key={k} className={`tab ${tab === k ? 'active' : ''} ${['alerts', 'inv', 'dn'].includes(k) && t.rows.length ? 'hot' : ''}`} onClick={() => setTab(k)}>
                  {t.label} <span className="tab-count num">{t.rows.length}</span>
                </button>
              ))}
            </div>
            <POTable key={tab} rows={tabs[tab].rows} view={VIEWS[tabs[tab].view]} title={tabs[tab].label} note={tabs[tab].note} emptyText={tabs[tab].empty} defaultSort={tabs[tab].sort} fileName={fileName(tab)} />
          </section>

          {/* kept apart: none of these are in the figures above */}
          {m.parked.length > 0 && (
            <section className="card tabs-card parked">
              <header className="card-head">
                <div>
                  <h3>Cancelled, on hold and deleted</h3>
                  <p className="muted small">Kept apart from everything above. These items are not in any total, chart or alert.</p>
                </div>
              </header>
              <div className="tabs">
                {Object.entries(parkedTabs).map(([k, t]) => (
                  <button key={k} className={`tab ${parkedTab === k ? 'active' : ''}`} onClick={() => setParkedTab(k)}>{t.label} <span className="tab-count num">{t.rows.length}</span></button>
                ))}
              </div>
              <POTable key={parkedTab} rows={parkedTabs[parkedTab].rows} view={VIEWS.parked} title={parkedTabs[parkedTab].label} emptyText={parkedTabs[parkedTab].empty} fileName={fileName(parkedTab)} />
            </section>
          )}

          <footer className="foot muted small">
            <span>Source: sheet “{data.sheet}” · {num(items.length)} lines · version {data.version} · last change {timeAgo(data.updatedAt)}</span>
            {m.estimatedCount > 0 && <span>* {m.estimatedCount} {m.estimatedCount === 1 ? 'PO has its' : 'POs have their'} supply % estimated from quantity (no Value Received)</span>}
            {m.unknownCurrencies.length > 0 && <span className="warn-text">Currencies without an exchange rate: {m.unknownCurrencies.join(', ')} (counted at 1)</span>}
            {data.missing?.length > 0 && <span>Missing columns: {data.missing.join(', ')}</span>}
            {m.mismatched.length > 0 && (
              <details className="foot-note">
                <summary>{m.mismatched.length} {m.mismatched.length === 1 ? 'PO needs' : 'POs need'} checking in the sheet</summary>
                <p>The PO total written in the sheet differs from the sum of its lines, with no discount row that explains it. The dashboard uses the PO total.</p>
                <ul>{m.mismatched.map((p) => <li key={p.key}><b>{p.poNum}</b> <span className="num">PO total {money(p.poTotal)} · lines {money(p.poListed)} {p.currency}</span></li>)}</ul>
              </details>
            )}
          </footer>
          </div>
        </main>
      )}

      {showFx && <FxModal fx={fx} setFx={setFx} onClose={() => setShowFx(false)} currencies={opts.currency} />}
      {toast && <div className="toast"><Icon name="check" size={16} /> {toast}</div>}
    </div>
  );
}

function FxModal({ fx, setFx, onClose, currencies }) {
  const list = [...new Set([...Object.keys(DEFAULT_FX), ...currencies])];
  const [draft, setDraft] = useState(fx);
  return (
    <div className="modal-back" onClick={onClose}>
      <div className="modal" onClick={(e) => e.stopPropagation()}>
        <header className="card-head"><h3>Exchange rates to SAR</h3><button className="icon-btn" onClick={onClose}><Icon name="x" /></button></header>
        <p className="muted small">Used to compute “Total value (SAR)”. Saved on this device.</p>
        <div className="fx-list">
          {list.map((c) => (
            <label key={c} className="fx-row">
              <span><b>{c}</b> <span className="muted small">{CUR_NAME[c] ?? ''}</span></span>
              <input type="number" step="0.0001" min="0" disabled={c === 'SAR'} value={draft[c] ?? ''} placeholder="1"
                onChange={(e) => setDraft((d) => ({ ...d, [c]: e.target.value === '' ? undefined : Number(e.target.value) }))} />
            </label>
          ))}
        </div>
        <div className="modal-actions">
          <button className="btn ghost" onClick={() => setDraft(DEFAULT_FX)}>Defaults</button>
          <button className="btn primary" onClick={() => { setFx({ ...draft, SAR: 1 }); onClose(); }}>Save</button>
        </div>
      </div>
    </div>
  );
}

function EmptyState({ status, conn, upload }) {
  const [drag, setDrag] = useState(false);
  const [err, setErr] = useState('');
  const onFile = async (f) => { if (!f) return; setErr(''); try { await upload(f); } catch (e) { setErr(e.message); } };
  // the server already has the sheet: the browser is just downloading it
  if (status.hasData && conn === 'live') return (
    <main className="content">
      <div className="empty">
        <div className="empty-icon spin-slow"><Icon name="refresh" size={34} /></div>
        <h2>Loading data…</h2>
        <p className="muted">The dashboard will appear in a few seconds.</p>
      </div>
    </main>
  );
  return (
    <main className="content">
      <div className={`empty ${drag ? 'drag' : ''}`}
        onDragOver={(e) => { e.preventDefault(); setDrag(true); }} onDragLeave={() => setDrag(false)}
        onDrop={(e) => { e.preventDefault(); setDrag(false); onFile(e.dataTransfer.files?.[0]); }}>
        <div className="empty-icon"><Icon name={conn === 'live' && !status.error ? 'refresh' : 'upload'} size={34} /></div>
        <h2>{conn !== 'live' ? 'Connecting to the server…' : status.error ? 'Could not fetch the sheet automatically' : 'Loading the sheet…'}</h2>
        {status.error && <p className="muted">{status.error}</p>}
        <p className="muted">Drag the Excel file here, or choose it, to show the dashboard right away.</p>
        <label className="btn primary"><Icon name="upload" size={16} /> Choose xlsx file
          <input type="file" hidden accept=".xlsx,.xlsm,.xls" onChange={(e) => onFile(e.target.files?.[0])} />
        </label>
        {err && <p className="warn-text">{err}</p>}
      </div>
    </main>
  );
}
