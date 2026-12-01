// Shrine on the Mac: shared kit for dock.html, strip.html and start.html.
// The material code below is sheet 15's widget kit (15-decide.html, #kitjs) already run through
// relight(kitjs, MATS.cream): cream enamel rail with gi orange joints, carnelian gems, lit ink inside
// with lilac contour lines. Do not hand-edit the colours; re-export from the sheet instead.
"use strict";
let UID = 0;
// ---------- shared gradients (one hidden svg on the page)
document.body.insertAdjacentHTML("afterbegin", `<svg width="0" height="0" style="position:absolute" aria-hidden="true"><defs>
  <linearGradient id="brassV" x1="0" y1="0" x2="0" y2="1"><stop offset="0" stop-color="#f4e2c7"/><stop offset=".4" stop-color="#eed5b5"/><stop offset=".8" stop-color="#e0ae87"/><stop offset="1" stop-color="#cb714a"/></linearGradient>
  <linearGradient id="brassH" x1="0" y1="0" x2="1" y2="0"><stop offset="0" stop-color="#cb6f48"/><stop offset=".35" stop-color="#f6e8d1"/><stop offset=".55" stop-color="#eed6b5"/><stop offset="1" stop-color="#c35932"/></linearGradient>
  <radialGradient id="gemCore" cx=".5" cy=".5" r=".5" fx=".36" fy=".3"><stop offset="0" stop-color="#FFF1E6"/><stop offset="0.22" stop-color="#ffc49a"/><stop offset="0.55" stop-color="#fc904f"/><stop offset="0.86" stop-color="#e8603a"/><stop offset="1" stop-color="#f4b48a"/></radialGradient>
  <radialGradient id="gemRing" cx=".5" cy=".5" r=".5"><stop offset=".5" stop-color="#b54f30"/><stop offset=".62" stop-color="#cc734c"/><stop offset=".8" stop-color="#edd1af"/><stop offset=".92" stop-color="#e7c49d"/><stop offset="1" stop-color="#6e2c39"/></radialGradient>
  <linearGradient id="topLight" x1="0" y1="0" x2="0" y2="1"><stop offset="0" stop-color="#fff" stop-opacity=".38"/><stop offset=".5" stop-color="#fff" stop-opacity="0"/><stop offset="1" stop-color="#000" stop-opacity=".22"/></linearGradient>
  <linearGradient id="bevelTop" x1="0" y1="0" x2="0" y2="1"><stop offset="0" stop-color="#b8b3ca" stop-opacity="0.85"/><stop offset="0.5" stop-color="#6b6394" stop-opacity="0.5"/><stop offset="1" stop-color="#41377c" stop-opacity="0.4"/></linearGradient>
  <linearGradient id="amberV" x1="0" y1="0" x2="0" y2="1"><stop offset="0" stop-color="#FFD089"/><stop offset="1" stop-color="#E8952E"/></linearGradient>
  <filter id="cyGlow" x="-50%" y="-50%" width="200%" height="200%"><feGaussianBlur stdDeviation="2.4" result="b"/><feMerge><feMergeNode in="b"/><feMergeNode in="SourceGraphic"/></feMerge></filter>
  <filter id="softShadow" x="-20%" y="-20%" width="140%" height="150%"><feDropShadow dx="0" dy="5" stdDeviation="7" flood-color="#000" flood-opacity=".55"/></filter>
</defs></svg>`);

