// Shrine sky: the live desktop picture for one screen (?screen=acer | ?screen=sansui).
// Water: sheet 11 (11-garden-ripples), a port of sirxemic/jquery.ripples (MIT), unchanged look.
// Moon, stars, shooting star: sheet 08 (08-colour-script). Placement: sheets 14/15.
// The day: sheet 08's 8 painted times (baked in art/), anchored on Toronto's real sun, blended over 20 minutes.
// Nothing runs while all is calm.
(() => {
"use strict";
const Q = new URLSearchParams(location.search);
const SCREEN = Q.get("screen") === "acer" ? "acer" : "sansui";

// ---------- clock (?t=HH:MM pretends it is that time today; ?speed=N runs the clock N times fast, for testing)
const SPEED = Math.max(1, +Q.get("speed") || 1), base = Date.now();
let skyStart = base;
{ const m = /^(\d{1,2}):(\d{2})$/.exec(Q.get("t") || ""); if (m) { const d = new Date(); d.setHours(+m[1], +m[2], 0, 0); skyStart = +d; } }
const now = () => skyStart + (Date.now() - base) * SPEED;

// ---------- Toronto sunrise / sunset (the standard almanac formula, zenith 90.833°)
const LAT = 43.65, LON = -79.38, RAD = Math.PI / 180;
function sunEvent(y, mo, d, rising) {
  const N = Math.round((Date.UTC(y, mo, d) - Date.UTC(y, 0, 0)) / 864e5), lh = LON / 15, t = N + ((rising ? 6 : 18) - lh) / 24;
  const M = .9856 * t - 3.289, L = ((M + 1.916 * Math.sin(M * RAD) + .02 * Math.sin(2 * M * RAD) + 282.634) % 360 + 360) % 360;
  let RA = ((Math.atan(.91764 * Math.tan(L * RAD)) / RAD) % 360 + 360) % 360; RA = (RA + Math.floor(L / 90) * 90 - Math.floor(RA / 90) * 90) / 15;
  const sd = .39782 * Math.sin(L * RAD), cd = Math.cos(Math.asin(sd)), cH = (Math.cos(90.833 * RAD) - sd * Math.sin(LAT * RAD)) / (cd * Math.cos(LAT * RAD));
  const H = (rising ? 360 - Math.acos(cH) / RAD : Math.acos(cH) / RAD) / 15, UT = ((H + RA - .06571 * t - 6.622 - lh) % 24 + 24) % 24;
  return Date.UTC(y, mo, d) + UT * 36e5;
}
function sunFor(ms) { const d = new Date(ms), y = d.getFullYear(), mo = d.getMonth(), dd = d.getDate(), rise = sunEvent(y, mo, dd, true); let set = sunEvent(y, mo, dd, false);
  if (set < rise) set += 864e5;   // summer: sunset falls after midnight UTC
  return { rise, set }; }
// ---------- the 8 painted times (sheet 08) and what moves with them
// sheen: the water's highlight colour; n: night amount (stars, moon, fireflies, --n for balls.js); ff: share of the 45 fireflies
const TIMES = ["dawn", "morning", "noon", "afternoon", "golden", "dusk", "evening", "night"];
const FEEL = [
  { sheen: [1, .9, .8], n: 0, ff: .1 },     // dawn: as sheet 08, no moon or stars
  { sheen: [1, 1, 1], n: 0, ff: 0 },         // morning
  { sheen: [1, 1, 1], n: 0, ff: 0 },         // noon
  { sheen: [1, .97, .92], n: 0, ff: 0 },     // afternoon
  { sheen: [1, .86, .58], n: 0, ff: 0 },     // golden hour
  { sheen: [1, .8, .6], n: .12, ff: .12 },   // dusk: the first stars
  { sheen: [1, .82, .52], n: .55, ff: .55 }, // evening (sheet 08's blue hour): fireflies wake
  { sheen: [1, .82, .45], n: 1, ff: 1 },     // night
];
const MIN = 6e4, BLEND = 20 * MIN;
// each time's anchor (the middle of its 20-minute blend), from the day's real sun
function anchors(ms) {
  const s = sunFor(ms), noon = (s.rise + s.set) / 2;
  return [s.rise - 30 * MIN, s.rise + 60 * MIN, noon, Math.max(noon + 60 * MIN, s.set - 150 * MIN), s.set - 60 * MIN, s.set, s.set + 40 * MIN, s.set + 90 * MIN];
}
function timeline(ms) { const D = 864e5, l = []; for (const o of [-D, 0, D]) anchors(ms + o).forEach((t, i) => l.push([t - BLEND / 2, i])); return l; }
// where the sky is at ms: blending from time a to time b, f of the way (f = 1: resting on b)
function stateAt(ms) {
  const l = timeline(ms); let k = 0; for (let j = 0; j < l.length; j++) if (l[j][0] <= ms) k = j;
  const f = Math.min(1, (ms - l[k][0]) / BLEND), b = l[k][1];
  return f >= 1 ? { a: b, b, f: 1 } : { a: l[k - 1][1], b, f };
}
const nextBlend = ms => timeline(ms).map(e => e[0]).find(t => t > ms);

// ---------- moon age from date maths (mean synodic month from the 6 Jan 2000 new moon)
const moonAge = ms => (((ms - Date.UTC(2000, 0, 6, 18, 14)) / 864e5) % 29.530588853 + 29.530588853) % 29.530588853;

// ---------- motion state
const rm = matchMedia("(prefers-reduced-motion: reduce)");
let motion = "full", paused = false;
const still = () => motion === "still" || rm.matches;

// ---------- the water (sheet 11, unchanged look)
const cv = document.getElementById("gl");
// band mode: a thin slice of the same sky laid over the Mac's menu bar (no water, no GL: just the pictures)
const BAND = Q.has("band"); if (BAND) document.documentElement.classList.add("band");
const gl = BAND ? null : cv.getContext("webgl", { premultipliedAlpha: false, antialias: false, alpha: false, preserveDrawingBuffer: false });
const look = { W: 576, H: 324, hold: 600, out: 900, pert: .03, damp: .992, s: 1.15 };   // LOOKS.smaller
const W = look.W, H = look.H;
const ease = v => v * v * (3 - 2 * v);
let ok = !!gl, P, tex = [], fbo = [], rd = 0;
const draw = () => gl.drawArrays(gl.TRIANGLE_FAN, 0, 4), swap = () => rd = 1 - rd;
if (ok) {
  const VS = "attribute vec2 v;varying vec2 c;void main(){c=v*.5+.5;gl_Position=vec4(v,0.,1.);}";
  const DROP = `precision highp float;const float PI=3.141592653589793;uniform sampler2D t;uniform vec2 ctr;uniform float r,s,asp;varying vec2 c;
void main(){vec4 i=texture2D(t,c);vec2 d=(c-ctr)*vec2(asp,1.);float k=max(0.,1.-length(d)/r);k=.5-cos(k*PI)*.5;i.r+=k*s;gl_FragColor=i;}`;
  const UPDATE = `precision highp float;uniform sampler2D t;uniform vec2 dl;uniform float damp,k;varying vec2 c;
void main(){vec4 i=texture2D(t,c);float a=(texture2D(t,c-vec2(dl.x,0.)).r+texture2D(t,c-vec2(0.,dl.y)).r+texture2D(t,c+vec2(dl.x,0.)).r+texture2D(t,c+vec2(0.,dl.y)).r)*.25;
i.g+=(a-i.r)*2.;i.g*=damp;i.r+=i.g;i.rg*=k;gl_FragColor=i;}`;
  // sheet 11's render, with two painted times mixed by nt (both resident before a blend starts, so it never flashes)
  const RENDER = `precision highp float;uniform sampler2D bg,bg2,rp;uniform vec2 dl;uniform float pert,fade,caus,nt;uniform vec3 sheen;varying vec2 c;
void main(){vec2 uv=vec2(c.x,1.-c.y);float h=texture2D(rp,c).r,hx=texture2D(rp,c+vec2(dl.x,0.)).r,hy=texture2D(rp,c+vec2(0.,dl.y)).r;
vec3 dx=vec3(dl.x,hx-h,0.),dy=vec3(0.,hy-h,dl.y);vec2 o=-normalize(cross(dy,dx)).xz;
float sp=pow(max(0.,dot(o,normalize(vec2(.6,1.)))),4.);
float hl=texture2D(rp,c-vec2(dl.x,0.)).r, hd=texture2D(rp,c-vec2(0.,dl.y)).r, lap=hx+hy+hl+hd-4.*h;
float cau=pow(clamp(-lap*caus,0.,1.),1.6);
vec2 q=uv+o*pert*fade; vec3 base=mix(texture2D(bg,q).rgb,texture2D(bg2,q).rgb,nt); float lum=dot(base,vec3(.3,.59,.11));
gl_FragColor=vec4(base+sheen*sp*fade+sheen*cau*fade*(.25+.75*lum)*.9,1.);}`;
  const prog = fs => { const p = gl.createProgram(); [[gl.VERTEX_SHADER, VS], [gl.FRAGMENT_SHADER, fs]].forEach(([k, s]) => { const sh = gl.createShader(k); gl.shaderSource(sh, s); gl.compileShader(sh); if (!gl.getShaderParameter(sh, gl.COMPILE_STATUS)) console.error(gl.getShaderInfoLog(sh)); gl.attachShader(p, sh); }); gl.bindAttribLocation(p, 0, "v"); gl.linkProgram(p); const u = {}; return { p, u: n => u[n] ?? (u[n] = gl.getUniformLocation(p, n)) }; };
  P = { drop: prog(DROP), update: prog(UPDATE), render: prog(RENDER) };
  const quad = gl.createBuffer(); gl.bindBuffer(gl.ARRAY_BUFFER, quad); gl.bufferData(gl.ARRAY_BUFFER, new Float32Array([-1, -1, 1, -1, 1, 1, -1, 1]), gl.STATIC_DRAW);
  gl.enableVertexAttribArray(0); gl.vertexAttribPointer(0, 2, gl.FLOAT, false, 0, 0);
  // the water grid: float, else half float, whichever this chip can draw into
  const fl = gl.getExtension("OES_texture_float"), hf = gl.getExtension("OES_texture_half_float");
  const tries = [fl && [gl.FLOAT, gl.getExtension("OES_texture_float_linear")], hf && [hf.HALF_FLOAT_OES, gl.getExtension("OES_texture_half_float_linear")]].filter(Boolean);
  ok = false;
  for (const [TYPE, lin] of tries) {
    tex.forEach(t => gl.deleteTexture(t)); fbo.forEach(b => gl.deleteFramebuffer(b)); tex = []; fbo = [];
    for (let i = 0; i < 2; i++) {
      const t = gl.createTexture(); gl.bindTexture(gl.TEXTURE_2D, t); const f = lin ? gl.LINEAR : gl.NEAREST;
      gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_MIN_FILTER, f); gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_MAG_FILTER, f);
      gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_WRAP_S, gl.CLAMP_TO_EDGE); gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_WRAP_T, gl.CLAMP_TO_EDGE);
      gl.texImage2D(gl.TEXTURE_2D, 0, gl.RGBA, W, H, 0, gl.RGBA, TYPE, null);
      const b = gl.createFramebuffer(); gl.bindFramebuffer(gl.FRAMEBUFFER, b); gl.framebufferTexture2D(gl.FRAMEBUFFER, gl.COLOR_ATTACHMENT0, gl.TEXTURE_2D, t, 0);
      tex.push(t); fbo.push(b);
    }
    if (gl.checkFramebufferStatus(gl.FRAMEBUFFER) === gl.FRAMEBUFFER_COMPLETE) { ok = true; break; }
  }
  if (ok) { rd = 0; clearWater(); }
}
function clearWater() { for (const b of fbo) { gl.bindFramebuffer(gl.FRAMEBUFFER, b); gl.clearColor(0, 0, 0, 0); gl.clear(gl.COLOR_BUFFER_BIT); } }
window.__drops = 0;
function drop(x, y, radius, strength) {
  window.__drops++;
  gl.viewport(0, 0, W, H); gl.bindFramebuffer(gl.FRAMEBUFFER, fbo[1 - rd]); gl.useProgram(P.drop.p);
  gl.activeTexture(gl.TEXTURE0); gl.bindTexture(gl.TEXTURE_2D, tex[rd]); gl.uniform1i(P.drop.u("t"), 0);
  gl.uniform2f(P.drop.u("ctr"), x, y); gl.uniform1f(P.drop.u("r"), radius); gl.uniform1f(P.drop.u("s"), strength); gl.uniform1f(P.drop.u("asp"), W / H); draw(); swap();
}
function update(k = 1) {
  gl.viewport(0, 0, W, H); gl.bindFramebuffer(gl.FRAMEBUFFER, fbo[1 - rd]); gl.useProgram(P.update.p);
  gl.activeTexture(gl.TEXTURE0); gl.bindTexture(gl.TEXTURE_2D, tex[rd]); gl.uniform1i(P.update.u("t"), 0);
  gl.uniform2f(P.update.u("dl"), 1 / W, 1 / H); gl.uniform1f(P.update.u("damp"), look.damp); gl.uniform1f(P.update.u("k"), k); draw(); swap();
}
// cur: what the background shows now (two painted times, the eased mix, the sheen); set by the day clock below
let cur = null;
function render(fade = 1) {
  if (!cur) return;
  const ta = slotOf(TIMES[cur.a]), tb = slotOf(TIMES[cur.b]);
  if (!ta || !tb) return;   // a picture is still loading: keep the last frame rather than flash
  gl.viewport(0, 0, cv.width, cv.height); gl.bindFramebuffer(gl.FRAMEBUFFER, null); gl.useProgram(P.render.p);
  gl.activeTexture(gl.TEXTURE0); gl.bindTexture(gl.TEXTURE_2D, ta.tex); gl.uniform1i(P.render.u("bg"), 0);
  gl.activeTexture(gl.TEXTURE2); gl.bindTexture(gl.TEXTURE_2D, tb.tex); gl.uniform1i(P.render.u("bg2"), 2);
  gl.activeTexture(gl.TEXTURE1); gl.bindTexture(gl.TEXTURE_2D, tex[rd]); gl.uniform1i(P.render.u("rp"), 1);
  gl.uniform2f(P.render.u("dl"), 1 / W, 1 / H); gl.uniform1f(P.render.u("pert"), look.pert); gl.uniform1f(P.render.u("fade"), fade);
  gl.uniform1f(P.render.u("caus"), 450); gl.uniform3fv(P.render.u("sheen"), cur.sheen.map(v => v * look.s * .55)); gl.uniform1f(P.render.u("nt"), cur.e); draw();
  cur.drawn = true;
}
// the loop runs only while the water moves; it eases the bend out and sleeps (sheet 11)
// shown: how much of the water the screen shows while it eases out; a new touch first shrinks the old waves to
// that, so leftover waves from a drag never jump back to full strength as a burst of extra rings
let running = false, lastDrop = 0, raf = 0, shown = 1;
function keepShown() { if (running && shown < 1) { update(shown); shown = 1; } }
function wake() { lastDrop = performance.now(); if (running || paused) return; running = true; raf = requestAnimationFrame(tick); }
function tick(t) {
  const quiet = t - lastDrop, l = quiet < look.hold ? 1 : Math.max(0, 1 - (quiet - look.hold) / look.out), fade = l * l * (3 - 2 * l);
  update(); render(fade); shown = fade;
  if (fade <= 0) { running = false; shown = 1; clearWater(); render(0); return; }
  raf = requestAnimationFrame(tick);
}
function settleWater() { if (running) { cancelAnimationFrame(raf); running = false; } if (ok) { clearWater(); render(0); } }
const paint = () => { if (ok && !running) render(0); };

