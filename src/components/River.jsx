import React from 'react';
import { AnimNum } from './ui.jsx';
import { num, pct } from '../lib/format.js';

const W = 1000, H = 200;

// The order pipeline drawn as a river: its width at each stage is the number of orders that got that far.
export default function River({ stages }) {
  const first = stages[0].value || 1;
  const n = stages.length;
  const half = stages.map((s) => Math.max(2, (s.value / first) * (H / 2 - 6)));
  // flat across the middle of each stage, narrowing between them
  const edge = (k, sign) => {
    const step = W / n;
    let d = '';
    for (let i = 0; i < n; i++) {
      const y = H / 2 + sign * half[i] * k, a = i * step + step * 0.3, b = (i + 1) * step - step * 0.12;
      if (!i) d += `0 ${y}`;
      else { const py = H / 2 + sign * half[i - 1] * k, pb = i * step - step * 0.12, c = (pb + a) / 2; d += `C${c} ${py} ${c} ${y} ${a} ${y}`; }
      d += `L${i === n - 1 ? W : b} ${y}`;
    }
    return d;
  };
  const back = () => {
    const step = W / n;
    let d = `L${W} ${H / 2 + half[n - 1]}`;
    for (let i = n - 1; i >= 0; i--) {
      const y = H / 2 + half[i], a = i * step + step * 0.3;
      if (!i) { d += `L0 ${y}`; break; }
      const py = H / 2 + half[i - 1], pb = i * step - step * 0.12, c = (pb + a) / 2;
      d += `L${a} ${y}C${c} ${y} ${c} ${py} ${pb} ${py}`;
    }
    return `${d}Z`;
  };
  return (
    <div className="river">
      <div className="river-heads">
        {stages.map((s) => (
          <div key={s.key} style={{ '--w': `${(s.value / first) * 100}%` }}>
            <span>{s.label}</span>
            <b className="num"><AnimNum value={s.value} format={num} /></b>
            <small className="num">{pct(s.value / first, 0)}</small>
            <i aria-hidden="true" />
          </div>
        ))}
      </div>
      <svg viewBox={`0 0 ${W} ${H}`} preserveAspectRatio="none" aria-hidden="true">
        <defs><linearGradient id="riverFill"><stop offset="0" stopColor="#1746e6" /><stop offset=".55" stopColor="#1583e8" /><stop offset="1" stopColor="#1fd3dc" /></linearGradient></defs>
        <path d={`M${edge(1, -1)}${back()}`} fill="url(#riverFill)" />
        {[-0.78, -0.5, -0.2, 0.12, 0.42, 0.72].map((k, i) => <path key={k} className="stream" d={`M${edge(Math.abs(k), Math.sign(k))}`} style={{ '--d': `${7 + (i % 3) * 2.5}s` }} />)}
      </svg>
    </div>
  );
}