function faceGrad(id, cx, cy, r) {
  return `<radialGradient id="${id}" gradientUnits="userSpaceOnUse" cx="${cx}" cy="${cy * .9}" r="${r}"><stop offset="0" stop-color="#3a3172"/><stop offset=".55" stop-color="#231d47"/><stop offset="1" stop-color="#130e28"/></radialGradient>`;
}
// faint contour lines, smooth closed curves (seeded so they never jump)
function contours(cx, cy, R, seed = 3, n = 5, faint = 1) {
  let s = seed; const rnd = () => (s = (s * 9301 + 49297) % 233280) / 233280;
  let out = "";
  for (let c = 0; c < n; c++) {
    const ox = cx + (rnd() - .5) * R * 1.1, oy = cy + (rnd() - .5) * R * 1.1, base = R * (.18 + rnd() * .3), ph = [rnd() * 6, rnd() * 6, rnd() * 6];
    for (let ring = 0; ring < 3; ring++) {
      const rr = base * (1 + ring * .42), pts = [];
      for (let i = 0; i < 48; i++) { const a = i / 48 * Math.PI * 2, w = 1 + .22 * Math.sin(a * 2 + ph[0]) + .12 * Math.sin(a * 3 + ph[1]) + .07 * Math.sin(a * 5 + ph[2]); pts.push([ox + Math.cos(a) * rr * w, oy + Math.sin(a) * rr * w]); }
      out += `<path d="${smooth(pts)}" fill="none" stroke="#a49ed6" stroke-opacity="${(.34 - ring * .07) * (faint ?? 1)}" stroke-width="1.1"/>`;
    }
  }
  return out;
}
function smooth(p) { // closed Catmull-Rom → cubic Bézier
  let d = `M${p[0][0].toFixed(1)} ${p[0][1].toFixed(1)}`;
  for (let i = 0; i < p.length; i++) {
    const p0 = p[(i - 1 + p.length) % p.length], p1 = p[i], p2 = p[(i + 1) % p.length], p3 = p[(i + 2) % p.length];
    d += ` C${(p1[0] + (p2[0] - p0[0]) / 6).toFixed(1)} ${(p1[1] + (p2[1] - p0[1]) / 6).toFixed(1)} ${(p2[0] - (p3[0] - p1[0]) / 6).toFixed(1)} ${(p2[1] - (p3[1] - p1[1]) / 6).toFixed(1)} ${p2[0].toFixed(1)} ${p2[1].toFixed(1)}`;
  }
  return d + "Z";
}
// a gem stud: brass ring, dark groove, cyan gem lit from the top-left; lit = a soft halo
function gem(cx, cy, R, lit = false, cls = "") {
  return `<g class="${cls}">${`<circle cx="${cx}" cy="${cy}" r="${R * 1.9}" fill="url(#gemHalo)" class="halo" opacity="${lit ? 1 : 0}"/>`}
    <circle cx="${cx}" cy="${cy}" r="${R * 1.35}" fill="rgba(253,146,80,.32)" style="filter:blur(${Math.max(1.2, R * .22)}px)"/><circle cx="${cx}" cy="${cy + R * .12}" r="${R}" fill="#000" opacity=".35"/>
    <circle cx="${cx}" cy="${cy}" r="${R}" fill="url(#gemRing)"/>
    <circle cx="${cx}" cy="${cy}" r="${R * .58}" fill="#722e39"/>
    <circle cx="${cx}" cy="${cy}" r="${R * .5}" fill="url(#gemCore)"/>
    <ellipse cx="${cx - R * .17}" cy="${cy - R * .2}" rx="${R * .16}" ry="${R * .11}" fill="#fff" opacity=".75"/></g>`;
}
document.querySelector("defs").insertAdjacentHTML("beforeend", `<radialGradient id="gemHalo" ><stop offset="0" stop-color="#fbcd5e" stop-opacity="0.75"/><stop offset="0.45" stop-color="#fbcd5e" stop-opacity="0.25"/><stop offset="1" stop-color="#fbcd5e" stop-opacity="0"/></radialGradient>`);