function size() {
  const w = Math.round(innerWidth), h = Math.round(innerHeight);   // drawn at 1 pixel per CSS px: the chip is weak
  if (ok && (cv.width !== w || cv.height !== h)) { cv.width = w; cv.height = h; paint(); }
  stage.style.transform = `scale(${innerWidth / 1920},${innerHeight / 1080})`;
}

// ---------- pictures: only two painted times live on the chip (the one showing and the next); the next loads ahead
const artOf = name => `art/${SCREEN}-${name}.jpg`;
const slots = [{ name: null, tex: null, want: null }, { name: null, tex: null, want: null }];
const slotOf = name => slots.find(s => s.name === name && s.tex);
function upload(s, im) {
  if (!s.tex) s.tex = gl.createTexture();
  gl.bindTexture(gl.TEXTURE_2D, s.tex); gl.pixelStorei(gl.UNPACK_FLIP_Y_WEBGL, false);
  gl.texImage2D(gl.TEXTURE_2D, 0, gl.RGB, gl.RGB, gl.UNSIGNED_BYTE, im);
  gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_MIN_FILTER, gl.LINEAR); gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_MAG_FILTER, gl.LINEAR);
  gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_WRAP_S, gl.CLAMP_TO_EDGE); gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_WRAP_T, gl.CLAMP_TO_EDGE);
}
// make sure `need` (1 or 2 names) is resident; `ahead` goes in a spare slot if there is one
function ensure(need, ahead) {
  const want = [...new Set(need)];
  if (ahead && want.length < 2 && !want.includes(ahead)) want.push(ahead);
  for (const name of want) {
    if (slots.some(s => (s.name === name && !s.want) || s.want === name)) continue;
    const s = slots.find(s => !want.includes(s.name) && !want.includes(s.want)); if (!s) continue;
    s.want = name;
    const im = new Image();
    im.onload = () => { if (s.want !== name) return; s.want = null; upload(s, im); s.name = name; if (cur && !cur.drawn) paint(); };
    im.onerror = () => { if (s.want === name) s.want = null; console.error("sky: picture failed to load", artOf(name)); };
    im.src = artOf(name);
  }
}

