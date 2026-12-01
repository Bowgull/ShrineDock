// Dragon Radar Finder, the page (sheet 20). Talks to shrine/radar.lua over webkit.messageHandlers.radar;
// with ?demo=1 (or outside Hammerspoon) a pretend host with pretend files answers instead.
(function () {
  "use strict";
  const $ = (id) => document.getElementById(id);
  const qs = new URLSearchParams(location.search);
  const H = window.webkit && window.webkit.messageHandlers && window.webkit.messageHandlers.radar;
  const DEMO = qs.has("demo") || !H;
  const root = document.documentElement;
  if (DEMO) {
    root.classList.add("demo");
    // in a browser, shrink the 1240x720 window to fit the page (the real one is always 1:1)
    const fit = () => { const k = Math.min(1, (innerWidth - 32) / 1240, (innerHeight - 32) / 720); const w = document.getElementById("win"); if (w) w.style.transform = `scale(${k}) translate(-620px,-360px)`; };
    addEventListener("resize", fit); addEventListener("DOMContentLoaded", fit); setTimeout(fit, 0);
  }

  // ---------- bridge
  let seq = 0; const waiting = {};
  function post(m) { if (DEMO) Demo.handle(m); else H.postMessage(m); }
  function ask(cmd, args) { return new Promise((res) => { const id = ++seq; waiting[id] = res; post(Object.assign({}, args || {}, { cmd, id })); }); }
  function tell(cmd, args) { post(Object.assign({}, args || {}, { cmd })); }
  window.Radar = {
    reply(id, v) { const f = waiting[id]; if (f) { delete waiting[id]; f(v || {}); } },
    push(m) { if (m && m.k === "thumb") gotThumb(m.v); },
    shown() { if (st.place === "home" && st.view === "radar") refreshScan(); },
  };

  // ---------- state
  const KINDS = [["all", "All Files"], ["folder", "Folders", "l-folder"], ["doc", "Documents", "l-doc"], ["img", "Images", "l-img"], ["mov", "Movies", "l-mov"], ["mus", "Music", "l-mus"], ["other", "Other", "l-other"]];
  const KIND_NAME = { folder: "Folder", doc: "Document", pdf: "PDF document", md: "Markdown document", img: "Image", mov: "Movie", mus: "Audio", zip: "Archive", app: "Application", other: "File" };
  const SECTOR = { folder: 0, doc: 60, img: 120, mov: 180, mus: 240, other: 300 };
  const THUMBABLE = { img: 1, mov: 1, pdf: 1 };
  const st = {
    s: { theme: "green", style: "classic", anim: true, sound: true, chrome: true, view: "radar", count: 64 },
    balls: [], home: "", db: "", view: "radar", place: "home", scan: null, list: null, kind: "all",
    q: "", res: null, sel: null, zoom: 1, back: [], fwd: [], thumbs: {}, want: {}, busy: 0, free: null, pos: new Map(),
  };
  const R = 196;            // the live screen's radius over the painted radar (520 wide)

  // ---------- small helpers
  const esc = (s) => String(s == null ? "" : s).replace(/[&<>"']/g, (c) => ({ "&": "&amp;", "<": "&lt;", ">": "&gt;", '"': "&quot;", "'": "&#39;" }[c]));
  const size = (b) => { if (!b) return "Zero KB"; const u = ["bytes", "KB", "MB", "GB", "TB"]; let i = 0, n = b; while (n >= 1000 && i < 4) { n /= 1000; i++; } return (i ? n.toFixed(n < 10 ? 1 : 0) : n) + " " + u[i]; };
  const date = (t) => t ? new Date(t * 1000).toLocaleDateString("en-US", { month: "short", day: "numeric", year: "numeric" }) : "";
  const hash = (s) => { let h = 2166136261; for (let i = 0; i < s.length; i++) { h ^= s.charCodeAt(i); h = Math.imul(h, 16777619); } return (h >>> 0) / 4294967295; };
  const dirOf = (p) => p.replace(/\/[^/]+\/?$/, "") || "/";
  const nameOf = (p) => p === st.home ? "Home" : (p === "/" ? "Macintosh HD" : p.replace(/\/$/, "").split("/").pop());
  const ballIndex = (p) => st.balls.findIndex((b) => b.p === p);
  const inBall = (p) => st.balls.findIndex((b) => p === b.p || p.startsWith(b.p + "/"));
  function where(p) {
    const d = dirOf(p); const bi = inBall(d);
    if (bi >= 0) { const b = st.balls[bi]; const rest = d.slice(b.p.length).split("/").filter(Boolean); return [(bi + 1) + " " + b.n].concat(rest).join(" › "); }
    if (d === st.db) return "Dragon Balls";
    if (st.home && d.startsWith(st.home)) return "~" + d.slice(st.home.length);
    return d;
  }
  function icon(it, cls) {
    const bi = ballIndex(it.p);
    if (bi >= 0) return `<img src="balls/ball-${bi + 1}.png" alt="" class="${cls || ""}">`;
    const k = it.k || "other";
    return `<svg class="${k === "folder" ? "f" : ""} ${cls || ""}"><use href="#i-${KIND_NAME[k] ? k : "other"}"/></svg>`;
  }

  // ---------- sound (quiet, short, only for real events)
  let ac;
  function tone(f0, f1, dur, vol, type, delay) {
    if (!st.s.sound) return;
    try {
      ac = ac || new (window.AudioContext || window.webkitAudioContext)();
      const t = ac.currentTime + (delay || 0), o = ac.createOscillator(), g = ac.createGain();
      o.type = type || "sine"; o.frequency.setValueAtTime(f0, t); o.frequency.exponentialRampToValueAtTime(f1, t + dur);
      g.gain.setValueAtTime(0, t); g.gain.linearRampToValueAtTime(vol, t + .012); g.gain.exponentialRampToValueAtTime(.0001, t + dur);
      o.connect(g).connect(ac.destination); o.start(t); o.stop(t + dur + .02);
    } catch (e) { }
  }
  function paper() {
    if (!st.s.sound) return;
    try {
      ac = ac || new (window.AudioContext || window.webkitAudioContext)();
      const n = ac.sampleRate * .14, b = ac.createBuffer(1, n, ac.sampleRate), d = b.getChannelData(0);
      for (let i = 0; i < n; i++) d[i] = (Math.random() * 2 - 1) * Math.pow(1 - i / n, 2);
      const s = ac.createBufferSource(), f = ac.createBiquadFilter(), g = ac.createGain();
      f.type = "bandpass"; f.frequency.value = 2200; f.Q.value = .8; g.gain.value = .05;
      s.buffer = b; s.connect(f).connect(g).connect(ac.destination); s.start();
    } catch (e) { }
  }
  const sfx = {
    open() { tone(330, 660, .16, .035, "sine"); tone(660, 990, .22, .03, "sine", .12); },
    tick() { tone(1500, 1400, .04, .02, "triangle"); },
    move() { tone(880, 660, .12, .03, "sine"); tone(660, 520, .16, .025, "sine", .09); },
    trash: paper,
  };

  // ---------- settings
  function applySettings() {
    const s = st.s;
    document.body.classList.remove("t-green", "t-blue", "t-orange", "t-violet"); document.body.classList.add("t-" + s.theme);
    document.body.classList.toggle("anim", !!s.anim);
    $("win").classList.toggle("plain", !s.chrome);
    document.querySelectorAll("[data-set]").forEach((el) => {
      const k = el.dataset.set;
      if (el.classList.contains("tog")) el.classList.toggle("off", !s[k]);
      else el.querySelectorAll("span").forEach((sp) => sp.classList.toggle("on", String(s[k]) === sp.dataset.v));
    });
    $("themes").querySelectorAll("span").forEach((sp) => sp.classList.toggle("on", sp.dataset.t === s.theme));
    if (!s.anim) $("sweep").classList.remove("go"); else if (st.busy) $("sweep").classList.add("go");
  }
  function setSetting(k, v) {
    st.s[k] = v; applySettings(); tell("settings", { settings: st.s });
    if (k === "count" && st.place === "home") { st.scan = null; load(); }
    if (k === "style") drawRadar();
  }
  (function themes() {
    const th = [["green", "#d6f2da", "#86c598"], ["blue", "#d8eafb", "#80aedf"], ["orange", "#fbead2", "#dfa872"], ["violet", "#e6def9", "#a28fdc"]];
    $("themes").innerHTML = th.map((t) => `<span data-t="${t[0]}" style="background:radial-gradient(circle,${t[1]},${t[2]})"><i></i></span>`).join("");
  })();

  // ---------- busy light + sweep (the sweep is the "working" light; it finishes its turn and rests)
  function busy(on) {
    st.busy = Math.max(0, st.busy + (on ? 1 : -1));
    $("led3").className = st.busy ? "am" : "off";
    if (st.busy && st.s.anim) $("sweep").classList.add("go");
  }
  $("sweep").addEventListener("animationiteration", () => { if (!st.busy) $("sweep").classList.remove("go"); });

  // ---------- data
  function curDir() { return st.place === "home" ? st.db : st.place; }
  function baseItems() {
    if (st.q && st.res) return st.res.items || [];
    if (st.view === "radar" && st.place === "home") return st.scan ? st.scan.items : [];
    return st.list && st.list.dir === curDir() ? st.list.items : [];
  }
  function shown() { const k = st.kind; return baseItems().filter((it) => k === "all" || it.g === k); }

  async function refreshScan() {
    busy(true); const r = await ask("scan"); busy(false);
    st.scan = r; $("led1").className = r.err ? "am" : "";
    if (st.place === "home" && !st.q) render();
  }
  async function load() {
    if (st.view === "radar" && st.place === "home") { if (!st.scan) await refreshScan(); else render(); return; }
    const dir = curDir();
    busy(true); const r = await ask("list", { dir }); busy(false);
    if (dir !== curDir()) return;
    st.list = { dir, items: r.items || [] };
    if (r.err) note(r.err);
    render();
    ask("free").then((f) => { st.free = f.free; renderStatus(); });
  }
  let qT, qN = 0;
  function search(q) {
    st.q = q.trim(); $("search").value = q; $("fsearch").value = q;
    $("search").parentNode.classList.toggle("has", !!q);
    $("radarView").classList.toggle("searching", !!st.q);
    clearTimeout(qT);
    if (!st.q) { st.res = null; render(); return; }
    qT = setTimeout(async () => {
      const my = ++qN; busy(true);
      const r = await ask("search", { q: st.q, dir: st.place === "home" ? "" : st.place });
      busy(false); if (my !== qN) return;
      st.res = r; render();
    }, 320);
  }

  // ---------- thumbnails
  function wantThumbs(list) {
    const need = list.filter((it) => THUMBABLE[it.k] && !st.thumbs[it.p] && !st.want[it.p]).slice(0, 48).map((it) => it.p);
    if (!need.length) return;
    need.forEach((p) => (st.want[p] = 1)); $("led2").className = "am";
    tell("thumbs", { paths: need });
  }
  function gotThumb(v) {
    delete st.want[v.p]; if (!Object.keys(st.want).length) $("led2").className = "";
    st.thumbs[v.p] = v.none ? "none" : v.url;
    if (v.none) return;
    document.querySelectorAll(`[data-th="${CSS.escape(v.p)}"]`).forEach((el) => { el.style.backgroundImage = `url("${v.url}")`; el.classList.add("got"); });
    if (st.sel && st.sel.p === v.p) cardThumb(st.sel);
  }
  const thumbUrl = (p) => (st.thumbs[p] && st.thumbs[p] !== "none") ? st.thumbs[p] : "";

  // ---------- layout on the radar: angle by kind, distance by age (today near you, older further out)
  function placeAll(list) {
    const now = Date.now() / 1000, pts = [];
    list.forEach((it) => {
      const d = Math.max(0, (now - (it.m || now)) / 86400);
      let f = d < 1 ? .14 + .16 * d : d < 7 ? .3 + .3 * (d - 1) / 6 : d < 30 ? .6 + .22 * (d - 7) / 23 : .82 + .1 * Math.min(1, Math.log10(d / 30) / 1.5);
      const h = hash(it.p);
      f = Math.min(.92, f + (h - .5) * .05);
      const a = ((SECTOR[it.g] ?? 300) + 30 + (h - .5) * 50 - 90) * Math.PI / 180;
      pts.push({ it, x: Math.cos(a) * f * R, y: Math.sin(a) * f * R });
    });
    for (let k = 0; k < 24; k++) {           // nudge apart so no two signals sit on each other
      for (let i = 0; i < pts.length; i++) for (let j = i + 1; j < pts.length; j++) {
        const a = pts[i], b = pts[j]; let dx = b.x - a.x, dy = b.y - a.y; const dd = Math.hypot(dx, dy) || .01;
        if (dd < 34) { const p = (34 - dd) / 2 / dd; dx *= p; dy *= p; a.x -= dx; a.y -= dy; b.x += dx; b.y += dy; }
      }
      pts.forEach((p) => { const r = Math.hypot(p.x, p.y), m = R * .92; if (r > m) { p.x *= m / r; p.y *= m / r; } });
    }
    st.pos = new Map(pts.map((p) => [p.it.p, p]));
  }
  function drawRadar() {
    const list = shown().slice(0, st.q ? 64 : 120);
    placeAll(list);
    const z = st.zoom, zoomed = st.place !== "home", adv = st.s.style === "advanced";
    let h = "";
    list.forEach((it, i) => {
      const p = st.pos.get(it.p), x = R + p.x * z, y = R + p.y * z;
      if (Math.hypot(x - R, y - R) > R - 10) return;
      const th = zoomed && (it.k === "img" || it.k === "mov");
      const inner = th ? `<div class="th" data-th="${esc(it.p)}" style="${thumbUrl(it.p) ? `background-image:url('${thumbUrl(it.p)}')` : ""}"></div>` : icon(it);
      h += `<div class="sig${it.new ? " new" : ""}${st.q ? " hit" : ""}" data-i="${i}" style="left:${x.toFixed(1)}px;top:${y.toFixed(1)}px" draggable="false">${inner}</div>`;
      if (adv) h += `<div class="tag" style="left:${(x + 18).toFixed(0)}px;top:${(y - 10).toFixed(0)}px">${esc(it.n)}</div>`;
    });
    h += `<div class="target" id="target"></div><div class="tag" id="tag" style="display:none"></div>`;
    $("sigs").innerHTML = h;
    $("sigs")._list = list;
    if (zoomed) wantThumbs(list.filter((it) => it.k === "img" || it.k === "mov"));
    markSel();
    drawMini(list);
    drawStats(list);
  }
  function markSel() {
    const t = $("target"), tag = $("tag"); if (!t) return;
    const sel = st.sel && st.pos.get(st.sel.p);
    if (!sel || !$("sigs")._list.some((it) => it.p === st.sel.p)) { t.classList.remove("on"); tag.style.display = "none"; return; }
    const x = R + sel.x * st.zoom, y = R + sel.y * st.zoom;
    if (Math.hypot(x - R, y - R) > R - 12) { t.classList.remove("on"); tag.style.display = "none"; return; }
    const wide = st.place !== "home" && (st.sel.k === "img" || st.sel.k === "mov");
    t.className = "target on" + (wide ? " wide" : ""); t.style.left = x + "px"; t.style.top = y + "px";
    if (st.s.style !== "advanced") {
      tag.textContent = st.sel.n; tag.style.display = "block";
      const right = x < R + 40;
      tag.style.left = (right ? x + 28 : x - 28) + "px"; tag.style.top = (y - 36) + "px";
      tag.style.transform = right ? "" : "translateX(-100%)";
    }
  }
  function drawMini(list) {
    let h = ""; const s = 60 / R;
    list.forEach((it) => { const p = st.pos.get(it.p); if (p) h += `<i style="left:${(60 + p.x * s).toFixed(1)}px;top:${(60 + p.y * s).toFixed(1)}px"></i>`; });
    $("miniDots").innerHTML = h;
    const vb = $("vbox");
    if (st.zoom > 1) { const w = 120 / st.zoom * 1.0; vb.style.cssText = `display:block;left:${60 - w / 2}px;top:${60 - w / 2}px;width:${w}px;height:${w}px`; }
    else vb.style.display = "none";
    $("miniLbl").textContent = st.place === "home" ? "WHOLE MAC" : nameOf(st.place).toUpperCase();
  }
  function drawStats(list) {
    const range = st.place === "home" ? "~/Home" : where(st.place + "/x");
    if (st.q && st.res) {
      $("stats").textContent = `${list.length} SIGNALS  ·  ${(st.res.secs || 0).toFixed(2)} s  ·  ${st.place === "home" ? "WHOLE MAC" : nameOf(st.place).toUpperCase()}`;
    } else {
      const total = st.place === "home" ? (st.scan ? st.scan.total : 0) : baseItems().length;
      const nw = st.place === "home" ? (st.scan ? st.scan.new : 0) : baseItems().filter((i) => i.new).length;
      $("stats").textContent = `SIGNALS ${total}  ·  NEW ${nw}  ·  RANGE ${range}`;
    }
    const z = $("zoom"); z.value = st.zoom; z.style.setProperty("--p", ((st.zoom - 1) / 4 * 100) + "%");
    $("zoomLbl").textContent = `ZOOM ${st.zoom}×`;
  }
  function drawKinds() {
    $("kinds").innerHTML = KINDS.map((k) => `<div data-kind="${k[0]}" class="${st.kind === k[0] ? "on" : ""}">${k[2] ? `<svg style="${k[0] === "folder" ? "color:#6cc0ff" : ""}"><use href="#${k[2]}"/></svg>` : `<span class="dot"></span>`}${k[1]}</div>`).join("");
  }
  function drawResults() {
    if (!st.q) { $("results").innerHTML = ""; return; }
    const list = shown();
    $("results").innerHTML = list.slice(0, 120).map((it, i) => {
      const th = THUMBABLE[it.k] && it.k !== "pdf";
      const ic = th ? `<div class="th" data-th="${esc(it.p)}" style="${thumbUrl(it.p) ? `background-image:url('${thumbUrl(it.p)}')` : ""}"></div>` : icon(it);
      const bi = ballIndex(it.p);
      const loc = bi >= 0 ? "Favourite " + (bi + 1) : where(it.p);
      return `<div class="row${st.sel && st.sel.p === it.p ? " on" : ""}" data-i="${i}">${ic}<div class="t"><div class="nm">${esc(it.n)}</div><div class="ds">${esc(KIND_NAME[it.k])}${it.k === "folder" ? "" : " · " + size(it.sz)} · ${esc(loc)}</div></div></div>`;
    }).join("");
    $("results")._list = list;
    wantThumbs(list.slice(0, 24).filter((it) => it.k === "img" || it.k === "mov"));
  }

  // ---------- finder view
  function drawSide() {
    let h = "<h6>Favorites</h6>";
    st.balls.forEach((b, i) => { h += `<div data-go="${esc(b.p)}" data-ball="${i + 1}" class="${curDir() === b.p ? "on" : ""}"><img src="balls/ball-${i + 1}.png" alt="">${i + 1} ${esc(b.n)}</div>`; });
    h += "<h6>Locations</h6>";
    [[st.home, "Home", "l-home"], [st.home + "/Desktop", "Desktop", "l-desk"], [st.home + "/Documents", "Documents", "l-doc"], [st.home + "/Downloads", "Downloads", "l-down"], ["/", "Macintosh HD", "l-hd"]]
      .forEach((l) => { h += `<div data-go="${esc(l[0])}" class="${curDir() === l[0] ? "on" : ""}"><svg><use href="#${l[2]}"/></svg>${l[1]}</div>`; });
    $("side").innerHTML = h;
  }
  function sorted(list) { return list.slice().sort((a, b) => ((a.k === "folder") === (b.k === "folder") ? a.n.localeCompare(b.n, undefined, { numeric: true, sensitivity: "base" }) : a.k === "folder" ? -1 : 1)); }
  function drawFiles() {
    const list = st.q ? shown() : sorted(shown());
    const el = $("files"); el._list = list;
    if (st.view === "grid") {
      el.className = "files gridv";
      el.innerHTML = list.map((it, i) => {
        let ic;
        if (THUMBABLE[it.k] && it.k !== "pdf") ic = `<img class="th" data-thi="${esc(it.p)}" src="${thumbUrl(it.p) || "data:image/gif;base64,R0lGODlhAQABAAAAACH5BAEKAAEALAAAAAABAAEAAAICTAEAOw=="}" alt="" style="${thumbUrl(it.p) ? "" : "display:none"}">${thumbUrl(it.p) ? "" : icon(it, "fb")}`;
        else ic = icon(it);
        if (it.k === "mov") ic += `<svg class="play" viewBox="0 0 16 16"><circle cx="8" cy="8" r="7.5" fill="rgba(0,0,0,.55)"/><path d="M6.3 4.8v6.4L11.2 8z" fill="#fff"/></svg>`;
        return `<div class="item${st.sel && st.sel.p === it.p ? " sel" : ""}${it.new ? " new" : ""}" data-i="${i}" draggable="true"><div class="ic">${ic}</div><span>${esc(it.n)}</span></div>`;
      }).join("");
      wantThumbs(list.slice(0, 60).filter((it) => it.k === "img" || it.k === "mov"));
    } else {
      el.className = "files listv";
      el.innerHTML = `<div class="lhead"><span></span><span>Name</span><span class="d">Date Modified</span><span class="d">Size</span></div>` +
        list.map((it, i) => `<div class="lrow${st.sel && st.sel.p === it.p ? " sel" : ""}" data-i="${i}" draggable="true">${icon(it)}<span class="nm">${esc(it.n)}</span><span class="d">${date(it.m)}</span><span class="d">${it.k === "folder" ? "--" : size(it.sz)}</span></div>`).join("");
    }
    renderStatus();
  }
  function renderStatus() {
    const n = $("files")._list ? $("files")._list.length : 0;
    $("status").textContent = `${n} item${n === 1 ? "" : "s"}${st.free ? `, ${(st.free / 1e9).toFixed(1)} GB available` : ""}`;
  }
  // thumbnails for <img> in the grid arrive later: swap the kind icon for the picture
  const _got = gotThumb;
  function gotThumbGrid(v) {
    if (v.none) return;
    document.querySelectorAll(`img[data-thi="${CSS.escape(v.p)}"]`).forEach((im) => { im.src = v.url; im.style.display = ""; const fb = im.parentNode.querySelector(".fb"); if (fb) fb.remove(); });
  }
  window.Radar.push = (m) => { if (m && m.k === "thumb") { _got(m.v); gotThumbGrid(m.v); } };

  // ---------- title bar
  function drawBar() {
    const radar = st.view === "radar", zoomed = st.place !== "home";
    $("seg").querySelectorAll("span").forEach((s) => s.classList.toggle("on", s.dataset.view === st.view));
    $("brand").style.display = radar && !zoomed ? "" : "none";
    $("wtitle").style.display = radar && !zoomed ? "" : "none";
    $("crumbs").style.display = radar && !zoomed ? "none" : "flex";
    $("fsearchBox").style.display = radar ? "none" : "flex";
    $("leds").style.display = radar ? "" : "none";
    $("back").classList.toggle("off", !st.back.length); $("fwd").classList.toggle("off", !st.fwd.length);
    const d = curDir();
    if (radar && zoomed) {
      const up = dirOf(d);
      $("place").innerHTML = `<span class="up" data-act="up">${esc(nameOf(up) === "Dragon Balls" && st.db === up ? "Dragon Balls" : nameOf(up))}</span>&nbsp;&nbsp;›&nbsp;&nbsp;${esc(nameOf(d))}`;
    } else $("place").textContent = nameOf(d);
    let mark = $("crumbs").querySelector(".ccmark");
    if (!mark) { $("crumbs").insertAdjacentHTML("afterbegin", `<svg class="ccmark" style="width:24px;height:24px;cursor:pointer" data-act="settings"><use href="#cc"/></svg>`); }
  }

  // ---------- the preview card
  let infoN = 0;
  function cardItem() {
    if (st.sel) return { it: st.sel, range: false };
    const d = st.place === "home" ? st.db : st.place;
    return { it: { p: d, n: st.place === "home" ? "Dragon Balls" : nameOf(d), k: "folder", g: "folder" }, range: true };
  }
  function cardThumb(it) {
    const c = $("cimg"); const bi = ballIndex(it.p);
    c.className = "cimg"; c.style.backgroundImage = "";
    if (bi >= 0) c.innerHTML = `<img class="ball" src="balls/ball-${bi + 1}.png" alt="">`;
    else if (it.p === st.db) c.innerHTML = `<img class="ball" src="balls/ball-4.png" alt="">`;
    else if (thumbUrl(it.p)) { c.innerHTML = ""; c.className = "cimg cover"; c.style.backgroundImage = `url("${thumbUrl(it.p)}")`; }
    else { c.innerHTML = icon(it); if (THUMBABLE[it.k]) wantThumbs([it]); }
  }
  async function drawCard() {
    const { it, range } = cardItem();
    cardThumb(it);
    $("cname").textContent = it.n;
    $("ckind").textContent = KIND_NAME[it.k] + (it.k === "folder" ? "" : " · " + size(it.sz));
    $("cmod").textContent = "";
    $("cmeta").innerHTML = "";
    $("qlBtn").style.display = range ? "none" : "";
    $("keys").querySelectorAll(".key").forEach((k) => k.classList.toggle("off", range && k.dataset.act !== "open"));
    closePop();
    const my = ++infoN;
    const r = await ask("info", { p: it.p });
    if (my !== infoN || r.err) return;
    const kind = r.kind || KIND_NAME[it.k];
    $("ckind").textContent = kind + (it.k === "folder" ? (r.count != null ? ` · ${r.count} item${r.count === 1 ? "" : "s"}` : "") : " · " + size(r.sz));
    let extra = "";
    if (r.w && r.h) extra = `<span>Dimensions</span><b>${r.w} × ${r.h}</b>`;
    else if (r.dur) extra = `<span>Length</span><b>${Math.floor(r.dur / 60)}:${String(Math.round(r.dur % 60)).padStart(2, "0")}</b>`;
    $("cmeta").innerHTML = `<span>Created</span><b>${date(r.c)}</b><span>Modified</span><b>${date(r.m)}</b>${extra}<span>Where</span><b class="link" data-act="reveal" title="">${esc(where(it.p))}</b>`;
  }
  function select(it, quiet) {
    st.sel = it; if (!quiet && it) sfx.tick();
    if (st.view === "radar") { markSel(); $("results").querySelectorAll(".row").forEach((r) => r.classList.toggle("on", $("results")._list[+r.dataset.i] === it)); }
    else $("files").querySelectorAll("[data-i]").forEach((r) => r.classList.toggle("sel", $("files")._list[+r.dataset.i] === it));
    drawCard();
  }

  // ---------- render
  function render() {
    $("radarView").classList.toggle("on", st.view === "radar");
    $("finderView").classList.toggle("on", st.view !== "radar");
    drawBar(); drawKinds();
    if (st.sel && !baseItems().some((i) => i.p === st.sel.p)) st.sel = null;
    if (st.view === "radar") { drawRadar(); drawResults(); } else { drawSide(); drawFiles(); }
    drawCard();
  }
  function go(place, noHist) {
    if (place === st.place) return;
    if (!noHist) { st.back.push(st.place); st.fwd = []; }
    st.place = place; st.sel = null; st.zoom = 1;
    if (st.q) search("");
    load();
  }
  function setView(v) {
    if (v === st.view) return;
    st.view = v; st.sel = null; load();
  }
  function openItem(it) {
    if (it.k === "folder") { go(it.p); return; }
    tell("open", { p: it.p });
  }

  // ---------- notes (only for problems)
  let noteT;
  function note(msg) { const n = $("note"); n.textContent = msg; n.className = "note on"; clearTimeout(noteT); noteT = setTimeout(() => (n.className = "note"), 3200); }
  function closePop() { $("pop").className = "pop"; $("pop").innerHTML = ""; }

  // ---------- actions
  function dropItem(it) {
    const rm = (arr) => { const i = arr ? arr.indexOf(it) : -1; if (i >= 0) arr.splice(i, 1); };
    if (st.scan) rm(st.scan.items); if (st.list) rm(st.list.items); if (st.res) rm(st.res.items);
  }
  async function act(a, el) {
    const { it, range } = cardItem();
    if (range && a !== "open" && a !== "reveal") return;
    if (a === "open") { if (range) tell("reveal", { p: it.p }); else openItem(it); }
    else if (a === "ql") tell("ql", { p: it.p });
    else if (a === "reveal") tell("reveal", { p: it.p });
    else if (a === "trash") {
      const sig = [...$("sigs").querySelectorAll(".sig")].find((s) => $("sigs")._list[+s.dataset.i] === it);
      const r = await ask("trash", { p: it.p });
      if (r.err) return note(r.err);
      sfx.trash(); if (sig) sig.classList.add("gone");
      setTimeout(() => { dropItem(it); st.sel = null; render(); }, sig ? 300 : 0);
    } else if (a === "rename") startRename(it);
    else if (a === "move") {
      const here = inBall(dirOf(it.p));
      $("pop").innerHTML = st.balls.map((b, i) => `<div data-ball="${i + 1}" class="${dirOf(it.p) === b.p ? "here" : ""}"><img src="balls/ball-${i + 1}.png" alt="">${i + 1} ${esc(b.n)}</div>`).join("");
      $("pop").className = "pop on"; void here;
    } else if (a === "share") {
      const r = await ask("shareTypes", { p: it.p });
      if (!r.types || !r.types.length) return note("Nothing to share it with.");
      $("pop").innerHTML = r.types.map((t) => `<div data-share="${esc(t.id)}"><svg style="width:16px;height:16px;margin:0 4px"><use href="#l-share"/></svg>${esc(t.n)}</div>`).join("");
      $("pop").className = "pop on";
    }
  }
  async function moveTo(it, ball) {
    closePop();
    const r = await ask("move", { p: it.p, ball });
    if (r.err) return note(r.err);
    sfx.move();
    const stays = st.view !== "radar" ? false : st.place === "home";
    if (stays) { it.p = r.p; it.n = r.n; } else dropItem(it);
    if (!stays) st.sel = null;
    render();
  }
  function startRename(it) {
    const c = $("cname"); const n = it.n;
    c.innerHTML = `<input id="rn" spellcheck="false">`; const inp = $("rn"); inp.value = n; inp.focus();
    const dot = n.lastIndexOf("."); inp.setSelectionRange(0, dot > 0 && it.k !== "folder" ? dot : n.length);
    let done = false;
    const finish = async (ok) => {
      if (done) return; done = true;
      const v = inp.value.trim();
      if (!ok || !v || v === n) { c.textContent = it.n; return; }
      const r = await ask("rename", { p: it.p, name: v });
      if (r.err) { c.textContent = it.n; return note(r.err); }
      const old = it.p; it.p = r.p; it.n = r.n;
      if (st.thumbs[old]) st.thumbs[it.p] = st.thumbs[old];
      render(); select(it, true);
    };
    inp.addEventListener("keydown", (e) => { if (e.key === "Enter") { e.preventDefault(); finish(true); } else if (e.key === "Escape") { e.preventDefault(); e.stopPropagation(); finish(false); } });
    inp.addEventListener("blur", () => finish(true));
  }

  // ---------- events
  document.addEventListener("click", (e) => {
    const t = e.target.closest("[data-act],[data-view],[data-kind],[data-go],[data-ball],[data-share],[data-tab],[data-set],[data-t]");
    if (!t) { if (!e.target.closest(".pop,.key")) closePop(); return; }
    if (t.dataset.share) { const it = cardItem().it; closePop(); ask("share", { p: it.p, type: t.dataset.share }).then((r) => { if (r.err) note("That didn't share."); }); return; }
    if (t.dataset.ball && t.closest(".pop")) { moveTo(cardItem().it, +t.dataset.ball); return; }
    if (t.dataset.go) { go(t.dataset.go === st.db && st.view === "radar" ? "home" : t.dataset.go); return; }
    if (t.dataset.view) { setView(t.dataset.view); return; }
    if (t.dataset.kind) { st.kind = t.dataset.kind; st.sel = null; render(); return; }
    if (t.dataset.tab) { document.querySelectorAll("#tabs div").forEach((d) => d.classList.toggle("on", d === t)); document.querySelectorAll(".tabp").forEach((p) => p.classList.toggle("on", p.id === "tab-" + t.dataset.tab)); return; }
    if (t.dataset.t) { setSetting("theme", t.dataset.t); return; }
    if (t.dataset.set) {
      const k = t.dataset.set;
      if (t.classList.contains("tog")) setSetting(k, !st.s[k]);
      else { const v = e.target.closest("[data-v]"); if (v) setSetting(k, k === "count" ? +v.dataset.v : v.dataset.v); }
      return;
    }
    const a = t.dataset.act;
    if (a === "close") tell("close");
    else if (a === "hide") tell("hide");
    else if (a === "settings") { $("setwrap").classList.toggle("on"); }
    else if (a === "back") { if (st.back.length) { st.fwd.push(st.place); go(st.back.pop(), true); } }
    else if (a === "fwd") { if (st.fwd.length) { st.back.push(st.place); go(st.fwd.pop(), true); } }
    else if (a === "up") { const up = dirOf(curDir()); go(up === st.db || up === dirOf(st.db) ? "home" : up); }
    else if (a === "clear") search("");
    else if (a === "zoomIn") setZoom(st.zoom + .5);
    else if (a === "zoomOut") setZoom(st.zoom - .5);
    else if (a === "none") { }
    else act(a, t);
  });
  $("setwrap").addEventListener("click", (e) => { if (e.target === $("setwrap")) $("setwrap").classList.remove("on"); });
  function listClick(container) {
    container.addEventListener("click", (e) => { const el = e.target.closest("[data-i]"); if (el) select(container._list[+el.dataset.i]); });
    container.addEventListener("dblclick", (e) => { const el = e.target.closest("[data-i]"); if (el) openItem(container._list[+el.dataset.i]); });
  }
  listClick($("sigs")); listClick($("results")); listClick($("files"));
  $("sigs")._list = []; $("results")._list = []; $("files")._list = [];
  $("search").addEventListener("input", (e) => search(e.target.value));
  $("fsearch").addEventListener("input", (e) => search(e.target.value));
  function setZoom(z) { st.zoom = Math.max(1, Math.min(5, Math.round(z * 2) / 2)); drawRadar(); }
  $("zoom").addEventListener("input", (e) => setZoom(+e.target.value));
  let wheelT = 0;
  $("screen").addEventListener("wheel", (e) => { e.preventDefault(); const n = Date.now(); if (n - wheelT < 120) return; wheelT = n; setZoom(st.zoom + (e.deltaY < 0 ? .5 : -.5)); }, { passive: false });

  // drag a file onto a Dragon Ball in the sidebar to move it there
  let dragIt = null;
  $("files").addEventListener("dragstart", (e) => { const el = e.target.closest("[data-i]"); if (!el) return; dragIt = $("files")._list[+el.dataset.i]; e.dataTransfer.effectAllowed = "move"; e.dataTransfer.setData("text/plain", dragIt.n); });
  $("files").addEventListener("dragend", () => { dragIt = null; document.querySelectorAll(".side .drop").forEach((d) => d.classList.remove("drop")); });
  $("side").addEventListener("dragover", (e) => { const b = e.target.closest("[data-ball]"); document.querySelectorAll(".side .drop").forEach((d) => d !== b && d.classList.remove("drop")); if (b && dragIt) { e.preventDefault(); b.classList.add("drop"); } });
  $("side").addEventListener("drop", (e) => { const b = e.target.closest("[data-ball]"); if (b && dragIt) { e.preventDefault(); b.classList.remove("drop"); moveTo(dragIt, +b.dataset.ball); } });

  // drag the window by its title bar (the host moves it)
  $("tb").addEventListener("mousedown", (e) => { if (e.button === 0 && !e.target.closest("[data-act],[data-view],input,label,.seg,.crumbs .nav,.up")) tell("drag"); });

  document.addEventListener("keydown", (e) => {
    const typing = e.target.tagName === "INPUT";
    const it = st.sel;
    if (e.key === "Escape") {
      if ($("pop").classList.contains("on")) closePop();
      else if ($("setwrap").classList.contains("on")) $("setwrap").classList.remove("on");
      else if (st.q) search("");
      else tell("hide");
      e.preventDefault(); return;
    }
    if (e.metaKey) {
      const k = e.key.toLowerCase();
      if (k === "f") { (st.view === "radar" ? $("search") : $("fsearch")).focus(); e.preventDefault(); }
      else if (k === "o" && it) { openItem(it); e.preventDefault(); }
      else if (k === "r" && it) { tell("reveal", { p: it.p }); e.preventDefault(); }
      else if (k === "backspace" && it && !typing) { act("trash"); e.preventDefault(); }
      else if (k === "1") { setView("radar"); e.preventDefault(); }
      else if (k === "2") { setView("grid"); e.preventDefault(); }
      else if (k === "3") { setView("list"); e.preventDefault(); }
      else if (k === ",") { $("setwrap").classList.toggle("on"); e.preventDefault(); }
      else if (k === "w") { tell("close"); e.preventDefault(); }
      else if (k === "[") { $("back").click(); e.preventDefault(); }
      else if (k === "]") { $("fwd").click(); e.preventDefault(); }
      return;
    }
    if (typing) return;
    if (e.key === " " && it) { tell("ql", { p: it.p }); e.preventDefault(); }
    else if (e.key === "Enter" && it) { startRename(it); e.preventDefault(); }
    else if (e.key === "Backspace" && st.place !== "home") { $("back").click(); e.preventDefault(); }
    else if (/^Arrow/.test(e.key)) {
      const c = st.view === "radar" ? (st.q ? $("results") : $("sigs")) : $("files"); const l = c._list || []; if (!l.length) return;
      const i = Math.max(0, l.indexOf(it)); const step = st.view === "grid" && /Up|Down/.test(e.key) ? 6 : 1;
      const n = /Right|Down/.test(e.key) ? Math.min(l.length - 1, i + (it ? step : 0)) : Math.max(0, i - step);
      select(l[n]); e.preventDefault();
    }
  });

  // ---------- opening: the radar grows out of the icon in the ring, then the window lands
  function opening() {
    const from = (qs.get("from") || "").split(",").map(Number);
    sfx.open();
    if (!st.s.anim || st.view !== "radar" || from.length !== 2 || isNaN(from[0]) || matchMedia("(prefers-reduced-motion: reduce)").matches) return;
    const w = $("watch"), cx = 24 + 261, cy = 48 + 24 - 20 + 371;
    root.classList.add("opening");
    w.style.transform = `translate(${from[0] - cx}px,${from[1] - cy}px) scale(${150 / 520})`;
    void w.offsetWidth;
    w.style.transition = "transform .42s cubic-bezier(.2,.8,.3,1)";
    w.style.transform = "";
    setTimeout(() => { root.classList.remove("opening"); root.classList.add("landing"); w.style.transition = ""; setTimeout(() => root.classList.remove("landing"), 260); }, 420);
  }

  // ---------- start
  async function start() {
    const h = await ask("hello");
    Object.assign(st.s, h.settings || {});
    st.balls = h.balls || []; st.home = h.home || ""; st.db = h.db || "";
    st.view = st.s.view === "grid" ? "grid" : "radar";
    applySettings();
    opening();
    if (st.view === "radar") busy(true);
    load().then(() => { if (st.view === "radar") busy(false); });
  }

  // ---------- demo: a pretend host with pretend files, for checking the page in a browser
  var Demo = (function () {
    const HOME = "/Users/you", DB = HOME + "/Dragon Balls", now = Date.now() / 1000, D = 86400;
    const NAMES = ["Screenshots", "Projects", "Work", "Paperwork", "Notes", "Pictures", "Handoffs"];
    const ART = ["art/sansui-golden.jpg", "art/sansui-dusk.jpg", "art/acer-day.jpg", "art/sansui-night.jpg", "art/acer-golden.jpg", "art/sansui-dawn.jpg", "art/acer-evening.jpg"];
    const fs = {}; let settings = {};
    const kindOf = (n) => { const e = (n.split(".").pop() || "").toLowerCase(); return ({ png: "img", jpg: "img", jpeg: "img", mov: "mov", mp4: "mov", mp3: "mus", m4a: "mus", pdf: "pdf", md: "md", zip: "zip", txt: "doc", docx: "doc", pages: "doc", csv: "doc", dmg: "zip" })[e] || "other"; };
    const G = { folder: "folder", doc: "doc", pdf: "doc", md: "doc", img: "img", mov: "mov", mus: "mus", zip: "other", app: "other", other: "other" };
    function add(dir, n, age, sz) {
      const p = dir + "/" + n, folder = !/\.[a-z0-9]+$/i.test(n), k = folder ? "folder" : kindOf(n);
      (fs[dir] = fs[dir] || []).push({ p, n, k, g: G[k], sz: folder ? 0 : sz || Math.round(2e4 + hash(n) * 4e6), m: Math.round(now - age * D), c: Math.round(now - age * D - D), new: age < .5 });
      if (folder) fs[p] = fs[p] || [];
      return p;
    }
    NAMES.forEach((n, i) => add(DB, (i + 1) + " " + n, 1 + i * 3));
    const b = (i) => DB + "/" + i + " " + NAMES[i - 1];
    const day = add(b(1), "2026-11-30", .1); add(day, "Screenshot 2026-11-30 at 12.25.57 PM.png", .2); add(day, "Screenshot 2026-11-30 at 5.56.42 PM.png", .05);
    add(add(b(1), "2026-11-28", 2), "Screenshot 2026-11-28 at 9.02.11 AM.png", 2);
    ["Shrine", "AiVatar", "Waymark"].forEach((n, i) => add(b(2), n, 2 + i * 5));
    add(b(2), "Project brief.pdf", 6, 2.4e6); add(b(2), "Project demo.mov", 9, 24.1e6); add(b(2), "Roadmap.md", 3);
    add(b(3), "Report.pdf", 4); add(b(3), "Letter.docx", 12); add(b(3), "Budget.csv", .3);
    const sh = add(b(4), "Shadow", 1); add(sh, "Shadow terms of service.pdf", .2); add(sh, "shadow-refund-request.md", .1); add(b(4), "Taxes 2025.pdf", 40); add(b(4), "Lease.pdf", 120);
    add(b(5), "Project notes.md", 1, 8000); add(b(5), "Ideas.md", 15); add(b(5), "Recipes.txt", 60);
    const wp = add(b(6), "Wallpapers", 2); ["Nimbus sky.jpg", "Golden hour.jpg", "Night sky.jpg", "Dawn.jpg", "Evening.jpg"].forEach((n, i) => add(wp, n, 2 + i * 4));
    add(b(6), "Art", 20); add(b(6), "Phone", 50); add(b(6), "Nimbus sky.jpg", 8, 2.4e6); add(b(6), "Golden hour.jpg", 11); add(b(6), "Training clip.mov", 14); add(b(6), "Ball study.png", 25); add(b(6), "Cloud sketch.png", 31);
    add(b(7), "handoff-2026-11-29.md", 1.2); add(b(7), "Shadow setup.pages", 22); add(b(7), "drivers.zip", 70);
    add(HOME + "/Downloads", "Hammerspoon-1.0.zip", 3); add(HOME + "/Downloads", "Mousecape.dmg", 5); add(HOME + "/Downloads", "song.mp3", 18);
    add(HOME + "/Desktop", "Todo.txt", .4); add(HOME + "/Documents", "Mac care", 6);
    const all = () => Object.values(fs).flat();
    const find = (p) => { for (const d in fs) { const i = fs[d].findIndex((x) => x.p === p); if (i >= 0) return [d, i]; } return null; };
    const later = (id, v, ms) => setTimeout(() => window.Radar.reply(id, v), ms == null ? 220 : ms);
    function handle(m) {
      const C = {
        hello: () => later(m.id, { settings, balls: NAMES.map((n, i) => ({ n, p: b(i + 1) })), home: HOME, db: DB }, 30),
        scan: () => { const l = all().filter((x) => now - x.m < 30 * D && !NAMES.some((n, i) => x.p === b(i + 1))).sort((a, c) => c.m - a.m); later(m.id, { items: l.slice(0, settings.count || 64), total: l.length, new: l.filter((x) => x.new).length, secs: 2.8 }, 900); },
        list: () => later(m.id, { dir: m.dir, items: (fs[m.dir] || []).slice() }, 120),
        search: () => { const q = m.q.toLowerCase(); const l = all().filter((x) => x.n.toLowerCase().includes(q) && (!m.dir || x.p.startsWith(m.dir + "/"))); later(m.id, { items: l, total: l.length, secs: .08 }, 400); },
        info: () => { const f = find(m.p); const it = f ? fs[f[0]][f[1]] : { c: now - 9 * D, m: now - 2 * D }; const img = it.k === "img"; later(m.id, { p: m.p, kind: img ? (/\.png$/.test(m.p) ? "PNG image" : "JPEG image") : null, w: img ? 1920 : null, h: img ? 1080 : null, dur: it.k === "mov" ? 94 : null, count: fs[m.p] ? fs[m.p].length : null, c: it.c, m: it.m, sz: it.sz }, 60); },
        thumbs: () => m.paths.forEach((p, i) => setTimeout(() => window.Radar.push({ k: "thumb", v: /\.pdf$/.test(p) ? { p, none: true } : { p, url: ART[Math.floor(hash(p) * ART.length)] } }), 150 + i * 40)),
        free: () => later(m.id, { free: 182.4e9 }, 50),
        rename: () => { const f = find(m.p); if (!f) return later(m.id, { err: "It isn't there any more." }); const it = fs[f[0]][f[1]]; it.p = f[0] + "/" + m.name; it.n = m.name; later(m.id, { ok: true, p: it.p, n: it.n }); },
        move: () => { const f = find(m.p); const to = b(m.ball); if (!f) return later(m.id, { err: "It isn't there any more." }); if (f[0] === to) return later(m.id, { err: "It's already there." }); const it = fs[f[0]].splice(f[1], 1)[0]; it.p = to + "/" + it.n; (fs[to] = fs[to] || []).push(it); later(m.id, { ok: true, p: it.p, n: it.n }); },
        trash: () => { const f = find(m.p); if (f) fs[f[0]].splice(f[1], 1); later(m.id, { ok: true }); },
        shareTypes: () => later(m.id, { types: [{ id: "a", n: "AirDrop" }, { id: "m", n: "Mail" }, { id: "s", n: "Messages" }, { id: "n", n: "Notes" }] }),
        share: () => later(m.id, { ok: true }),
        settings: () => { settings = Object.assign({}, m.settings); },
      };
      (C[m.cmd] || (() => { if (m.id) later(m.id, {}); console.log("[demo]", m.cmd, m.p || "")}))();
    }
    return { handle };
  })();
  start();
})();