// ---------- the dock rail's plates: the brass is a row of plates of slightly different tone, parted by soft dark
// joints at uneven spacing, the corners a touch darker where the rim bends into the gem (sampled from frame-soft.png
// and dock-tile.png)
document.querySelector("defs").insertAdjacentHTML("beforeend", `
  <linearGradient id="jointX" x1="0" y1="0" x2="1" y2="0"><stop offset="0" stop-color="#833637" stop-opacity="0"/><stop offset=".3" stop-color="#833637" stop-opacity=".9"/><stop offset=".62" stop-color="#6a2a3a" stop-opacity=".95"/><stop offset=".75" stop-color="#f9eedc" stop-opacity=".35"/><stop offset="1" stop-color="#f9eedc" stop-opacity="0"/></linearGradient>
  <linearGradient id="jointY" x1="0" y1="0" x2="0" y2="1"><stop offset="0" stop-color="#833637" stop-opacity="0"/><stop offset=".3" stop-color="#833637" stop-opacity=".9"/><stop offset=".62" stop-color="#6a2a3a" stop-opacity=".95"/><stop offset=".75" stop-color="#f9eedc" stop-opacity=".35"/><stop offset="1" stop-color="#f9eedc" stop-opacity="0"/></linearGradient>`);
function seeded(seed) { let s = seed * 7919 % 233280 || 1; return () => (s = (s * 9301 + 49297) % 233280) / 233280; }
function plateTone(v) { return v > 0 ? `fill="#fffbf3" fill-opacity="${(v * .13).toFixed(3)}"` : `fill="#4a1a3e" fill-opacity="${(-v * .2).toFixed(3)}"`; }
function rimPlates(id, w, h, rim, r, ir, seed = 5) {
  const rnd = seeded(seed + w + h), out = [], j = Math.max(2.6, rim * .42);
  const cuts = len => { const use = len - 2 * r, n = Math.max(1, Math.round(use / 105)), xs = [r]; for (let i = 1; i <= n; i++) xs.push(r + use * i / (n + 1) + (rnd() - .5) * use / (n + 1) * .7); xs.push(len - r); return xs; };
  const edge = (len, horiz, at) => {
    const xs = cuts(len);
    for (let i = 0; i < xs.length - 1; i++) {
      const a = xs[i], b = xs[i + 1], t = plateTone(rnd() * 2 - 1);
      out.push(horiz ? `<rect x="${a}" y="${at}" width="${b - a}" height="${rim}" ${t}/>` : `<rect x="${at}" y="${a}" width="${rim}" height="${b - a}" ${t}/>`);
    }
    xs.slice(1, -1).forEach(x => out.push(horiz ? `<rect x="${x - j / 2}" y="${at}" width="${j}" height="${rim}" fill="url(#jointX)"/>` : `<rect x="${at}" y="${x - j / 2}" width="${rim}" height="${j}" fill="url(#jointY)"/>`));
    // the bend into each corner is a darker piece, parted by a joint
    [r, len - r].forEach(x => out.push(horiz ? `<rect x="${x - j / 2}" y="${at}" width="${j}" height="${rim}" fill="url(#jointX)"/>` : `<rect x="${at}" y="${x - j / 2}" width="${rim}" height="${j}" fill="url(#jointY)"/>`));
  };
  edge(w, true, 0); edge(w, true, h - rim); edge(h, false, 0); edge(h, false, w - rim);
  [[0, 0], [w - r, 0], [0, h - r], [w - r, h - r]].forEach(([x, y]) => out.push(`<rect x="${x}" y="${y}" width="${r}" height="${r}" fill="#4a1a3e" fill-opacity=".14"/>`));
  return `<mask id="${id}rm"><rect x="0" y="0" width="${w}" height="${h}" rx="${r}" fill="#fff"/><rect x="${rim}" y="${rim}" width="${w - 2 * rim}" height="${h - 2 * rim}" rx="${ir}" fill="#000"/></mask><g mask="url(#${id}rm)">${out.join("")}</g>`;
}
// the same on a ring: plates as arcs, joints across the band, kept clear of the gems
// ---------- the tile / slate: the dock tile's shape at any size (rounded rim, gems on the corners)
function slateSvg(w, h, opt = {}) {
  const id = "shslate" + (++UID), rim = opt.rim ?? Math.max(7, Math.min(10, Math.min(w, h) * .07)), r = opt.r ?? Math.min(26, Math.min(w, h) * .16), g = opt.gem ?? Math.max(7, Math.min(12, Math.min(w, h) * .085)), hot = opt.hot;
  const ir = Math.max(4, r - rim + 2), gx = rim * .55 + g * .55;
  return `<svg class="slate-svg" width="${w}" height="${h}" viewBox="0 0 ${w} ${h}" style="overflow:visible"><defs>${faceGrad(id, w / 2, h / 2, Math.max(w, h) * .62)}
      <clipPath id="${id}c"><rect x="${rim}" y="${rim}" width="${w - 2 * rim}" height="${h - 2 * rim}" rx="${ir}"/></clipPath></defs>
    <g ${opt.shadow === false ? "" : 'filter="url(#softShadow)"'}>
      <rect x=".5" y=".5" width="${w - 1}" height="${h - 1}" rx="${r}" fill="url(#brassV)" stroke="#6e2c39" stroke-opacity=".7"/>
      ${rimPlates(id, w, h, rim, r, ir, opt.seed || 7)}
      <rect x="2" y="2" width="${w - 4}" height="${h - 4}" rx="${r - 1.5}" fill="none" stroke="#fbf1e1" stroke-opacity=".35" stroke-width="1"/>
      <rect x="${rim}" y="${rim}" width="${w - 2 * rim}" height="${h - 2 * rim}" rx="${ir}" fill="url(#${id})"/>
      <g clip-path="url(#${id}c)">${opt.contours === false ? "" : contours(w / 2, h / 2, Math.max(w, h) * .55, opt.seed || 7, opt.n ?? (w * h > 60000 ? 2 : Math.max(2, Math.round(w * h / 22000))), opt.faint)}
        <rect x="${rim}" y="${rim}" width="${w - 2 * rim}" height="${h - 2 * rim}" rx="${ir}" fill="none" stroke="#000" stroke-opacity=".45" stroke-width="6" style="filter:blur(3px)"/>
        ${hot ? `<rect x="${rim}" y="${rim}" width="${w - 2 * rim}" height="${h - 2 * rim}" fill="url(#${id}h)"/>` : ""}</g>
      ${hot ? `<defs><radialGradient id="${id}h" cx=".5" cy=".55" r=".6"><stop offset="0" stop-color="#fbcd5e" stop-opacity=".22"/><stop offset="1" stop-color="#7feee4" stop-opacity="0"/></radialGradient></defs>` : ""}
      <rect x="${rim - .5}" y="${rim - .5}" width="${w - 2 * rim + 1}" height="${h - 2 * rim + 1}" rx="${ir + .5}" fill="none" stroke="url(#bevelTop)" stroke-width="1.5"/>
      ${opt.gems === false ? "" : gem(gx, gx, g) + gem(w - gx, gx, g) + gem(gx, h - gx, g) + gem(w - gx, h - gx, g)}
    </g></svg>`;
}