// ---------- night pieces (sheet 08's drawing, sheet 14's placement)
const stage = document.getElementById("stage");
function drawMoon(cv, age = 21.665, tilt = 19.8) {
  const S = cv.width, R = S * .42, c = S / 2, x = cv.getContext("2d");
  const tex = document.createElement("canvas"); tex.width = tex.height = S; const t = tex.getContext("2d");
  let g = t.createRadialGradient(c - R * .25, c - R * .3, R * .1, c, c, R);
  g.addColorStop(0, "#fffaf0"); g.addColorStop(.7, "#f6ecf4"); g.addColorStop(1, "#d9cdea");
  t.fillStyle = g; t.beginPath(); t.arc(c, c, R, 0, 6.283); t.fill();
  t.save(); t.beginPath(); t.arc(c, c, R, 0, 6.283); t.clip(); t.globalAlpha = 1; t.filter = `blur(${S * .012}px)`;
  [[-.32, -.36, .27, .2], [.12, -.32, .16, 1], [.3, -.06, .19, .9], [.62, -.26, .1, .8], [.46, .16, .14, .7], [.24, .27, .09, .7], [-.56, .02, .3, .55], [-.16, .36, .14, .7], [-.46, .36, .09, .7]].forEach(([mx, my, mr, k]) => {
    t.fillStyle = `rgba(170,158,205,${.42 * k + .1})`; t.beginPath(); t.ellipse(c + mx * R, c + my * R, mr * R, mr * R * .85, mx, 0, 6.283); t.fill(); });
  t.filter = "none";
  for (let i = 0; i < 26; i++) { const a = Math.sin(i * 91.7) * 6.283, d = Math.abs(Math.sin(i * 13.1)) * .9, r = (.02 + Math.abs(Math.sin(i * 7.3)) * .045) * R, px = c + Math.cos(a) * d * R, py = c + Math.sin(a) * d * R;
    t.fillStyle = "rgba(160,148,200,.09)"; t.beginPath(); t.arc(px, py, r, 0, 6.283); t.fill(); t.fillStyle = "rgba(255,255,255,.07)"; t.beginPath(); t.arc(px - r * .3, py - r * .3, r * .45, 0, 6.283); t.fill(); }
  g = t.createRadialGradient(c - .1 * R, c + .7 * R, 0, c - .1 * R, c + .7 * R, R * .35); g.addColorStop(0, "rgba(255,255,255,.55)"); g.addColorStop(1, "rgba(255,255,255,0)"); t.fillStyle = g; t.fillRect(0, 0, S, S);
  t.restore();
  const img = t.getImageData(0, 0, S, S), d = img.data, p = age / 29.530588, cc = Math.cos(2 * Math.PI * p), wax = p < .5;
  for (let yy = 0; yy < S; yy++) for (let xx = 0; xx < S; xx++) {
    const nx = (xx - c) / R, ny = (yy - c) / R, rr = nx * nx + ny * ny; if (rr > 1) continue;
    const s = Math.sqrt(1 - ny * ny), v = (wax ? nx : -nx) - cc * s, w = Math.min(1, Math.max(0, (v / s + .06) / .12));
    const i = (yy * S + xx) * 4, es = .09;
    d[i] = d[i] * (.55 + .45 * w); d[i + 1] = d[i + 1] * (.58 + .42 * w); d[i + 2] = d[i + 2] * (.75 + .25 * w);
    d[i + 3] = 255 * Math.min(1, (1 - rr) * 40) * (es + (1 - es) * w);
  }
  t.putImageData(img, 0, 0);
  x.clearRect(0, 0, S, S); x.save(); x.translate(c, c); x.rotate(tilt * Math.PI / 180); x.translate(-c, -c);
  x.shadowColor = "rgba(255,240,215,.9)"; x.shadowBlur = S * .06; x.drawImage(tex, 0, 0); x.restore();
}
function drawShoot(cv) {
  const x = cv.getContext("2d"), W = cv.width, H = cv.height, m = H / 2;
  const g = x.createLinearGradient(0, 0, W, 0); g.addColorStop(0, "rgba(255,255,255,1)"); g.addColorStop(.08, "rgba(255,236,200,.95)"); g.addColorStop(.45, "rgba(255,190,210,.45)"); g.addColorStop(1, "rgba(190,180,255,0)");
  x.shadowColor = "rgba(255,220,180,.9)"; x.shadowBlur = 10; x.fillStyle = g;
  x.beginPath(); x.moveTo(6, m); x.lineTo(W, m - .6); x.lineTo(W, m + .6); x.closePath(); x.fill();
  x.beginPath(); x.moveTo(6, m - 2.2); x.lineTo(W * .35, m - .3); x.lineTo(W * .35, m + .3); x.lineTo(6, m + 2.2); x.closePath(); x.fill();
  x.shadowBlur = 14; x.fillStyle = "#fff"; x.beginPath(); x.arc(8, m, 3.2, 0, 6.283); x.fill();
  x.shadowBlur = 0; x.fillStyle = "rgba(255,250,235,.9)"; x.fillRect(0, m - .7, 18, 1.4); x.fillRect(7.3, m - 9, 1.4, 18);
  [[40, -4, 1.4], [72, 3, 1.1], [110, -2, 1], [150, 4, .8]].forEach(([px, py, r]) => { x.fillStyle = "rgba(255,230,200,.7)"; x.beginPath(); x.arc(px, m + py, r, 0, 6.283); x.fill(); });
}
function drawStars(cv, n, seed, maxY, avoid) {
  const x = cv.getContext("2d"); let s = seed; const r = () => (s = (s * 9301 + 49297) % 233280) / 233280; const out = [];
  for (let i = 0; i < n; i++) { const px = r() * cv.width, py = Math.pow(r(), 1.7) * maxY, k = r(), col = k < .7 ? "255,255,255" : k < .88 ? "220,228,255" : "255,238,210", a = .5 + r() * .5, big = r() < .06, tw = r() < .08;
    if (avoid && avoid(px, py)) continue;
    x.fillStyle = `rgba(${col},${a})`; x.shadowColor = `rgba(${col},.8)`; x.shadowBlur = big ? 6 : 2; x.beginPath(); x.arc(px, py, big ? 1.9 : .9 + r() * .5, 0, 6.283); x.fill(); if (tw) out.push([px, py]); }
  return out;
}
const AVOID = SCREEN === "acer"
  ? (x, y) => (x > 1360 && x < 1740 && y < 330) || (x < 640 && y > 230) || (x > 1300 && y > 300) || (x > 560 && x < 1300 && y > 120)
  : (x, y) => (x < 760 && y > 250) || (x > 1300 && y > 300) || y > 560;
