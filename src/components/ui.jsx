import React, { useEffect, useRef, useState } from 'react';

const P = {
  doc: 'M7 3h7l5 5v13a1 1 0 0 1-1 1H7a1 1 0 0 1-1-1V4a1 1 0 0 1 1-1zm7 0v5h5',
  coins: 'M12 6c4.4 0 8-1.3 8-3s-3.6-3-8-3-8 1.3-8 3 3.6 3 8 3zm-8 0v5c0 1.7 3.6 3 8 3s8-1.3 8-3V6M4 11v5c0 1.7 3.6 3 8 3s8-1.3 8-3v-5',
  truck: 'M3 6h11v10H3zM14 9h4l3 3v4h-7M7 19a2 2 0 1 0 0-4 2 2 0 0 0 0 4zm10 0a2 2 0 1 0 0-4 2 2 0 0 0 0 4z',
  box: 'M21 8l-9-5-9 5 9 5 9-5zm-18 0v8l9 5 9-5V8M12 13v8',
  invoice: 'M6 2h12v20l-3-2-3 2-3-2-3 2zM9 7h6M9 11h6M9 15h4',
  bell: 'M18 16V11a6 6 0 1 0-12 0v5l-2 2h16zM10 21h4',
  alert: 'M12 3l10 18H2zM12 10v5M12 18v.5',
  refresh: 'M20 11a8 8 0 1 0-2.3 5.7M20 4v7h-7',
  upload: 'M12 16V4M7 9l5-5 5 5M4 20h16',
  download: 'M12 4v12M7 11l5 5 5-5M4 20h16',
  settings: 'M12 15a3 3 0 1 0 0-6 3 3 0 0 0 0 6zm8-3l2-1-2-4-2 .5-1.5-1L16 4h-4l-.5 2.5L10 7.5 8 7 6 11l2 1-2 1 2 4 2-.5 1.5 1L12 20h4l.5-2.5 1.5-1 2 .5 2-4z',
  search: 'M11 18a7 7 0 1 0 0-14 7 7 0 0 0 0 14zm10 3l-5-5',
  sun: 'M12 17a5 5 0 1 0 0-10 5 5 0 0 0 0 10zM12 1v2M12 21v2M4 4l1.5 1.5M18.5 18.5L20 20M1 12h2M21 12h2M4 20l1.5-1.5M18.5 5.5L20 4',
  moon: 'M21 13A9 9 0 1 1 11 3a7 7 0 0 0 10 10z',
  x: 'M6 6l12 12M18 6L6 18',
  clock: 'M12 22a10 10 0 1 0 0-20 10 10 0 0 0 0 20zm0-15v5l3 3',
  calendar: 'M5 5h14a2 2 0 0 1 2 2v12a2 2 0 0 1-2 2H5a2 2 0 0 1-2-2V7a2 2 0 0 1 2-2zM3 10h18M8 3v4M16 3v4',
  check: 'M5 12l5 5L20 7',
  wave: 'M2 15c3-3 5-3 7 0s4 3 7 0 4-3 6-1M2 9c3-3 5-3 7 0s4 3 7 0 4-3 6-1',
  filter: 'M3 5h18l-7 8v6l-4 2v-8z',
  print: 'M6 9V3h12v6M6 18H4v-7h16v7h-2M8 14h8v7H8z',
  user: 'M12 12a4 4 0 1 0 0-8 4 4 0 0 0 0 8zm-8 9a8 8 0 0 1 16 0',
  lock: 'M6 11h12v10H6zM8 11V7a4 4 0 0 1 8 0v4M12 15v2',
  eye: 'M2 12s3.6-7 10-7 10 7 10 7-3.6 7-10 7S2 12 2 12zm10 3a3 3 0 1 0 0-6 3 3 0 0 0 0 6z',
  eyeOff: 'M3 3l18 18M10.6 5.1A10 10 0 0 1 12 5c6.4 0 10 7 10 7a17 17 0 0 1-3.2 4M6.6 6.6C3.8 8.4 2 12 2 12s3.6 7 10 7a9.7 9.7 0 0 0 5.4-1.6M9.9 9.9a3 3 0 0 0 4.2 4.2',
  logout: 'M15 4h4a1 1 0 0 1 1 1v14a1 1 0 0 1-1 1h-4M10 16l-4-4 4-4M6 12h10',
  arrowLeft: 'M19 12H5M11 6l-6 6 6 6',
  arrowRight: 'M5 12h14M13 6l6 6-6 6',
  mail: 'M3 6h18v12H3zM3 7l9 6 9-6',
  shield: 'M12 3l8 3v6c0 4.5-3.4 8.3-8 9-4.6-.7-8-4.5-8-9V6zM9 12l2 2 4-4',
};

const reduceMotion = () => typeof matchMedia !== 'undefined' && matchMedia('(prefers-reduced-motion: reduce)').matches;

