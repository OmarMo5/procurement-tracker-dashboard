import React, { useEffect, useRef } from 'react';

const HEAD = 'precision highp float; uniform vec2 r; uniform float t, level, energy, mx, dive;';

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

// Open sea before sunrise, seen in perspective.
export const SEA = `${HEAD}
vec3 sky(vec2 d) {
  float h = max(d.y, 0.);
  vec3 c = mix(vec3(.10, .55, .78), vec3(.035, .19, .56), smoothstep(0., .22, h));
  c = mix(c, vec3(.008, .03, .12), smoothstep(.12, .85, h));
  float g = exp(-pow(abs(d.x - .27), 1.5) * 2.2);
  c += vec3(1., .62, .30) * g * exp(-h * 9.) * .95;
  c += vec3(1., .86, .62) * exp(-dot(d - vec2(.27, .02), d - vec2(.27, .02)) * 90.) * .9;
  return c;
}
vec3 sea(vec2 q, float far) {
  float hgt = 0., amp = 1., fr = 1., sum = 0.; vec2 g = vec2(0.); float an = 0.;
  for (int i = 0; i < 11; i++) {
    vec2 dir = vec2(sin(an), cos(an));
    float ph = dot(dir, q) * fr + t * (1. + fr * .16);
    float e = exp(sin(ph) - 1.);
    float de = e * cos(ph);
    hgt += e * amp; g += dir * de * amp * fr * .5;
    q += dir * de * amp * .18;
    sum += amp; amp *= .80; fr *= 1.21; an += 1232.4;
  }
  return vec3(g / sum * far, hgt / sum);
}
void main() {
  vec2 u = (gl_FragCoord.xy * 2. - r) / r.y;
  float hz = .24 + dive * 1.5;
  float y = u.y - hz;
  vec3 col;
  if (y > 0.) col = sky(vec2(u.x, y));
  else {
    float z = .55 / max(-y, .004);
    vec3 s = sea(vec2(u.x * z * 1.5, z * 1.5 + t * .35), 1.15 / (1. + z * .10));
    vec3 n = normalize(vec3(-s.x, 1., -s.y));
    vec3 v = normalize(vec3(u.x, y, 1.4));
    float fres = .03 + .97 * pow(1. - max(dot(n, -v), 0.), 4.);
    vec3 rf = reflect(v, n);
    vec3 deep = mix(vec3(.006, .045, .19), vec3(.02, .36, .62), s.z * s.z * 1.1);
    col = mix(deep, sky(vec2(rf.x / max(rf.z, .25) * 1.4, abs(rf.y))), clamp(fres, 0., 1.));
    vec3 sun = normalize(vec3(.27, .10, 1.4));
    col += vec3(1., .72, .42) * pow(max(dot(rf, sun), 0.), 240.) * 2.2;
    col = mix(col, sky(vec2(u.x, 0.)), exp(y * 26.) * .8);
  }
  col = mix(col, vec3(.02, .16, .58), clamp(dive * .9, 0., 1.));
  col += (fract(sin(dot(gl_FragCoord.xy, vec2(12.99, 78.23))) * 43758.5) - .5) / 200.;
  gl_FragColor = vec4(pow(max(col, 0.), vec3(.94)), 1.);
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

// Draws one of the scenes above. Without WebGL the CSS background behind it shows instead.
export default function Water({ scene, level = 0, dive = 0, className = '' }) {
  const ref = useRef(null);
  const goal = useRef({ level, dive });
  const redraw = useRef(() => {});
  useEffect(() => { goal.current = { level, dive }; redraw.current(); }, [level, dive]);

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
    const u = Object.fromEntries(['r', 't', 'level', 'energy', 'mx', 'dive'].map((k) => [k, gl.getUniformLocation(p, k)]));

    const still = calm();
    let raf = 0, last = 0, time = 8, visible = true, scale = 1, slow = 0;
    const now = { level: still ? goal.current.level : 0, dive: 0, energy: 0, mx: 0 };

    const size = () => {
      // a soft picture does not need every pixel: at most ~0.9 million are drawn
      const w = cv.clientWidth, h = cv.clientHeight;
      const k = Math.min(devicePixelRatio || 1, 1.5, Math.sqrt(900000 / Math.max(1, w * h))) * scale;
      cv.width = Math.max(1, Math.round(w * k)); cv.height = Math.max(1, Math.round(h * k));
      gl.viewport(0, 0, cv.width, cv.height);
    };
    const draw = () => {
      gl.uniform2f(u.r, cv.width, cv.height); gl.uniform1f(u.t, time); gl.uniform1f(u.level, now.level);
      gl.uniform1f(u.energy, now.energy); gl.uniform1f(u.mx, now.mx); gl.uniform1f(u.dive, now.dive);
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
      now.level += (goal.current.level - now.level) * (1 - Math.exp(-dt * 1.7));
      now.dive += (goal.current.dive - now.dive) * (1 - Math.exp(-dt * 3.2));
      now.energy *= Math.exp(-dt * 1.1);
      draw();
    };
    const run = () => { cancelAnimationFrame(raf); last = 0; if (visible && !still) raf = requestAnimationFrame(frame); };
    redraw.current = () => { if (still) { now.level = goal.current.level; now.dive = goal.current.dive; draw(); } };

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