const winks = drawStars(document.getElementById("stars"), 150, SCREEN === "acer" ? 3 : 20, 440, AVOID);
document.getElementById("twinkles").innerHTML = winks.slice(0, 12).map(([x, y], i) => `<i class="tw" style="left:${x}px;top:${y}px;animation-delay:${(i * .37) % 4}s"></i>`).join("");
const moonCv = document.getElementById("moon");
let moonFor = -1;
if (SCREEN === "acer") ["moonglow", "halo", "moon"].forEach(id => document.getElementById(id).hidden = false);
function moonTonight() { if (SCREEN !== "acer") return; const day = new Date(now()).toDateString(); if (day === moonFor) return; moonFor = day; drawMoon(moonCv, moonAge(now())); }
const shootCv = document.getElementById("shoot"); drawShoot(shootCv);

// ---------- the shooting star: rare, minutes apart, night only
let shootTimer = 0;
function shoot() {
  const sx = 900 + Math.random() * 800, sy = 40 + Math.random() * 140, ang = 160 + Math.random() * 14, rad = ang * Math.PI / 180, len = 520 + Math.random() * 220;
  const dx = Math.cos(rad) * len, dy = Math.sin(rad) * len, rot = `rotate(${ang - 180}deg)`, E = "cubic-bezier(.2,.6,.4,1)";
  shootCv.style.left = sx + "px"; shootCv.style.top = sy + "px";
  shootCv.animate([{ offset: 0, opacity: 0, transform: `translate(0px,0px) ${rot}`, easing: E }, { offset: .12, opacity: 1, easing: E }, { offset: .75, opacity: .9, easing: E }, { offset: 1, opacity: 0, transform: `translate(${dx}px,${dy}px) ${rot}` }], { duration: 1150 });
}
function planShoot() {
  clearTimeout(shootTimer); shootTimer = 0;
  if (paused || still() || !cur || cur.n < .5) return;
  shootTimer = setTimeout(() => { shootTimer = 0; if (!paused && !still() && cur && cur.n >= .5) shoot(); planShoot(); }, (180 + Math.random() * 180) * 1000);
}

