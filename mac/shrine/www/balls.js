// The seven Dragon Ball folders on the sky. Positions come from the host (Shrine.balls), which also does the hit
// testing (the desktop's clicks never reach this page). No names on the sky: a name shows only on hover.
(function () {
  const css = document.createElement("style");
  css.textContent = `
  @font-face{font-family:"Exo 2";src:url(fonts/exo2-italic.ttf) format("truetype");font-style:italic;font-weight:100 900}
  #balls{position:fixed;left:0;top:0;width:1920px;height:1080px;transform-origin:0 0;pointer-events:none}
  .db{pointer-events:auto;cursor:pointer}
  .db{position:absolute;transition:transform .32s cubic-bezier(.2,.8,.3,1),filter .32s ease-out;filter:drop-shadow(0 6px 8px rgba(26,21,50,.35))}
  .db.radar{border-radius:0}
  .db.radar::before{inset:-26%;background:radial-gradient(closest-side,rgba(150,255,150,.55),rgba(120,240,130,.22) 45%,rgba(120,240,130,.06) 72%,rgba(120,240,130,0));opacity:0}
  .db.radar.waiting::before{animation:radarwait 1.6s steps(1) infinite}
  @keyframes radarwait{0%{opacity:1}32%{opacity:.35}100%{opacity:.35}}
  @media (prefers-reduced-motion:reduce){.db.radar.waiting::before{animation:none;opacity:.7}}
  .db img{width:100%;height:100%;display:block;object-fit:contain;filter:brightness(var(--bb,1)) saturate(var(--bs,1));transition:filter 1.8s linear}
  .db::after{content:"";position:absolute;inset:0;background:rgb(var(--tint,255,255,255));opacity:var(--ta,0);mix-blend-mode:soft-light;pointer-events:none;transition:opacity 1.8s linear;-webkit-mask:var(--m) center/100% 100% no-repeat;mask:var(--m) center/100% 100% no-repeat} /* the tint takes the ball's exact shape: no edge, no ring */
  .db.glide{transition:left .45s cubic-bezier(.2,.8,.3,1),top .45s cubic-bezier(.2,.8,.3,1),transform .32s cubic-bezier(.2,.8,.3,1)}
  .db.dragging{transform:scale(1.06) translateY(-6px);filter:drop-shadow(0 16px 18px rgba(26,21,50,.38));transition:transform .18s ease-out,filter .18s ease-out;cursor:default}
  .db.settle{animation:dbs .36s cubic-bezier(.3,.7,.3,1) 1}
  @keyframes dbs{0%{transform:scale(1.06) translateY(-6px)}60%{transform:scale(.97)}100%{transform:none}}
  #dbmenu{position:absolute;padding:8px;border-radius:12px;background:#1a1532;box-shadow:inset 0 0 0 1.5px #e9c9a2,inset 0 0 0 3px #361041,0 8px 18px rgba(26,21,50,.6);font:italic 600 15px "Exo 2",sans-serif;color:#fcf9f1;opacity:0;transform:translateY(4px);transition:opacity .16s ease-out,transform .16s ease-out;pointer-events:none}
  #dbmenu.on{opacity:1;transform:none;pointer-events:auto}
  #dbmenu div{padding:7px 14px;border-radius:8px;white-space:nowrap;cursor:default}
  #dbmenu div:hover{background:rgba(251,205,94,.14)}
  .db::before{content:"";position:absolute;inset:-34%;border-radius:50%;background:radial-gradient(closest-side,rgba(255,200,120,.42) 0%,rgba(255,180,100,.26) 28%,rgba(252,150,80,.12) 50%,rgba(252,144,79,.05) 68%,rgba(252,144,79,.015) 84%,rgba(252,144,79,0) 100%);opacity:0;transition:opacity .32s ease-out}
  .db.hot{transform:translateY(-5px)}
  .db.hot::before{opacity:1}
  body.night .db::before{opacity:.38}
  body.night .db.hot::before{opacity:1}
  .db.hot img{filter:brightness(1.08) saturate(1.05)!important;transition:filter .25s ease-out}
  .db.hot::after{opacity:0!important}
  body.night .db.hot::before{opacity:1;background:radial-gradient(closest-side,rgba(255,206,130,.62) 0%,rgba(255,180,100,.36) 30%,rgba(252,150,80,.16) 55%,rgba(252,144,79,.05) 75%,rgba(252,144,79,0) 100%)}
  .db.pulse{animation:dbp 1.4s cubic-bezier(.3,.7,.3,1) 1}
  @keyframes dbp{0%{transform:scale(1)}18%{transform:scale(1.14)}40%{transform:scale(.97)}60%,100%{transform:scale(1)}}
  /* the name plate (sheet 23, way B, his pick 30 Nov): parchment in the gold rail, hand-made pixel letters at 2x */
  #dbtip{position:absolute;pointer-events:none;opacity:0;transform:translate(-50%,4px);transition:opacity .15s cubic-bezier(.5,0,.75,0),transform .15s cubic-bezier(.5,0,.75,0)}
  #dbtip.on{opacity:1;transform:translate(-50%,0);transition:opacity .24s cubic-bezier(.32,.72,0,1),transform .24s cubic-bezier(.32,.72,0,1)}
  #dbtip canvas{display:block;image-rendering:pixelated}
  @media (prefers-reduced-motion:reduce){#dbtip,#dbtip.on{transition:none;transform:translate(-50%,0)}}
  @media (prefers-reduced-motion:reduce){.db,.db.pulse{transition:none;animation:none}}`;
  document.head.appendChild(css);
  const layer = document.createElement("div"); layer.id = "balls"; document.body.appendChild(layer);
  const tip = document.createElement("div"); tip.id = "dbtip"; layer.appendChild(tip);
  // ---- the plate, drawn in pixels (lifted from sheet 23): letters 5 wide, 7 tall (+2 below for g j p)
  const G = {
    S:[".####","#....","#....",".###.","....#","....#","####."], P:["####.","#...#","#...#","####.","#....","#....","#...."],
    J:["..###","...#.","...#.","...#.","...#.","#..#.",".##.."], N:["#...#","##..#","#.#.#","#..##","#...#","#...#","#...#"],
    D:["###..","#..#.","#...#","#...#","#...#","#..#.","###.."], R:["####.","#...#","#...#","####.","#.#..","#..#.","#...#"],
    a:[".....",".....",".###.","....#",".####","#...#",".####"], b:["#....","#....","####.","#...#","#...#","#...#","####."],
    c:[".....",".....",".###.","#....","#....","#....",".###."], d:["....#","....#",".####","#...#","#...#","#...#",".####"],
    e:[".....",".....",".###.","#...#","#####","#....",".###."], f:["..##.",".#...","####.",".#...",".#...",".#...",".#..."],
    g:[".....",".....",".####","#...#","#...#","#...#",".####","....#",".###."], h:["#....","#....","####.","#...#","#...#","#...#","#...#"],
    i:["#",".","#","#","#","#","#"], j:["..#","...",".##","..#","..#","..#","..#","#.#",".#."],
    k:["#...","#...","#..#","#.#.","##..","#.#.","#..#"], n:[".....",".....","####.","#...#","#...#","#...#","#...#"],
    o:[".....",".....",".###.","#...#","#...#","#...#",".###."], p:[".....",".....","####.","#...#","#...#","#...#","####.","#....","#...."],
    r:["....","....","#.##","##..","#...","#...","#..."], s:["....","....",".###","#...",".##.","...#","###."],
    t:["#...","#...","###.","#...","#...","#..#",".##."], u:[".....",".....","#...#","#...#","#...#","#..##",".##.#"],
    w:[".....",".....","#...#","#...#","#.#.#","#.#.#",".#.#."],
    "A":[".###.", "#...#", "#...#", "#####", "#...#", "#...#", "#...#"], "B":["####.", "#...#", "#...#", "####.", "#...#", "#...#", "####."], "C":[".###.", "#...#", "#....", "#....", "#....", "#...#", ".###."], "E":["#####", "#....", "#....", "####.", "#....", "#....", "#####"], "F":["#####", "#....", "#....", "####.", "#....", "#....", "#...."], "G":[".###.", "#...#", "#....", "#.###", "#...#", "#...#", ".###."], "H":["#...#", "#...#", "#...#", "#####", "#...#", "#...#", "#...#"], "I":["###", ".#.", ".#.", ".#.", ".#.", ".#.", "###"], "K":["#...#", "#..#.", "#.#..", "##...", "#.#..", "#..#.", "#...#"], "L":["#....", "#....", "#....", "#....", "#....", "#....", "#####"], "M":["#...#", "##.##", "#.#.#", "#.#.#", "#...#", "#...#", "#...#"], "O":[".###.", "#...#", "#...#", "#...#", "#...#", "#...#", ".###."], "Q":[".###.", "#...#", "#...#", "#...#", "#.#.#", "#..#.", ".##.#"], "T":["#####", "..#..", "..#..", "..#..", "..#..", "..#..", "..#.."], "U":["#...#", "#...#", "#...#", "#...#", "#...#", "#...#", ".###."], "V":["#...#", "#...#", "#...#", "#...#", "#...#", ".#.#.", "..#.."], "W":["#...#", "#...#", "#...#", "#.#.#", "#.#.#", "##.##", "#...#"], "X":["#...#", "#...#", ".#.#.", "..#..", ".#.#.", "#...#", "#...#"], "Y":["#...#", "#...#", ".#.#.", "..#..", "..#..", "..#..", "..#.."], "Z":["#####", "....#", "...#.", "..#..", ".#...", "#....", "#####"], "l":["##", ".#", ".#", ".#", ".#", ".#", "###"], "m":[".....", ".....", "##.#.", "#.#.#", "#.#.#", "#.#.#", "#...#"], "q":[".....", ".....", ".####", "#...#", "#...#", "#...#", ".####", "....#", "....#"], "v":[".....", ".....", "#...#", "#...#", "#...#", ".#.#.", "..#.."], "x":[".....", ".....", "#...#", ".#.#.", "..#..", ".#.#.", "#...#"], "y":[".....", ".....", "#...#", "#...#", "#...#", "#...#", ".####", "....#", ".###."], "z":[".....", ".....", "#####", "...#.", "..#..", ".#...", "#####"], ".":[".", ".", ".", ".", ".", ".", "#"], "-":["...", "...", "...", "###", "...", "...", "..."], "_":[".....", ".....", ".....", ".....", ".....", ".....", "#####"], 
    0:[".###.","#...#","#..##","#.#.#","##..#","#...#",".###."], 1:["..#..",".##..","..#..","..#..","..#..","..#..",".###."],
    2:[".###.","#...#","....#","...#.","..#..",".#...","#####"], 3:["####.","....#","....#",".###.","....#","....#","####."],
    4:["...#.","..##.",".#.#.","#..#.","#####","...#.","...#."], 5:["#####","#....","####.","....#","....#","#...#",".###."],
    6:[".###.","#....","#....","####.","#...#","#...#",".###."], 7:["#####","....#","...#.","..#..",".#...",".#...",".#..."],
    8:[".###.","#...#","#...#",".###.","#...#","#...#",".###."], 9:[".###.","#...#","#...#",".####","....#","....#",".###."] };
  const textW = t => [...t].reduce((w, ch) => w + (G[ch] ? G[ch][0].length : 3) + 1, -1);
  const K = { ink: "#150F2B", g0: "#5a3a10", g1: "#b0801f", g2: "#fbcd5e", g3: "#ffe6a3", p0: "#e9d6ae", p1: "#f3e5c3", p2: "#fbf1da", brown: "#4a2a14" };
  function plate(name) {
    const W = textW(name) + 18, H = 19, c = document.createElement("canvas"); c.width = W; c.height = H; c.style.width = W * 2 + "px"; c.style.height = H * 2 + "px";
    const x = c.getContext("2d"), R = (col, X, Y, w, h) => { x.fillStyle = col; x.fillRect(X, Y, w, h); };
    // the gold rail: outline, a 3-px tube (dark, light, dark), a dark groove; joints every 18 px; stepped corners
    R(K.ink, 2, 0, W - 4, H); R(K.ink, 0, 2, W, H - 4); R(K.ink, 1, 1, W - 2, H - 2);
    [[K.g1, 1], [K.g2, 2], [K.g0, 3]].forEach(([col, i]) => { R(col, i + 1, i, W - 2 * i - 2, H - 2 * i); R(col, i, i + 1, W - 2 * i, H - 2 * i - 2); });
    R(K.g3, 3, 1, W - 6, 1);
    for (let jx = 14; jx < W - 8; jx += 18) { R(K.g0, jx, 1, 1, 3); R(K.g0, jx, H - 4, 1, 3); }
    R(K.ink, 4, 4, W - 8, H - 8);
    const bands = [K.p2, K.p1, K.p1, K.p0];   // parchment, lit from above in a few flat bands
    for (let i = 0; i < H - 8; i++) R(bands[Math.min(3, Math.floor(i / (H - 8) * 4))], 4, 4 + i, W - 8, 1);
    R("rgba(255,255,255,.55)", 5, 4, W - 10, 1);
    let cx = 9; x.fillStyle = K.brown;
    for (const ch of name) { const g = G[ch]; if (!g) { cx += 4; continue; }
      g.forEach((row, ry) => [...row].forEach((v, rx) => { if (v === "#") x.fillRect(cx + rx, 5 + ry, 1, 1); })); cx += g[0].length + 1; }
    return c;
  }
  let tipName = "";
  // the name sits 4 px under what it names, centred on it; the words never move once it's there
  function tipAt(name, cx, top) { if (window.__noNames) return; if (name !== tipName) { tip.innerHTML = ""; tip.appendChild(plate(name)); tipName = name; }
    tip.style.left = Math.round(cx) + "px"; tip.style.top = Math.round(top) + "px"; tip.classList.add("on"); }
  let list = [], hot = -1;
  const fit = () => { layer.style.transform = `scale(${innerWidth / 1920})`; };
  addEventListener("resize", fit); fit();
  const S = window.Shrine || (window.Shrine = {});
  let drag = null;
  const post = m => { const w = window.webkit && window.webkit.messageHandlers && window.webkit.messageHandlers.shrine; if (w) w.postMessage(m); };
  const menu = document.createElement("div"); menu.id = "dbmenu"; layer.appendChild(menu);
  function menuOff() { menu.classList.remove("on"); }
  function menuAt(i) { const b = list[i]; S.hover(-1);
    menu.innerHTML = `<div data-a="open">Open</div><div data-a="reset">Reset this ball</div><div data-a="all">Reset all</div>`;
    menu.style.left = b.x + b.s + 6 + "px"; menu.style.top = b.y + 10 + "px"; menu.classList.add("on");
    menu.onclick = e => { const a = e.target.dataset.a; menuOff(); if (a === "open") post({ cmd: "openBall", i }); else if (a === "reset") post({ cmd: "resetBall", i }); else if (a === "all") post({ cmd: "resetBalls" }); }; }
  addEventListener("pointerdown", e => { if (!e.target.closest || !e.target.closest("#dbmenu")) menuOff(); }, true);
  addEventListener("keydown", e => { if (e.key === "Escape") menuOff(); });
  S.balls = (l) => {
    const els = [...layer.querySelectorAll(".db:not(.radar)")];
    if (l && els.length === l.length && list.length === l.length) { // same balls: glide to the new spots (a reset)
      list = l; els.forEach((d, i) => { d.classList.add("glide"); d.style.left = l[i].x + "px"; d.style.top = l[i].y + "px"; d.style.width = d.style.height = l[i].s + "px"; });
      return;
    }
    list = l || []; els.forEach(e => e.remove());
    list.forEach((b, i) => { const d = document.createElement("div"); d.className = "db"; d.style.cssText = `left:${b.x}px;top:${b.y}px;width:${b.s}px;height:${b.s}px`;
      d.style.setProperty("--m", `url(balls/ball-${i + 1}.png)`); d.innerHTML = `<img src="balls/ball-${i + 1}.png" alt="" draggable="false">`; layer.insertBefore(d, tip);
      // the page gets the clicks itself: hover shows the name; a click opens the folder; a drag moves the ball
      d.addEventListener("pointerenter", () => { if (!drag) S.hover(i); }); d.addEventListener("pointerleave", () => { if (!drag) S.hover(-1); });
      d.addEventListener("pointerdown", e => { if (e.button !== 0) return; e.stopPropagation(); e.preventDefault(); menuOff();
        drag = { i, d, sx: e.clientX, sy: e.clientY, x0: list[i].x, y0: list[i].y, moved: false }; d.setPointerCapture(e.pointerId); }, true);
      d.addEventListener("pointermove", e => { if (!drag || drag.i !== i) return; const k = innerWidth / 1920, dx = (e.clientX - drag.sx) / k, dy = (e.clientY - drag.sy) / k;
        if (!drag.moved && Math.hypot(dx, dy) < 5) return;
        if (!drag.moved) { drag.moved = true; d.classList.remove("glide"); d.classList.add("dragging"); S.hover(-1); }
        list[i].x = Math.max(-20, Math.min(1920 - list[i].s + 20, drag.x0 + dx)); list[i].y = Math.max(40, Math.min(1080 - list[i].s, drag.y0 + dy));
        d.style.left = list[i].x + "px"; d.style.top = list[i].y + "px"; });
      d.addEventListener("pointerup", e => { if (!drag || drag.i !== i) return; const was = drag; drag = null;
        if (was.moved) { d.classList.remove("dragging"); d.classList.add("settle"); setTimeout(() => d.classList.remove("settle"), 400);
          post({ cmd: "ballMoved", i, x: Math.round(list[i].x), y: Math.round(list[i].y) }); }
        else post({ cmd: "openBall", i }); });
      d.addEventListener("contextmenu", e => { e.preventDefault(); e.stopPropagation(); menuAt(i); });
    });
  };
  S.hover = (i) => {
    if (i === hot) return; hot = i; const els = layer.querySelectorAll(".db:not(.radar)");
    els.forEach((e, k) => e.classList.toggle("hot", k === i));
    if (i >= 0 && list[i]) { const b = list[i]; tipAt(b.name, b.x + b.s / 2, b.y + b.s + 4); }
    else tip.classList.remove("on");
  };
  S.pulse = (i) => { const e = layer.querySelectorAll(".db:not(.radar)")[i]; if (!e) return; e.classList.remove("pulse"); void e.offsetWidth; e.classList.add("pulse"); };
  S.night = (on) => document.body.classList.toggle("night", !!on);
  // the Dragon Radar (painted in Gemini) in the middle of the ring; it takes the sky's light like the balls
  const radarEl = document.createElement("div"); radarEl.className = "db radar"; radarEl.style.setProperty("--m", "url(radar-art/radar-gemini-1.png)");
  radarEl.innerHTML = `<img src="radar-art/radar-gemini-1.png" alt="" draggable="false">`; radarEl.style.display = "none";
  layer.insertBefore(radarEl, tip);
  radarEl.addEventListener("pointerenter", () => { const r = radarEl.getBoundingClientRect(), k = innerWidth / 1920;
    tipAt(waiting ? (waiting === 1 ? "1 thing to sort" : waiting + " things to sort") : "Dragon Radar", (r.left + r.width / 2) / k, r.bottom / k + 4); });
  radarEl.addEventListener("pointerleave", () => tip.classList.remove("on"));
  radarEl.addEventListener("click", e => { e.stopPropagation(); post({ cmd: "radar" }); });
  radarEl.addEventListener("pointerdown", e => e.stopPropagation(), true);
  // something waiting on the desktop: the radar glows green and its light blinks together, like the show (1.6 s)
  let waiting = 0;
  S.radarWaiting = (n) => { waiting = n || 0; radarEl.classList.toggle("waiting", waiting > 0); };
  S.radar = (r) => { if (!r) { radarEl.style.display = "none"; return; } radarEl.style.cssText += `;display:block;left:${r.x - r.w / 2}px;top:${r.y - r.h / 2}px;width:${r.w}px;height:${r.h}px`; };
})();
// glow a little at night: follow the sky's own night amount (checked once a minute)
(function () { const st = document.getElementById("stage"); const chk = () => { const n = parseFloat(getComputedStyle(st).getPropertyValue("--n")) || 0; Shrine.night(n > .5); }; chk(); setInterval(chk, 60000); })();

