import React, { useEffect, useMemo, useRef, useState } from 'react';
import { compact, date, days, num } from '../lib/format.js';

const DAY = 86400000;
const utc = (iso) => Date.parse(`${iso}T00:00:00Z`);
const KINDS = {
  late: { label: 'Late', tab: 'alerts' },
  due: { label: 'On the way', tab: 'remaining' },
  pay: { label: 'Expected if paid today', tab: 'pay' },
};

// Every order still to arrive, placed on its expected date. The size is the value still to be supplied.
export default function Outlook({ pos, today, onPick, compactPlot = false }) {
  const box = useRef(null);
  const [width, setWidth] = useState(0);
  const [tip, setTip] = useState(null);
  useEffect(() => {
    const ro = new ResizeObserver(([e]) => setWidth(Math.round(e.contentRect.width)));
    ro.observe(box.current);
    return () => ro.disconnect();
  }, []);

  const now = Date.UTC(today.getFullYear(), today.getMonth(), today.getDate());
  const data = useMemo(() => pos
    .filter((p) => p.eta && p.lines.some((l) => l.open && l.eta))
    .map((p) => ({ p, x: utc(p.eta), v: p.remainingSAR, kind: p.etaIfPaid ? 'pay' : p.etaState === 'overdue' ? 'late' : 'due' })), [pos]);

  const undated = useMemo(() => {
    const shown = new Set(data.map((d) => d.p));
    return pos.filter((p) => !shown.has(p) && p.remainingSAR > 0.5);
  }, [pos, data]);

  const plot = useMemo(() => {
    if (!width || !data.length) return null;
    const small = width < 640;
    const pad = small ? 26 : 48;
    const lo = Math.min(now, ...data.map((d) => d.x)) - 12 * DAY, hi = Math.max(now, ...data.map((d) => d.x)) + 12 * DAY;
    const sx = (v) => pad + ((v - lo) / (hi - lo)) * (width - pad * 2);
    const top = Math.max(...data.map((d) => d.v), 1);
    const size = (v) => (small ? 4 : 6) + Math.sqrt(Math.max(v, 0) / top) * (small ? 21 : compactPlot ? 27 : 44);
    // largest first, each one as close to the middle line as the others allow
    const placed = [];
    for (const d of [...data].sort((a, b) => b.v - a.v)) {
      const r = size(d.v), x = sx(d.x);
      let y = 0;
      for (let k = 0; k < 400; k++) {
        y = (k % 2 ? 1 : -1) * Math.ceil(k / 2) * 3;
        if (placed.every((o) => (o.cx - x) ** 2 + (o.cy - y) ** 2 >= (o.r + r + 2) ** 2)) break;
      }
      placed.push({ ...d, r, cx: x, cy: y });
    }
    const up = Math.max(60, ...placed.map((o) => o.r - o.cy)), down = Math.max(40, ...placed.map((o) => o.r + o.cy));
    const mid = up + 40, height = mid + down + 46;
    const months = [];
    const m = new Date(lo); m.setUTCDate(1); m.setUTCMonth(m.getUTCMonth() + 1);
    for (; +m < hi; m.setUTCMonth(m.getUTCMonth() + 1)) months.push(+m);
    const step = Math.ceil(months.length / Math.max(2, Math.floor(width / 92)));
    return { placed, mid, height, sx, months: months.filter((_, i) => i % step === 0) };
  }, [data, width, now, compactPlot]);

  const total = (k) => data.filter((d) => d.kind === k);
  return (
    <div className="outlook">
      <ul className="ol-legend">
        {Object.entries(KINDS).map(([k, { label }]) => {
          const g = total(k);
          return <li key={k}><i className={`ol-${k}`} /><span>{label}</span> <b className="num">{num(g.length)} {g.length === 1 ? 'PO' : 'POs'} · {compact(g.reduce((a, d) => a + d.v, 0))} SAR</b></li>;
        })}
        {undated.length > 0 && <li><span>No date yet</span> <b className="num">{num(undated.length)} {undated.length === 1 ? 'PO' : 'POs'} · {compact(undated.reduce((a, p) => a + p.remainingSAR, 0))} SAR</b></li>}
      </ul>
      <div ref={box} className="ol-box" onMouseLeave={() => setTip(null)}>
        {plot && (
          <svg width={width} height={plot.height} role="img" aria-label="Orders still to arrive, by expected date. The same orders are listed in the table below.">
            {plot.months.map((v) => (
              <g key={v}>
                <line x1={plot.sx(v)} x2={plot.sx(v)} y1={30} y2={plot.height - 34} className="ol-grid" />
                <text x={plot.sx(v)} y={plot.height - 12} textAnchor="middle" className="ol-tick">
                  {new Date(v).toLocaleDateString('en-GB', { month: 'short', year: '2-digit', timeZone: 'UTC' })}
                </text>
              </g>
            ))}
            <line x1={plot.sx(now)} x2={plot.sx(now)} y1={26} y2={plot.height - 34} className="ol-now" />
            <text x={plot.sx(now)} y={16} textAnchor="middle" className="ol-today">Today</text>
            {plot.placed.map((o, i) => (
              <g key={o.p.key} className={`ol-dot ol-${o.kind} ${tip?.p === o.p ? 'on' : ''}`} style={{ '--i': i }}
                onMouseEnter={() => setTip({ ...o, y: plot.mid + o.cy })} onClick={() => onPick(KINDS[o.kind].tab)}>
                <circle cx={o.cx} cy={plot.mid + o.cy} r={Math.max(o.r, 11)} fill="transparent" stroke="none" />
                <circle className="ol-mark" cx={o.cx} cy={plot.mid + o.cy} r={o.r} />
                {o.r > (compactPlot ? 20 : 27) && <text x={o.cx} y={plot.mid + o.cy + 4} textAnchor="middle">{o.p.poNum.replace(/^PO-0+/, 'PO-').slice(0, 8)}</text>}
              </g>
            ))}
          </svg>
        )}
        {width > 0 && !data.length && <p className="muted">No open order has an expected date.</p>}
        {tip && (
          <div className="tip ol-tip" style={{ left: Math.min(Math.max(tip.cx, 130), width - 130), top: tip.y - tip.r - 10 }}>
            <div className="tip-title">{tip.p.poNum}</div>
            <div>{tip.p.supplier || 'No supplier'}</div>
            <div className="tip-row"><span>{KINDS[tip.kind].label}</span><b className="num">{date(tip.p.eta)}{tip.kind === 'late' && `, ${days(-tip.p.etaDays)} late`}</b></div>
            <div className="tip-row"><span>Still to supply</span><b className="num">{compact(tip.v)} SAR</b></div>
          </div>
        )}
      </div>
    </div>
  );
}