// ---------- fireflies (sheet 11): ~45 ready-made glows that only slide and fade; night only
const flies = (() => {
  const layer = document.getElementById("flies");
  const S = 64, c = document.createElement("canvas"); c.width = c.height = S; const x = c.getContext("2d"), g = x.createRadialGradient(S / 2, S / 2, 0, S / 2, S / 2, S / 2);
  g.addColorStop(0, "rgba(214,255,176,.6)"); g.addColorStop(.35, "rgba(190,255,150,.22)"); g.addColorStop(1, "rgba(190,255,150,0)"); x.fillStyle = g; x.fillRect(0, 0, S, S);
  x.fillStyle = "rgba(240,255,215,1)"; x.beginPath(); x.arc(S / 2, S / 2, S * .055, 0, 6.283); x.fill();
  const st = document.createElement("style"); st.textContent = `.ff{background-image:url(${c.toDataURL()})}`; document.head.appendChild(st);
  const Rn = (i, k) => { const s = Math.sin(i * 127.1 + k * 311.7) * 43758.5453; return s - Math.floor(s); };
  const m = Array.from({ length: 45 }, (_, i) => { const e = document.createElement("div"); e.className = "ff"; layer.appendChild(e); return { e, x: Rn(i, 5), y: Rn(i, 6), s: .25 + Rn(i, 7) * .6, r: 1 + Rn(i, 8) * 2.2, p: Rn(i, 9) * 6.283 }; });
  let on = false, T = 0, prev = 0, id = 0, count = 0;
  function place() { const sx = 1.6;
    for (let i = 0; i < count; i++) { const q = m[i]; const y = ((q.y * 1080 - T * q.s * 14 * sx) % 1080 + 1080) % 1080, px = q.x * 1920 + Math.sin(T * .4 + q.p) * 18 * sx, a = (.25 + .35 * Math.sin(T * 1.6 + q.p * 3)) * 1.4, d = q.r * 14 * sx;
      if (q.d !== d) { q.d = d; q.e.style.width = q.e.style.height = d + "px"; } const o = Math.round(Math.max(0, Math.min(1, a)) * 50) / 50, tx = Math.round(px - d / 2), ty = Math.round(y - d / 2);
      // only what changed is written (whole pixels, opacity in 2% steps), so a still fly costs nothing
      if (q.o !== o) { q.o = o; q.e.style.opacity = o; } if (q.tx !== tx || q.ty !== ty) { q.tx = tx; q.ty = ty; q.e.style.transform = `translate3d(${tx}px,${ty}px,0)`; } } }
  // 15 fps: ShrineDock's cap for its clock fireflies (ClockWindow.cs)
  function loop(t) { if (!on) return; id = requestAnimationFrame(loop); if (t - prev < (window.__ffms || 66)) return; const dt = Math.min(.1, (t - prev) / 1000); prev = t; T += dt; place(); }
  // still: one frame, held. k: how many of the 45 are out
  return { set(b, k = 1) {
    const c = b ? Math.max(1, Math.round(45 * k)) : 0;
    if (c !== count) { m.forEach((q, i) => q.e.style.display = i < c ? "" : "none"); count = c; }
    const run = b && !paused && !still(); layer.style.display = b ? "" : "none"; if (b) place();
    if (run && !on) { on = true; prev = 0; id = requestAnimationFrame(loop); } else if (!run && on) { on = false; cancelAnimationFrame(id); } } };
})();