document.querySelector("defs").insertAdjacentHTML("beforeend", `<radialGradient id="gemCoreDim" cx=".5" cy=".5" r=".5" fx=".36" fy=".3"><stop offset="0" stop-color="#f7d3bd"/><stop offset="0.22" stop-color="#e8946a"/><stop offset="0.55" stop-color="#c2552e"/><stop offset="0.86" stop-color="#8a3a20"/><stop offset="1" stop-color="#c27a5a"/></radialGradient><radialGradient id="gemCoreLit" cx=".5" cy=".5" r=".5" fx=".36" fy=".3"><stop offset="0" stop-color="#FFFFFF"/><stop offset="0.22" stop-color="#fff0c4"/><stop offset="0.55" stop-color="#fbcd5e"/><stop offset="0.86" stop-color="#e0a52e"/><stop offset="1" stop-color="#ffe6a3"/></radialGradient>`);

// ---------- housings for the digital clock and the framed PC monitor
// "brass": the dock tile's rim and corner gems. "wood": the same, with a dark walnut top band. "dark": a matte navy
// body with no rim; the brass is only a thin trim round each window (drawn by the page with .trim).
const WOOD_TOP = 26;
function housingSvg(w, h, kind) {
  const id = "shhouse" + (++UID);
  if (kind === "dark") return `<svg width="${w}" height="${h}" viewBox="0 0 ${w} ${h}" style="overflow:visible"><defs>
      <linearGradient id="${id}" x1="0" y1="0" x2="0" y2="1"><stop offset="0" stop-color="#191431"/><stop offset=".5" stop-color="#18122f"/><stop offset="1" stop-color="#16112d"/></linearGradient>
      <filter id="${id}n"><feTurbulence type="fractalNoise" baseFrequency=".9" numOctaves="2" seed="3"/><feColorMatrix values="0 0 0 0 1  0 0 0 0 1  0 0 0 0 1  0 0 0 .05 0"/><feComposite in2="SourceGraphic" operator="in"/></filter></defs>
    <g filter="url(#softShadow)"><rect x=".5" y=".5" width="${w - 1}" height="${h - 1}" rx="22" fill="url(#${id})" stroke="#150f2b"/>
    <rect x=".5" y=".5" width="${w - 1}" height="${h - 1}" rx="22" fill="#fff" filter="url(#${id}n)"/>
    <rect x="1.5" y="1.5" width="${w - 3}" height="${h - 3}" rx="21" fill="none" stroke="#7a739f" stroke-opacity=".28"/>
    <rect x="1.5" y="1.5" width="${w - 3}" height="${h * .5}" rx="21" fill="url(#topLight)" opacity=".35"/></g></svg>`;
  const body = slateSvg(w, h, { r: 24, rim: 7.5, gem: 8, seed: 6, faint: .6, contours: kind !== "wood" });
  if (kind !== "wood") return body;
  // walnut band inside the rim, across the top: grain from stretched noise, lit from above
  const band = `<svg width="${w}" height="${h}" viewBox="0 0 ${w} ${h}" style="position:absolute;inset:0;overflow:visible"><defs>
      <linearGradient id="${id}w" x1="0" y1="0" x2="0" y2="1"><stop offset="0" stop-color="#c35831"/><stop offset=".55" stop-color="#8a3936"/><stop offset="1" stop-color="#57203d"/></linearGradient>
      <filter id="${id}g" x="0" y="0" width="100%" height="100%"><feTurbulence type="fractalNoise" baseFrequency=".004 .32" numOctaves="3" seed="11"/><feColorMatrix values="0 0 0 0 .12  0 0 0 0 .07  0 0 0 0 .03  1.4 0 0 0 -.45"/><feComposite in2="SourceGraphic" operator="in"/></filter>
      <clipPath id="${id}c"><path d="M10 ${10 + 16} Q10 10 ${10 + 16} 10 L${w - 26} 10 Q${w - 10} 10 ${w - 10} 26 L${w - 10} ${10 + WOOD_TOP} L10 ${10 + WOOD_TOP}Z"/></clipPath></defs>
    <g clip-path="url(#${id}c)"><rect x="10" y="10" width="${w - 20}" height="${WOOD_TOP}" fill="url(#${id}w)"/><rect x="10" y="10" width="${w - 20}" height="${WOOD_TOP}" fill="#000" filter="url(#${id}g)"/>
      <rect x="10" y="10" width="${w - 20}" height="1.5" fill="#f0d9ba" opacity=".35"/><rect x="10" y="${10 + WOOD_TOP - 2}" width="${w - 20}" height="2" fill="#000" opacity=".5"/></g></svg>`;
  return `<div style="position:relative;width:${w}px;height:${h}px">${body}${band}</div>`;
}


