import React, { useEffect, useState } from 'react';
import {
  ResponsiveContainer, BarChart, Bar, XAxis, YAxis, Tooltip, CartesianGrid,
  Legend,
} from 'recharts';
import { compact, money, num, monthLabel } from '../lib/format.js';

// phones: narrower label column so the bars keep most of the width
const NARROW = '(max-width: 700px)';
function useNarrow() {
  const [narrow, setNarrow] = useState(() => window.matchMedia(NARROW).matches);
  useEffect(() => {
    const q = window.matchMedia(NARROW);
    const on = () => setNarrow(q.matches);
    q.addEventListener('change', on);
    return () => q.removeEventListener('change', on);
  }, []);
  return narrow;
}
const shorten = (s, max) => (s.length > max ? s.slice(0, max - 2).trimEnd() + '…' : s);

const axis = { stroke: 'var(--axis)', fontSize: 12, tickLine: false, axisLine: false };

function Tip({ active, payload, label, fmt = money, unit = 'SAR' }) {
  if (!active || !payload?.length) return null;
  return (
    <div className="tip">
      {label != null && <div className="tip-title">{label}</div>}
      {payload.map((p) => (
        <div key={p.dataKey ?? p.name} className="tip-row">
          <span className="dot" style={{ background: p.color || p.payload?.fill }} />
          <span>{p.name}</span>
          <b className="num">{fmt(p.value)} {unit}</b>
        </div>
      ))}
    </div>
  );
}

export function SystemChart({ data }) {
  const narrow = useNarrow();
  const rows = data.slice(0, 10).map((d) => ({ ...d, short: shorten(d.name, narrow ? 22 : 26) }));
  return (
    <div dir="ltr" style={{ height: Math.max(260, rows.length * 38 + 40) }}>
      <ResponsiveContainer>
        <BarChart data={rows} layout="vertical" margin={{ left: 8, right: 16, top: 4, bottom: 4 }} barSize={18}>
          <CartesianGrid horizontal={false} stroke="var(--grid)" />
          <XAxis type="number" tickFormatter={compact} {...axis} />
          <YAxis type="category" dataKey="short" width={narrow ? 104 : 170} interval={0} {...axis} />
          <Tooltip content={<Tip />} cursor={{ fill: 'var(--hover)' }} />
          <Legend wrapperStyle={{ fontSize: 12 }} formatter={(v) => <span style={{ color: 'var(--muted)' }}>{v}</span>} />
          <Bar dataKey="received" name="Supplied" stackId="a" fill="var(--bar)" stroke="var(--surface)" strokeWidth={1} />
          <Bar dataKey="remaining" name="Remaining" stackId="a" fill="var(--neutral)" stroke="var(--surface)" strokeWidth={1} radius={[0, 5, 5, 0]} />
        </BarChart>
      </ResponsiveContainer>
    </div>
  );
}

// bars, not a donut: statuses are read from their labels, so one color is enough
export function StatusChart({ data }) {
  const narrow = useNarrow();
  const top = data.slice(0, 9);
  const rest = data.slice(9).reduce((a, d) => a + d.value, 0);
  const rows = (rest ? [...top, { name: `Other (${data.length - 9} statuses)`, value: rest }] : top)
    .map((d) => ({ ...d, short: shorten(d.name, narrow ? 22 : 26) }));
  return (
    <div dir="ltr" style={{ height: Math.max(260, rows.length * 38 + 40) }}>
      <ResponsiveContainer>
        <BarChart data={rows} layout="vertical" margin={{ left: 8, right: 44, top: 4, bottom: 4 }} barSize={18}>
          <XAxis type="number" hide />
          <YAxis type="category" dataKey="short" width={narrow ? 104 : 170} interval={0} {...axis} />
          <Tooltip content={<Tip fmt={num} unit="lines" />} cursor={{ fill: 'var(--hover)' }} />
          <Bar dataKey="value" name="Lines" fill="var(--bar)" radius={[0, 5, 5, 0]}
            label={{ position: 'right', fill: 'var(--text)', fontSize: 12, fontWeight: 600, formatter: num }} />
        </BarChart>
      </ResponsiveContainer>
    </div>
  );
}

export function SupplierChart({ data }) {
  const narrow = useNarrow();
  const rows = data.slice(0, 8).map((d) => ({ ...d, short: shorten(d.name, narrow ? 22 : 26) }));
  return (
    <div dir="ltr" style={{ height: 320 }}>
      <ResponsiveContainer>
        <BarChart data={rows} layout="vertical" margin={{ left: 8, right: 52, top: 4, bottom: 4 }} barSize={18}>
          <XAxis type="number" hide />
          <YAxis type="category" dataKey="short" width={narrow ? 104 : 170} interval={0} {...axis} />
          <Tooltip content={<Tip />} cursor={{ fill: 'var(--hover)' }} />
          <Bar dataKey="total" name="PO value" fill="var(--bar)" radius={[0, 5, 5, 0]}
            label={{ position: 'right', fill: 'var(--text)', fontSize: 12, fontWeight: 600, formatter: compact }} />
        </BarChart>
      </ResponsiveContainer>
    </div>
  );
}

export function TrendChart({ data }) {
  const rows = data.map((d) => ({ ...d, label: monthLabel(d.month) }));
  return (
    <div dir="ltr" style={{ height: 320 }}>
      <ResponsiveContainer>
        <BarChart data={rows} margin={{ left: 0, right: 8, top: 10, bottom: 0 }} maxBarSize={34}>
          <CartesianGrid vertical={false} stroke="var(--grid)" />
          <XAxis dataKey="label" {...axis} />
          <YAxis tickFormatter={compact} {...axis} width={52} />
          <Tooltip content={<Tip />} cursor={{ fill: 'var(--hover)' }} />
          <Bar dataKey="value" name="PO value" fill="var(--bar)" radius={[5, 5, 0, 0]} />
        </BarChart>
      </ResponsiveContainer>
    </div>
  );
}