// ---------- the day clock: where the sky is, applied to everything that follows time
// Resting: nothing runs except one timer for the next blend (at most a minute away). Blending: one step every 2 s.
let dayTimer = 0;
const lerp = (x, y, k) => x + (y - x) * k;
function applyTime() {
  const t = now(), s = stateAt(t), e = ease(s.f), A = FEEL[s.a], B = FEEL[s.b];
  const n = lerp(A.n, B.n, e), ff = lerp(A.ff, B.ff, e), sheen = A.sheen.map((v, i) => lerp(v, B.sheen[i], e));
  const key = `${s.a}|${s.b}|${e.toFixed(3)}`, changed = !cur || cur.key !== key;
  const wasNight = cur ? cur.n >= .5 : false;
  if (changed) cur = { a: s.a, b: s.b, f: s.f, e, n, ff, sheen, key, drawn: false };
  if (changed) { window.__sky = { a: s.a, b: s.b, e }; dispatchEvent(new Event("skytime")); }
  const next = (s.b + 1) % TIMES.length;
  if (ok) ensure([TIMES[s.a], TIMES[s.b]], s.f >= 1 ? TIMES[next] : null);
  stage.style.setProperty("--n", n.toFixed(4));
  stage.classList.toggle("day", n <= 0);
  if (n > 0) moonTonight();
  flies.set(n > 0 && ff > 0, ff * FFM);
  if (!ok) { fbA.style.backgroundImage = `url(${artOf(TIMES[s.a])})`; fbB.style.backgroundImage = `url(${artOf(TIMES[s.b])})`; fbB.style.opacity = e.toFixed(4); }
  if (changed) paint();
  if ((n >= .5) !== wasNight) planShoot();
  return s;
}
function dayStep() {
  clearTimeout(dayTimer); dayTimer = 0;
  if (paused) return;
  const s = applyTime(), t = now();
  const wait = s.f < 1 ? Math.max(100, 2000 / SPEED) : Math.min(60e3, Math.max(50, (nextBlend(t) - t) / SPEED + 20));
  dayTimer = setTimeout(dayStep, wait);
}

