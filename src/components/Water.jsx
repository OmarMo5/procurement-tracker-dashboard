import React, { useEffect, useRef } from 'react';

const HEAD = 'precision highp float; uniform vec2 r; uniform float t, level, energy, mx;';

// Side view of a tank filled up to `level` (0..1 of the height).
export const TANK = `${HEAD}
float surf(float x, float s) {
  return sin(x * 3.1 + t * .9 + s) * .011 + sin(x * 6.7 - t * 1.3 + s * 2.) * .006 + sin(x * 13. - t * 1.9) * .0025;
}
void main() {
  vec2 p = gl_FragCoord.xy / r.y;
  float x = p.x, y = p.y, d = x - mx;
  float bump = energy * .032 * exp(-d * d * 16.) * cos(d * 24. - t * 7.);
  float front = level + surf(x, 0.) + bump;
  float back = level + .02 + surf(x * .8 + 4., 2.) * 1.35 + bump * .5;
  vec3 col = mix(vec3(.035, .15, .40), vec3(.010, .035, .115), smoothstep(level, 1., y));
  col = mix(col, vec3(.05, .36, .70), .6 * smoothstep(0., 2. / r.y, back - y));
  float depth = front - y;
  float dd = max(depth, 0.);
  vec3 c = mix(vec3(.05, .54, .86), vec3(.03, .27, .84), smoothstep(0., .16, dd));
  c = mix(c, vec3(.014, .055, .26), smoothstep(.10, .58, dd));
  vec2 w = vec2(x, y * 1.25) * 6.;
  float a = 0.;
  for (int i = 0; i < 4; i++) {
    float f = float(i);
    w += .75 * vec2(sin(w.y * 1.3 + t * .5 + f), cos(w.x * 1.2 - t * .42 + f * 1.7));
    a += 1. / (1. + 20. * abs(sin(w.x + w.y * .6)));
  }
  c += vec3(.22, .62, .85) * pow(a * .25, 1.35) * exp(-dd * 3.2) * .75;
  float ray = max(0., sin(x * 5. + y * 2.4 + sin(t * .2) * .8) * sin(x * 11. + y * 4.4 - t * .16));
  c += vec3(.08, .32, .58) * ray * exp(-dd * 2.6) * .45;
  c *= mix(.66, 1., smoothstep(0., .75, gl_FragCoord.x / r.x));
  c += vec3(.55, .95, 1.) * exp(-dd * 260.) * .75;
  col = mix(col, c, smoothstep(0., 2. / r.y, depth));
  col += (fract(sin(dot(gl_FragCoord.xy, vec2(12.99, 78.23))) * 43758.5) - .5) / 200.;
  gl_FragColor = vec4(col, 1.);
}`;

const calm = () => matchMedia('(prefers-reduced-motion: reduce)').matches;

function program(gl, frag) {
  const make = (type, src) => { const s = gl.createShader(type); gl.shaderSource(s, src); gl.compileShader(s); return s; };
  const p = gl.createProgram();
  gl.attachShader(p, make(gl.VERTEX_SHADER, 'attribute vec2 a; void main() { gl_Position = vec4(a, 0., 1.); }'));
  gl.attachShader(p, make(gl.FRAGMENT_SHADER, frag));
  gl.linkProgram(p);
  return gl.getProgramParameter(p, gl.LINK_STATUS) ? p : null;
}

// Draws the scene above. Without WebGL the CSS background behind it shows instead.
export default function Water({ scene, level = 0, className = '' }) {
  const ref = useRef(null);
  const goal = useRef(level);
  const redraw = useRef(() => {});
  useEffect(() => { goal.current = level; redraw.current(); }, [level]);

  useEffect(() => {
    const cv = ref.current;
    const gl = cv.getContext('webgl', { antialias: false, alpha: false, powerPreference: 'low-power' });
    const p = gl && program(gl, scene);
    if (!p) { cv.style.display = 'none'; return undefined; }
    gl.useProgram(p);
    gl.bindBuffer(gl.ARRAY_BUFFER, gl.createBuffer());
    gl.bufferData(gl.ARRAY_BUFFER, new Float32Array([-1, -1, 3, -1, -1, 3]), gl.STATIC_DRAW);
    const a = gl.getAttribLocation(p, 'a');
    gl.enableVertexAttribArray(a);
    gl.vertexAttribPointer(a, 2, gl.FLOAT, false, 0, 0);
    const u = Object.fromEntries(['r', 't', 'level', 'energy', 'mx'].map((k) => [k, gl.getUniformLocation(p, k)]));

    const still = calm();
    let raf = 0, last = 0, time = 8, visible = true, scale = 1, slow = 0;
    const now = { level: still ? goal.current : 0, energy: 0, mx: 0 };

    const size = () => {
      // a soft picture does not need every pixel: at most ~0.9 million are drawn
      const w = cv.clientWidth, h = cv.clientHeight;
      const k = Math.min(devicePixelRatio || 1, 1.5, Math.sqrt(900000 / Math.max(1, w * h))) * scale;
      cv.width = Math.max(1, Math.round(w * k)); cv.height = Math.max(1, Math.round(h * k));
      gl.viewport(0, 0, cv.width, cv.height);
    };
    const draw = () => {
      gl.uniform2f(u.r, cv.width, cv.height); gl.uniform1f(u.t, time); gl.uniform1f(u.level, now.level);
      gl.uniform1f(u.energy, now.energy); gl.uniform1f(u.mx, now.mx);
      gl.drawArrays(gl.TRIANGLES, 0, 3);
    };
    const frame = (ts) => {
      raf = requestAnimationFrame(frame);
      const gap = ts - last;
      if (gap < 30) return; // about 30 pictures a second is smooth enough for water
      const dt = Math.min(gap, 100) / 1000;
      // a slow graphics card gets a smaller picture instead of a stuttering page
      if (last && gap > 60 && gap < 400) { if (++slow > 20 && scale > 0.4) { scale *= 0.7; slow = 0; size(); } } else slow = Math.max(0, slow - 1);
      last = ts; time += dt;
      now.level += (goal.current - now.level) * (1 - Math.exp(-dt * 1.7));
      now.energy *= Math.exp(-dt * 1.1);
      draw();
    };
    const run = () => { cancelAnimationFrame(raf); last = 0; if (visible && !still) raf = requestAnimationFrame(frame); };
    redraw.current = () => { if (still) { now.level = goal.current; draw(); } };

    // moving the pointer across the water makes a ripple
    const onMove = (e) => {
      const b = cv.getBoundingClientRect();
      if (e.clientY > b.bottom) return;
      now.mx = (e.clientX - b.left) / b.height;
      now.energy = Math.min(1, now.energy + Math.min(0.12, Math.abs(e.movementX) / 160));
    };
    const ro = new ResizeObserver(() => { size(); draw(); });
    const io = new IntersectionObserver(([e]) => { visible = e.isIntersecting; run(); });
    const lost = (e) => { e.preventDefault(); cancelAnimationFrame(raf); cv.style.display = 'none'; };
    ro.observe(cv); io.observe(cv);
    cv.addEventListener('webglcontextlost', lost);
    if (scene === TANK && !still) window.addEventListener('pointermove', onMove, { passive: true });
    size(); draw(); run();
    return () => {
      cancelAnimationFrame(raf); ro.disconnect(); io.disconnect(); redraw.current = () => {};
      cv.removeEventListener('webglcontextlost', lost); window.removeEventListener('pointermove', onMove);
    };
  }, [scene]);

  return <canvas ref={ref} className={`water ${className}`} aria-hidden="true" />;
}