// ask the host for the balls once this page is ready (the host may have sent them before it loaded)
(function () { const w = window.webkit && window.webkit.messageHandlers && window.webkit.messageHandlers.shrine; if (w && /screen=sansui/.test(location.search)) w.postMessage({ cmd: "balls" }); })();

// the balls take the sky's light: measured from each of the 8 baked Sansui skies around the ring
(function () {
  const L = [ // brightness, saturation, tint rgb, tint strength (soft-light)
    [1.0, .95, "155,155,175", .16],  // dawn: lilac
    [1.0, 1.0, "200,225,240", .06],  // morning
    [1.0, 1.0, "210,232,245", .04],  // noon
    [1.0, 1.0, "220,225,235", .05],  // afternoon
    [1.0, 1.0, "255,220,170", .08],  // golden (the light the balls were painted in)
    [.93, .95, "190,120,160", .22],  // dusk: magenta
    [.85, .88, "94,123,191", .30],   // evening: blue hour
    [.68, .82, "59,78,149", .42],    // night: deep blue (the night glow comes on as well)
  ];
  const layer = document.getElementById("balls");
  const mix = (A, B, e) => A + (B - A) * e;
  function apply() { const s = window.__sky; if (!s) return; const A = L[s.a], B = L[s.b], e = s.e;
    const ca = A[2].split(",").map(Number), cb = B[2].split(",").map(Number);
    layer.style.setProperty("--bb", mix(A[0], B[0], e).toFixed(3)); layer.style.setProperty("--bs", mix(A[1], B[1], e).toFixed(3));
    layer.style.setProperty("--tint", ca.map((v, i) => Math.round(mix(v, cb[i], e))).join(",")); layer.style.setProperty("--ta", mix(A[3], B[3], e).toFixed(3)); }
  addEventListener("skytime", apply); apply();
})();