// ---------- input: the page's own pointer, and the host's calls
const toWater = (x, y) => [x / innerWidth, 1 - y / innerHeight];
let RIPPLES = true, FFM = 1;   // settings (sheet 28): ripples on click, fireflies Few .45 / Some .75 / Many 1
function click(x, y) { if (!RIPPLES || !ok || paused || still() || !cur || !cur.drawn) return; const [u, v] = toWater(x, y); keepShown(); drop(u, v, .045 * 1.5, .14); wake(); }
function drag(x, y) { if (!ok || paused || still() || !cur || !cur.drawn) return; const [u, v] = toWater(x, y); keepShown(); drop(u, v, .03, .012); wake(); }
let down = false;
addEventListener("pointerdown", e => { down = true; click(e.clientX, e.clientY); });
addEventListener("pointermove", e => { if (down && !(e.buttons & 1)) down = false; if (!down) return; for (const ev of (e.getCoalescedEvents ? e.getCoalescedEvents() : [e])) drag(ev.clientX, ev.clientY); });
addEventListener("pointerup", () => down = false); addEventListener("pointercancel", () => down = false); addEventListener("blur", () => down = false);
addEventListener("resize", size);

function motionChanged() {
  stage.classList.toggle("still", still());
  if (still()) settleWater();
  if (cur) flies.set(cur.n > 0 && cur.ff > 0, cur.ff * FFM); planShoot();
}
rm.addEventListener ? rm.addEventListener("change", motionChanged) : rm.addListener(motionChanged);