// ---------- round seal (Start footer): the gem ring with an ink well (sheet 15, .seal[data-seal])
function sealSvg(z) {
  return `<svg width="${z}" height="${z}" viewBox="0 0 40 40" style="position:absolute;inset:0;overflow:visible"><circle cx="20" cy="21" r="19" fill="#000" opacity=".3"/><circle cx="20" cy="20" r="19" fill="url(#gemRing)"/><circle cx="20" cy="20" r="13" fill="#1a1532"/><circle cx="20" cy="20" r="13" fill="url(#topLight)" opacity=".5"/></svg>`;
}
// ---------- line icons in the kit's style: 1.6 px strokes, round caps, cloud white idle, gold when hot
const ICON = {
  search: '<circle cx="10.5" cy="10.5" r="6"/><path d="M15 15l5 5"/>',
  power: '<path d="M12 3.5v8"/><path d="M7.2 6.8a7 7 0 1 0 9.6 0"/>',
  tasks: '<path d="M5 7h14M5 12h14M5 17h9"/>',
  more: '<circle cx="6" cy="12" r=".9"/><circle cx="12" cy="12" r=".9"/><circle cx="18" cy="12" r=".9"/>',
  lock: '<rect x="6" y="11" width="12" height="9" rx="2.2"/><path d="M8.5 11V8.5a3.5 3.5 0 0 1 7 0V11"/>',
};
const ico = (n, s = 18, hot = false) => `<svg width="${s}" height="${s}" viewBox="0 0 24 24" fill="none" stroke="${hot ? "#fbcd5e" : "#fcf9f1"}" stroke-width="1.6" stroke-linecap="round" stroke-linejoin="round" style="${hot ? "filter:drop-shadow(0 0 4px rgba(251,205,94,.7))" : ""}">${ICON[n]}</svg>`;

