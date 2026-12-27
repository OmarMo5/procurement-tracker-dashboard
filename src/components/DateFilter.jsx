import React from 'react';
import { Icon } from './ui.jsx';
import { DATE_FIELDS, periodsFor, periodRange } from '../lib/dates.js';

// Which date, a ready-made period, or any from / to range (either side may stay open).
export default function DateFilter({ value, onChange }) {
  const { dateField, period, from, to } = value;
  const periods = periodsFor(dateField);
  const setField = (dateField) => onChange({ dateField, ...(period && !periodsFor(dateField).some((p) => p.key === period) ? { period: 'custom' } : {}) });
  const setPeriod = (key) => onChange(key === 'custom' ? { period: key } : { period: key, ...periodRange(key) });
  const setSide = (side, v) => {
    const next = { from, to, [side]: v };
    onChange({ [side]: v, period: next.from || next.to ? 'custom' : '' });
  };
  return (
    <div className="date-filter" role="group" aria-label="Filter by date">
      <span className="date-icon"><Icon name="calendar" size={16} /></span>
      <select className="select" aria-label="Date to filter by" value={dateField} onChange={(e) => setField(e.target.value)}>
        {DATE_FIELDS.map((f) => <option key={f.key} value={f.key}>{f.label}</option>)}
      </select>
      <select className="select" aria-label="Period" value={period} onChange={(e) => setPeriod(e.target.value)}>
        {periods.map((p) => <option key={p.key} value={p.key}>{p.label}</option>)}
      </select>
      <label className="date-input"><span>From</span><input type="date" value={from} onChange={(e) => setSide('from', e.target.value)} /></label>
      <label className="date-input"><span>To</span><input type="date" value={to} onChange={(e) => setSide('to', e.target.value)} /></label>
    </div>
  );
}