window.Shrine = {
  drop: (x, y) => click(+x, +y),
  move: (x, y) => drag(+x, +y),
  // settings (sheet 28): {ripples, ff, scene: "follow"|"dawn"|"day"|"dusk"|"night"}
  cfg(o) {
    if ("ripples" in o) RIPPLES = !!o.ripples;
    if ("ff" in o) { FFM = +o.ff || 1; if (cur) flies.set(cur.n > 0 && cur.ff > 0, cur.ff * FFM); }
    if ("scene" in o) {
      const d = new Date(), s = sunFor(Date.now()), at = { dawn: s.rise + 20 * 60e3, day: (d.setHours(12, 30, 0, 0), +d), dusk: s.set - 10 * 60e3, night: (d.setHours(22, 0, 0, 0), +d) }[o.scene];
      skyStart = at ? at - (Date.now() - base) * SPEED : base;
      if (!paused) { clearTimeout(dayTimer); dayTimer = 0; dayStep(); }
    }
  },
  setMotion(m) { motion = m === "still" ? "still" : "full"; motionChanged(); },
  pause(b) {
    b = !!b; if (b === paused) return; paused = b; stage.classList.toggle("paused", b);
    if (b) { settleWater(); clearTimeout(dayTimer); dayTimer = 0; clearTimeout(shootTimer); shootTimer = 0; shootCv.getAnimations().forEach(a => a.cancel()); if (cur) flies.set(cur.n > 0 && cur.ff > 0, cur.ff * FFM); }
    else { dayStep(); paint(); planShoot(); }
  },
};

// ---------- start
const fbA = document.getElementById("fbA"), fbB = document.getElementById("fbB");
if (!ok) { document.getElementById("fallback").style.display = "block"; cv.style.display = "none"; }   // no usable WebGL: the pictures, cross-faded, no water
size();
window.__flies = flies;   // for measuring from the host
dayStep();
planShoot();
})();