// Number that counts up on first show and glides to the new value on every live update
export function AnimNum({ value, format = (n) => n }) {
  const [shown, setShown] = useState(0);
  const [bump, setBump] = useState(false);
  const from = useRef(0);
  const first = useRef(true);
  useEffect(() => {
    if (value == null || isNaN(value)) { setShown(value); return undefined; }
    const a = from.current, b = value;
    const changed = !first.current && Math.abs(a - b) > 1e-9;
    const dur = first.current ? 1300 : 850;
    first.current = false;
    let bumpT;
    if (changed) { setBump(true); bumpT = setTimeout(() => setBump(false), 1000); }
    if (reduceMotion()) { from.current = b; setShown(b); return () => clearTimeout(bumpT); }
    const start = performance.now();
    let raf;
    const step = (t) => {
      const k = Math.min(1, (t - start) / dur);
      const v = a + (b - a) * (1 - Math.pow(1 - k, 4));
      from.current = v;
      setShown(k >= 1 ? b : v);
      if (k < 1) raf = requestAnimationFrame(step);
    };
    raf = requestAnimationFrame(step);
    return () => { cancelAnimationFrame(raf); clearTimeout(bumpT); };
  }, [value]);
  return <span className={`anim-num ${bump ? 'bump' : ''}`}>{format(shown)}</span>;
}

// returns 0 on the first paint, then the real value — lets CSS transitions animate in
function useGrow(value) {
  const [v, setV] = useState(0);
  useEffect(() => { const r = requestAnimationFrame(() => setV(value)); return () => cancelAnimationFrame(r); }, [value]);
  return v;
}

export function Icon({ name, size = 18, className = '', stroke = 1.8 }) {
  return (
    <svg className={className} width={size} height={size} viewBox="0 0 24 24" fill="none" stroke="currentColor"
      strokeWidth={stroke} strokeLinecap="round" strokeLinejoin="round" aria-hidden="true">
      <path d={P[name]} />
    </svg>
  );
}

export function Card({ title, subtitle, actions, children, className = '', pad = true }) {
  return (
    <section className={`card ${className}`}>
      {(title || actions) && (
        <header className="card-head">
          <div>
            {title && <h3>{title}</h3>}
            {subtitle && <p className="muted small">{subtitle}</p>}
          </div>
          {actions && <div className="card-actions">{actions}</div>}
        </header>
      )}
      <div className={pad ? 'card-body' : ''}>{children}</div>
    </section>
  );
}

export function Kpi({ icon, label, value, unit, foot, onClick, active, hint }) {
  return (
    <button type="button" className={`kpi ${onClick ? 'clickable' : ''} ${active ? 'active' : ''}`} onClick={onClick} title={hint}>
      <div className="kpi-top">
        <span className="kpi-icon"><Icon name={icon} size={20} /></span>
        <span className="kpi-label">{label}</span>
      </div>
      <div className="kpi-value">
        <span className="num">{value}</span>
        {unit && <span className="kpi-unit">{unit}</span>}
      </div>
      {foot && <div className="kpi-foot">{foot}</div>}
    </button>
  );
}

export function Ring({ value = 0, size = 150, stroke = 14, label, sub }) {
  const r = (size - stroke) / 2;
  const c = 2 * Math.PI * r;
  const v = Math.max(0, Math.min(1, useGrow(value)));
  return (
    <div className="ring" style={{ width: size, height: size }}>
      <svg width={size} height={size}>
        <circle cx={size / 2} cy={size / 2} r={r} stroke="var(--track)" strokeWidth={stroke} fill="none" />
        <circle cx={size / 2} cy={size / 2} r={r} stroke="var(--accent)" strokeWidth={stroke} fill="none"
          strokeLinecap="round" strokeDasharray={`${c * v} ${c}`} transform={`rotate(-90 ${size / 2} ${size / 2})`}
          style={{ transition: 'stroke-dasharray .9s cubic-bezier(.2,.8,.2,1)' }} />
      </svg>
      <div className="ring-center">
        <div className="ring-value num">{label}</div>
        {sub && <div className="muted small">{sub}</div>}
      </div>
    </div>
  );
}

export function Bar({ value = 0 }) {
  const grown = useGrow(value);
  const v = Math.max(0, Math.min(1, grown));
  return (
    <div className="bar"><span className="bar-fill" style={{ width: `${v * 100}%` }} /></div>
  );
}

export function Badge({ tone = 'muted', children }) {
  return <span className={`badge b-${tone}`}>{children}</span>;
}

export function Select({ value, onChange, options, placeholder }) {
  return (
    <select className="select" value={value} onChange={(e) => onChange(e.target.value)}>
      <option value="">{placeholder}</option>
      {options.map((o) => <option key={o} value={o}>{o}</option>)}
    </select>
  );
}