// ---------- the pins (sheet 15's ART.dock order) and their art
// size = the icon's drawn size on a 72 px dock tile; glyph = recoloured line art (idle cloud white / hot gold)
const PINS = [
  { key: "start", name: "Start", bundle: null, size: 40, glyph: "emblem" },
  { key: "files", name: "Files", bundle: "com.apple.finder", size: 36, glyph: "files" },
  { key: "samara", name: "Samara", bundle: "com.aang.browser", size: 44 },
  { key: "claude", name: "Claude", bundle: "com.anthropic.claudefordesktop", size: 40 },
  { key: "shadow", name: "Shadow", bundle: "com.electron.shadow", size: 44 },
  { key: "chrome", name: "Chrome", bundle: "com.google.Chrome", size: 42 },
  { key: "spotify", name: "Spotify", bundle: "com.spotify.client", size: 42 },
  { key: "terminal", name: "Terminal", bundle: "com.apple.Terminal", size: 42 },
];
const pinArt = (p, hot) => "icons/" + (p.glyph ? `${p.glyph}-${hot ? "hot" : "idle"}` : p.key) + ".png";
const pinByBundle = b => PINS.find(p => p.bundle && p.bundle === b);
const esc = s => String(s ?? "").replace(/[&<>"']/g, c => ({ "&": "&amp;", "<": "&lt;", ">": "&gt;", '"': "&quot;", "'": "&#39;" }[c]));

// ---------- the bridge
const QS = new URLSearchParams(location.search);
function post(obj) {
  const h = window.webkit && window.webkit.messageHandlers && window.webkit.messageHandlers.shrine;
  if (h) h.postMessage(obj); else console.log("[shrine →host]", JSON.stringify(obj));
}
// Every page sets Shrine.render(S, changedKeys); the host calls Shrine.state({...any subset...}).
window.Shrine = {
  S: { screen: QS.get("screen") || "sansui", running: [], front: null, want: [], windows: [], tailscale: { on: false, peers: [] }, volume: 50, muted: false, apps: [], recent: [], dock: "sleep" },
  render: () => {},
  state(obj) {
    if (!obj || typeof obj !== "object") return;
    const changed = Object.keys(obj);
    Object.assign(this.S, obj);
    document.documentElement.dataset.screen = this.S.screen;
    this.render(this.S, changed);
  },
};
document.documentElement.dataset.screen = Shrine.S.screen;
const DEMO = QS.get("demo") === "1";
if (DEMO) document.documentElement.classList.add("demo");
// fetch the font up front so the first hover name never shows a fallback face
if (document.fonts) ["italic 600 16px", "italic 400 14px", "600 14px", "400 12.5px"].forEach(f => document.fonts.load(f + ' "Exo 2"'));
