-- Shrine on the Mac: the live sky, the dock, the strip, Start and the window edge.
-- Pages live in ~/.hammerspoon/shrine/www and are served on 127.0.0.1:8771 only.
-- Back to normal: quit Hammerspoon (see "Back to normal.md" in Documents/Mac care).

local S = {}
local ROOT = os.getenv("HOME") .. "/.hammerspoon/shrine/www"
local PORT = 8771
local BASE = "http://127.0.0.1:" .. PORT .. "/"
local json = hs.json

-- ---------- tiny file server (localhost only)
local TYPES = { html = "text/html; charset=utf-8", js = "text/javascript", css = "text/css", png = "image/png",
  jpg = "image/jpeg", jpeg = "image/jpeg", svg = "image/svg+xml", woff2 = "font/woff2", json = "application/json", webp = "image/webp" }
S.server = hs.httpserver.new(false, false)
S.server:setInterface("localhost"):setPort(PORT)
S.server:setCallback(function(method, path)
  path = path:gsub("%?.*$", ""):gsub("%%20", " ")
  if path == "/" then path = "/sky.html" end
  if path:find("%.%.") then return "no", 403, {} end
  local f = io.open(ROOT .. path, "rb")
  if not f then return "not found", 404, { ["Content-Type"] = "text/plain" } end
  local body = f:read("a"); f:close()
  local ext = path:match("%.([%w]+)$") or ""
  return body, 200, { ["Content-Type"] = TYPES[ext:lower()] or "application/octet-stream", ["Cache-Control"] = "no-cache" }
end)
S.server:start()

-- ---------- screens: Acer on the left, Sansui (main) on the right
local screenCache
local function screens()
  if screenCache then return screenCache end
  local out = {}
  for _, s in ipairs(hs.screen.allScreens()) do
    local n = (s:name() or ""):upper()
    if n:find("SB220") then out.acer = s elseif n:find("G24") or n:find("SANSUI") then out.sansui = s end
  end
  out.sansui = out.sansui or hs.screen.primaryScreen()
  if out.acer and out.sansui and out.acer:id() == out.sansui:id() then out.acer = nil end
  screenCache = out
  return out
end
local function whichScreen(s) local sc = screens(); if sc.acer and s and s:id() == sc.acer:id() then return "acer" end return "sansui" end

local B = hs.window.filter -- quiet logs
hs.window.filter.setLogLevel("nothing")

-- ---------- the bridge
local uc = hs.webview.usercontent.new("shrine")
local views = { sky = {}, strip = {}, dock = {}, band = {} }
local start, startScreen, startReset
local push -- forward
local dockState = {}

local function js(v, code) if v then pcall(function() v:evaluateJavaScript(code) end) end end

local function newView(frame, url, level, transparent, activating)
  local v = hs.webview.new(frame, { developerExtrasEnabled = false, suppressesIncrementalRendering = true }, uc)
  v:windowStyle(activating and { "borderless" } or { "borderless", "nonactivating" })
  v:level(level)
  local bh = hs.drawing.windowBehaviors.canJoinAllSpaces + hs.drawing.windowBehaviors.stationary + hs.drawing.windowBehaviors.ignoresCycle
  if level ~= hs.drawing.windowLevels.desktop + 1 then bh = bh + hs.drawing.windowBehaviors.fullScreenAuxiliary end -- strip, dock, Start also over full-screen apps
  v:behavior(bh)
  v:transparent(transparent and true or false)
  v:allowTextEntry(true)
  v:shadow(false)
  v:url(url)
  v:show()
  return v
end

-- dock geometry: asleep = only the seam strip, risen = the tiles
local DOCK_W0, DOCK_SLEEP_H, DOCK_RISE_H0 = 720, 18, 160
-- settings (sheet 28): the dock's size (the page is zoomed by the same amount)
local function DOCK_K() return S.dockK or 1 end
local function dockFrame(scr, state)
  local f = scr:fullFrame(); local h = state == "rise" and (DOCK_RISE_H0 * DOCK_K()) or DOCK_SLEEP_H
  return { x = f.x + (f.w - (DOCK_W0 * DOCK_K())) / 2, y = f.y + f.h - h, w = (DOCK_W0 * DOCK_K()), h = h }
end
local STRIP_H = 62
-- window levels: the Mac's menu bar sits at mainMenu (24); the sky band covers it, the strip and Start go above that
local LV_BAND, LV_STRIP, LV_START = hs.drawing.windowLevels.popUpMenu, hs.drawing.windowLevels.popUpMenu + 1, hs.drawing.windowLevels.popUpMenu + 2
local function stripFrame(scr) local f = scr:frame(); return { x = f.x, y = f.y, w = f.w, h = STRIP_H } end

local function toggleStart(name)
  if start then start:delete(); start = nil; return end
  local sc = screens(); local scr = sc[name or "sansui"] or sc.sansui; startScreen = name or "sansui"
  local f = scr:fullFrame()
  start = newView({ x = f.x + (f.w - 520) / 2, y = f.y + f.h - 110 - 420, w = 520, h = 420 }, BASE .. "start.html?screen=" .. startScreen, LV_START, true, true)
  start:shadow(true); start:bringToFront(true)
  hs.timer.doAfter(.25, function() if start then local w = start:hswindow(); if w then w:focus() end; startReset = true; push() end end)
end

uc:setCallback(function(msg)
  local m = msg.body; if type(m) ~= "table" then return end
  local c = m.cmd
  if not m.screen and msg.webView then
    for _, kind in pairs(views) do for name, v in pairs(kind) do if v == msg.webView then m.screen = name end end end
  end
  if c == "launch" and m.bundle then
    if start then start:delete(); start = nil end
    if S.click then S.click:stop(); S.click:play() end -- the soft wood click, only on a real launch
    hs.application.launchOrFocusByBundleID(m.bundle)
  elseif c == "start" then toggleStart(m.screen)
  elseif c == "more" then -- nothing yet
  elseif c == "close" then if start then start:delete(); start = nil end
  elseif c == "focus" and m.id then local w = hs.window.get(tonumber(m.id)); if w then w:focus() end
  elseif c == "volume" then local d = hs.audiodevice.defaultOutputDevice(); if d then d:setOutputVolume(math.max(0, math.min(100, (d:outputVolume() or 0) + (m.delta or 0)))); push() end
  elseif c == "mute" then local d = hs.audiodevice.defaultOutputDevice(); if d then d:setOutputMuted(not d:outputMuted()); push() end
  elseif c == "tailscale" then hs.application.launchOrFocusByBundleID("io.tailscale.ipn.macsys")
  elseif c == "lock" then hs.caffeinate.lockScreen()
  elseif c == "sleep" then hs.caffeinate.systemSleep()
  elseif c == "tasks" then hs.application.launchOrFocusByBundleID("com.apple.ActivityMonitor")
  elseif c == "dock" and m.screen then
    if m.hidden then S.dockDone(m.screen) elseif m.state == "sleep" then S.dockAway(m.screen) end
  elseif c == "strip" and m.screen then
    if m.hidden then S.stripDone(m.screen) elseif m.h then S.stripHeight(m.screen, m.h) end
  elseif c == "openBall" and m.i then S.openBall(m.i)
  elseif c == "radar" then if S.openRadar then S.openRadar() else hs.open(os.getenv("HOME") .. "/Desktop") end -- until the finder window lands, the radar opens the desktop folder
  elseif c == "balls" then if S.sendBalls then S.sendBalls() end
  elseif c == "ballMoved" and m.i then local pos = hs.settings.get("shrine.ballPos") or {}; pos[tostring(m.i + 1)] = { x = m.x, y = m.y }; hs.settings.set("shrine.ballPos", pos)
  elseif c == "resetBall" and m.i then local pos = hs.settings.get("shrine.ballPos") or {}; pos[tostring(m.i + 1)] = nil; hs.settings.set("shrine.ballPos", pos); S.sendBalls()
  elseif c == "resetBalls" then hs.settings.set("shrine.ballPos", {}); S.sendBalls()
  elseif c == "menus" then if S.menusJSON then js(msg.webView, "window.Shrine&&Shrine.state(" .. S.menusJSON .. ")") else S.loadMenus() end
  elseif c == "menu" and m.path then
    local a = S.menuApp or hs.application.frontmostApplication(); if a then a:activate(); hs.timer.doAfter(.05, function() a:selectMenuItem(m.path) end) end
    S.stripAway(m.screen)
  end
end)

-- ---------- state for the dock / strip / Start
local iconCache = {}
local function icon(bundle, size)
  if not bundle then return nil end
  local k = bundle .. (size or 64)
  if iconCache[k] == nil then
    local im = hs.image.imageFromAppBundle(bundle)
    iconCache[k] = im and im:setSize({ w = size or 64, h = size or 64 }):encodeAsURLString(false, "PNG") or false
  end
  return iconCache[k] or nil
end

local appsList
local function allApps()
  if appsList then return appsList end
  appsList = {}
  for _, dir in ipairs({ "/Applications", os.getenv("HOME") .. "/Applications", "/System/Applications", "/System/Applications/Utilities" }) do
    local ok, iter, d = pcall(hs.fs.dir, dir)
    if ok and iter then
      for f in iter, d do
        if f:sub(-4) == ".app" then
          local info = hs.application.infoForBundlePath(dir .. "/" .. f)
          if info and info.CFBundleIdentifier then
            table.insert(appsList, { name = f:sub(1, -5), bundle = info.CFBundleIdentifier, icon = icon(info.CFBundleIdentifier, 64) })
          end
        end
      end
    end
  end
  table.sort(appsList, function(a, b) return a.name:lower() < b.name:lower() end)
  return appsList
end

local recent = {}
local tailscale = { on = false, peers = {} }
local wf = hs.window.filter.new():setDefaultFilter({ visible = true, allowRoles = "AXStandardWindow" })

local function windowsOn(name)
  local out = {}
  local fw = hs.window.focusedWindow()
  for _, w in ipairs(wf:getWindows(hs.window.filter.sortByCreated)) do
    if whichScreen(w:screen()) == name then
      local app = w:application(); local b = app and app:bundleID()
      if b and b ~= "org.hammerspoon.Hammerspoon" then
        table.insert(out, { id = w:id(), title = w:title(), app = app:name(), bundle = b, icon = icon(b, 64), focused = fw ~= nil and fw:id() == w:id() })
      end
    end
  end
  return out
end

local pushTimer
local function doPush()
  local running = {}
  for _, a in ipairs(hs.application.runningApplications()) do local b = a:bundleID(); if b and a:kind() == 1 then table.insert(running, b) end end
  local front = hs.application.frontmostApplication(); front = front and front:bundleID()
  local d = hs.audiodevice.defaultOutputDevice()
  local base = { running = running, front = front, want = {}, tailscale = tailscale, volume = d and math.floor(d:outputVolume() or 0) or 0, muted = d and d:outputMuted() or false, recent = recent }
  for name, v in pairs(views.strip) do local st = hs.fnutils.copy(base); st.screen = name; st.windows = windowsOn(name); js(v, "window.Shrine&&Shrine.state(" .. json.encode(st) .. ")") end
  for name, v in pairs(views.dock) do local st = hs.fnutils.copy(base); st.screen = name; st.dock = dockState[name] or "sleep"; st.start = start ~= nil and startScreen == name; js(v, "window.Shrine&&Shrine.state(" .. json.encode(st) .. ")") end
  if start then local st = hs.fnutils.copy(base); st.screen = startScreen; st.apps = allApps(); st.reset = startReset; startReset = false; js(start, "window.Shrine&&Shrine.state(" .. json.encode(st) .. ")") end
end
push = function() if pushTimer then pushTimer:stop() end; pushTimer = hs.timer.doAfter(.15, doPush) end

local function noteRecent(b)
  if not b then return end
  for i, x in ipairs(recent) do if x == b then table.remove(recent, i) break end end
  table.insert(recent, 1, b); while #recent > 6 do table.remove(recent) end
end

-- ---------- the window edge: gold on the window in use
-- the window edge: a soft lantern glow round the window in use, with a fine cream-enamel line on its rim.
-- Quiet (low alpha, no hard gold), and it follows the window: redrawn on moves, and checked every 1.5 s in case
-- an app moved it without telling (cheap: one frame read, the canvas only changes when the frame did).
local PAD, RAD = 14, 11
local edge = hs.canvas.new({ x = 0, y = 0, w = 10, h = 10 }):level(hs.canvas.windowLevels.floating)
edge:behavior(hs.canvas.windowBehaviors.canJoinAllSpaces + hs.canvas.windowBehaviors.transient)
edge:clickActivating(false); edge:canvasMouseEvents(false, false, false, false)
edge[1] = { type = "rectangle", action = "stroke", strokeColor = { hex = "#fc904f", alpha = .10 }, strokeWidth = 3,
  roundedRectRadii = { xRadius = RAD + 1, yRadius = RAD + 1 }, frame = { x = 0, y = 0, w = 10, h = 10 },
  withShadow = true, shadow = { blurRadius = 11, color = { hex = "#fbcd5e", alpha = .32 }, offset = { h = 0, w = 0 } } }
edge[2] = { type = "rectangle", action = "stroke", strokeColor = { hex = "#f6e7cf", alpha = .42 }, strokeWidth = 1,
  roundedRectRadii = { xRadius = RAD, yRadius = RAD }, frame = { x = 0, y = 0, w = 10, h = 10 } }
local lastEdge
local function drawEdge()
  local w = hs.window.focusedWindow()
  if not w or not w:isStandard() or w:isFullScreen() or (S and S.winDrag) then edge:hide(); lastEdge = nil; return end
  local f = w:frame(); local key = string.format("%d,%d,%d,%d,%d", w:id(), f.x, f.y, f.w, f.h)
  if key == lastEdge and edge:isShowing() then return end
  lastEdge = key
  edge:frame({ x = f.x - PAD, y = f.y - PAD, w = f.w + 2 * PAD, h = f.h + 2 * PAD })
  edge[1].frame = { x = PAD - 1.5, y = PAD - 1.5, w = f.w + 3, h = f.h + 3 }
  edge[2].frame = { x = PAD - .5, y = PAD - .5, w = f.w + 1, h = f.h + 1 }
  edge:show()
end
local edgeTick = 0
S.edgeTimer = hs.timer.doEvery(1.5, function()
  if not (S and S.winDrag) then drawEdge() end; if S.pauseCheck then S.pauseCheck() end
  -- every third tick (4.5 s): the coverage safety check, resending each sky its state in case a page reloaded
  edgeTick = edgeTick + 1; if edgeTick % 3 == 0 and S.coverCheck then S.skyPaused = {}; S.coverCheck() end
end)

-- keep windows out from under the strip
local function clearStrip(w)
  if not w or not w:isStandard() or w:isFullScreen() then return end
  local f = w:frame(); local sf = w:screen():frame(); local top = sf.y + STRIP_H
  if f.y < top then f.h = math.max(200, f.h - (top - f.y)); f.y = top; w:setFrame(f, 0) end
end

wf:subscribe({ hs.window.filter.windowCreated, hs.window.filter.windowDestroyed, hs.window.filter.windowFocused, hs.window.filter.windowMoved,
  hs.window.filter.windowTitleChanged, hs.window.filter.windowMinimized, hs.window.filter.windowUnminimized,
  hs.window.filter.windowHidden, hs.window.filter.windowUnhidden }, function(w, appName, ev)
  if ev == hs.window.filter.windowFocused then local a = w and w:application(); noteRecent(a and a:bundleID()) end
  drawEdge(); push(); if ev ~= hs.window.filter.windowTitleChanged and S.coverSoon then S.coverSoon() end
end)
S.appWatch = hs.application.watcher.new(function(_, ev) if ev == hs.application.watcher.activated or ev == hs.application.watcher.launched or ev == hs.application.watcher.terminated then drawEdge(); push() end end):start()
hs.audiodevice.watcher.setCallback(function() push() end); hs.audiodevice.watcher.start()

-- Tailscale light, once a minute
local function pollTailscale()
  hs.task.new("/usr/local/bin/tailscale", function(code, out)
    local ok, t = pcall(json.decode, out or "")
    if ok and t then
      tailscale.on = t.BackendState == "Running"; tailscale.peers = {}
      for _, p in pairs(t.Peer or {}) do table.insert(tailscale.peers, { name = (p.HostName or p.DNSName or "?"):lower(), online = p.Online and true or false }) end
    else tailscale.on = false end
    push()
  end, { "status", "--json" }):start()
end
S.tsTimer = hs.timer.doEvery(60, pollTailscale); pollTailscale()

-- ---------- the sky: one page per screen, behind everything; desktop clicks become ripples
local function isOurs(w) local a = w:application(); return a and a:bundleID() == "org.hammerspoon.Hammerspoon" end
local function onDesktop(p)
  for _, w in ipairs(hs.window.orderedWindows()) do
    if not isOurs(w) and w:isVisible() and hs.geometry.point(p):inside(w:frame()) then return false end
  end
  for name, v in pairs(views.dock) do if hs.geometry.point(p):inside(v:frame()) then return false end end
  for name, v in pairs(views.strip) do if hs.geometry.point(p):inside(v:frame()) then return false end end
  if start and hs.geometry.point(p):inside(start:frame()) then return false end
  return true
end
local function skyAt(p)
  local sc = screens()
  for name, scr in pairs(sc) do local f = scr:fullFrame(); if hs.geometry.point(p):inside(f) then return views.sky[name], p.x - f.x, p.y - f.y end end
end
local dragging, lastMove = false, 0
S.tap = hs.eventtap.new({ hs.eventtap.event.types.leftMouseDown, hs.eventtap.event.types.leftMouseDragged, hs.eventtap.event.types.leftMouseUp }, function(e)
  local t = e:getType(); local p = hs.mouse.absolutePosition()
  if t == hs.eventtap.event.types.leftMouseDown then
    if start and not hs.geometry.point(p):inside(start:frame()) then start:delete(); start = nil end
  elseif t == hs.eventtap.event.types.leftMouseDragged then
    do local r = S.edgeCheck and S.edgeCheck(e:location()); if type(r) == "table" then e:location(r); hs.mouse.absolutePosition(r) end end
    if not dragging and not S.winDrag then S.winDrag = true; edge:hide() end
  else dragging = false; if S.winDrag then S.winDrag = false; hs.timer.doAfter(.05, drawEdge) end end
  return false
end):start()


-- ---------- the seven Dragon Ball folders, drawn on the Sansui's sky (no names; a name on hover)
local DB_ROOT = os.getenv("HOME") .. "/Dragon Balls/"
local BALLS = {}
do
  local names = require("shrine.config").balls   -- names live in shrine/config.lua (+ your own shrine/local.lua)
  -- a gentle arc across the big empty middle of the Sansui's sky
  -- a ring in the big empty middle of the Sansui's sky, one-star at the top, going round clockwise
  local CX, CY, RR, BS = 930, 560, 260, 124 -- the measured gap is x 400..1460; balls 124 px, ring 260 px out (room for the radar in the middle)
  for i, n in ipairs(names) do
    local ang = -math.pi / 2 + (i - 1) * 2 * math.pi / 7
    BALLS[i] = { name = n, folder = DB_ROOT .. i .. " " .. n, x = CX + math.cos(ang) * RR - BS / 2, y = CY + math.sin(ang) * RR - BS / 2, s = BS }
  end
end
local function sendBalls()
  local v = views.sky.sansui; if not v then return end
  local pos = hs.settings.get("shrine.ballPos") or {}
  local l = {}; for i, b in ipairs(BALLS) do local q = pos[tostring(i)]; l[i] = { name = b.name, x = q and q.x or b.x, y = q and q.y or b.y, s = b.s } end
  js(v, "window.Shrine&&Shrine.balls&&Shrine.balls(" .. json.encode(l) .. ")")
  js(v, "window.Shrine&&Shrine.radar&&Shrine.radar({x:930,y:550,w:150,h:184})")
  if S.deskWaiting then hs.timer.doAfter(.3, S.deskWaiting) end
end
S.sendBalls = sendBalls
-- the desktop as an inbox: anything new there (not the wallpaper, screen saver folder or Contacts shortcut) makes the radar glow
local DESK = os.getenv("HOME") .. "/Desktop"
local DESK_KEEP = { ["fuqkSpa.jpeg"] = true, ["ScreenSaver"] = true, ["Contacts"] = true, [".DS_Store"] = true, [".localized"] = true }
local function deskCount()
  local n = 0
  for f in hs.fs.dir(DESK) do if f ~= "." and f ~= ".." and not DESK_KEEP[f] and not f:match("^%.") and not f:match("^Icon") then n = n + 1 end end
  return n
end
S.deskWaiting = function() local v = views.sky.sansui; if v then js(v, "window.Shrine&&Shrine.radarWaiting&&Shrine.radarWaiting(" .. deskCount() .. ")") end end
S.deskWatch = hs.pathwatcher.new(DESK, function() hs.timer.doAfter(.5, S.deskWaiting) end):start()
local function ballAt(p)
  local f = S.sansuiFrame; if not f then return -1 end
  local x, y = p.x - f.x, p.y - f.y
  for i, b in ipairs(BALLS) do local cx, cy, r = b.x + b.s / 2, b.y + b.s / 2, b.s / 2 + 4
    if (x - cx) ^ 2 + (y - cy) ^ 2 <= r * r then return i - 1 end end
  return -1
end
S.ballAt = ballAt
-- ---------- edges: push to the top for the strip, to the bottom for the dock (hold 0.15 s). The Mac's black menu bar
-- is blocked: the pointer is kept one pixel below the top, and the app's menus live in the strip instead.
local HOLD = .15
S.stripShown, S.dockShown, S.stripH = {}, {}, {}
local edgeT, awayT = {}, {}
local function frameOf(name) return S.frames and S.frames[name] end
local function screenAt(p)
  for name, f in pairs(S.frames or {}) do if p.x >= f.x and p.x < f.x + f.w and p.y >= f.y - 2 and p.y < f.y + f.h + 2 then return name, f end end
end
local function cancel(k) if edgeT[k] then edgeT[k]:stop(); edgeT[k] = nil end end
local function cancelAway(k) if awayT[k] then awayT[k]:stop(); awayT[k] = nil end end
local function stripReveal(name)
  local v, f = views.strip[name], frameOf(name); if not v or not f or S.stripShown[name] then return end
  S.stripShown[name] = true; S.stripH[name] = STRIP_H
  v:frame({ x = f.x, y = f.y, w = f.w, h = STRIP_H }); v:show(.12)

  js(v, "window.Shrine&&Shrine.state({reveal:true})")
  if S.menusJSON then js(v, "window.Shrine&&Shrine.state(" .. S.menusJSON .. ")") else hs.timer.doAfter(.4, S.loadMenus) end -- after the slide
end
S.stripAway = function(name)
  local v = views.strip[name]; if not v or not S.stripShown[name] then return end
  js(v, "window.Shrine&&Shrine.state({reveal:false})")
  S.stripShown[name] = false; v:hide(.14)
  -- (the band stays as pauseCheck set it)
end
S.stripDone = function(name) cancelAway("s" .. name) end -- the window already faded out in stripAway
S.stripHeight = function(name, h) local v, f = views.strip[name], frameOf(name); if v and f then S.stripH[name] = h; v:frame({ x = f.x, y = f.y, w = f.w, h = h }) end end
local function dockReveal(name)
  local v, f = views.dock[name], frameOf(name); if not v or not f or S.dockShown[name] then return end
  S.dockShown[name] = true; if S.seams[name] then S.seams[name]:hide() end
  v:frame({ x = f.x + (f.w - (DOCK_W0 * DOCK_K())) / 2, y = f.y + f.h - (DOCK_RISE_H0 * DOCK_K()), w = (DOCK_W0 * DOCK_K()), h = (DOCK_RISE_H0 * DOCK_K()) }); v:show(.12)
  js(v, "window.Shrine&&Shrine.state({reveal:true,dock:'rise'})")
end
S.dockAway = function(name)
  local v = views.dock[name]; if not v or not S.dockShown[name] then return end
  local c = S.settings and S.settings.cfg; if c and c.dockHide == false then return end   -- settings: "Hide until the edge" off
  js(v, "window.Shrine&&Shrine.state({reveal:false,dock:'sleep'})")
  S.dockShown[name] = false; v:hide(.14)
  if S.seams[name] and not (S.fullSet and S.fullSet[name]) then S.seams[name]:show() end
end
S.dockKeepUp = function() for name, _ in pairs(views.dock) do dockReveal(name) end end
S.dockDone = function(name)
  cancelAway("d" .. name)
end
local function edgeCheck(p)
  local name, f = screenAt(p); if not name then return end
  -- block the black menu bar: the pointer itself is kept off the top 3 rows (warped back down) and the move is
  -- swallowed, so WindowServer never has the cursor on the row that reveals the bar (as fkmenu does at HID level)
  local GUARD = 3
  local eat = false
  local full = S.fullSet and S.fullSet[name]
  -- second check, only at the very top (rare, so cheap): if the space watcher missed a full-screen window, ask the
  -- window itself. A missed full screen used to mean the 3-row guard held the pointer off the window's own controls.
  if not full and p.y <= f.y + GUARD + .5 then
    local w = hs.window.focusedWindow()
    if w and w:isFullScreen() then local sf = w:screen() and w:screen():fullFrame()
      if sf and p.x >= sf.x and p.x < sf.x + sf.w then full = true; S.fullSet = S.fullSet or {}; S.fullSet[name] = true; hs.timer.doAfter(0, function() S.fullKey = nil; if S.pauseCheck then S.pauseCheck() end end) end end
  end
  local clamp = nil
  -- full-screen apps (menu-bar-gate's method): keep the pointer 6 pt below the top so the black bar never slides down;
  -- hold Control while pushing up to let the bar and the app's own tabs/title bar through on purpose
  -- Push through (2026-11-30: he couldn't move or leave a full-screen window): push up, the strip comes; keep
  -- pushing up for 0.7 s more and the gate opens, the strip steps aside, and the Mac's own bar and the window's
  -- title bar come down. The gate closes again once the pointer is 60 pt below the top.
  S.gateOpen = S.gateOpen or {}; S.pushT = S.pushT or {}
  -- 1 Dec: full screen is the Mac's own again. The push-through gate failed (holding the pointer still at the top
  -- sends no moves, so it never opened) and he was stuck in a full-screen window. Now nothing is held at the top in
  -- full screen: the Mac's bar and the window's own title bar (move, minimise, leave full screen) come down as usual.
  local open = full
  if open and p.y > f.y + 60 then S.gateOpen[name] = nil; open = false end
  if full and not open then
    local CLEAR = 6
    if p.y < f.y + CLEAR and not hs.eventtap.checkKeyboardModifiers().ctrl then
      clamp = { x = p.x, y = f.y + CLEAR }; p = clamp
      local now, pt = hs.timer.secondsSinceEpoch(), S.pushT[name]
      if not pt or now - pt.last > .3 then pt = { start = now, last = now } else pt.last = now end
      S.pushT[name] = pt
      if S.stripShown[name] and now - pt.start >= .7 + HOLD then
        S.gateOpen[name] = true; open = true; S.pushT[name] = nil; clamp = nil
        if S.stripAway then S.stripAway(name) end
      end
    end
  end
  local topLine = full and (f.y + 6.5) or (f.y + GUARD + .5)
  if (p.y <= topLine or (edgeT["t" .. name] and p.y <= f.y + 40)) and not (full and (open or hs.eventtap.checkKeyboardModifiers().ctrl)) then
    if not S.stripShown[name] and not edgeT["t" .. name] then edgeT["t" .. name] = hs.timer.doAfter(HOLD, function() edgeT["t" .. name] = nil
      local q = hs.mouse.absolutePosition(); if q.y <= f.y + 40 and q.x >= f.x and q.x < f.x + f.w then stripReveal(name) end end) end
  else cancel("t" .. name) end
  if p.y >= f.y + f.h - 2 then
    if not S.dockShown[name] and not edgeT["b" .. name] then edgeT["b" .. name] = hs.timer.doAfter(HOLD, function() edgeT["b" .. name] = nil
      local q = hs.mouse.absolutePosition(); if q.y >= f.y + f.h - 3 then dockReveal(name) end end) end
  else cancel("b" .. name) end
  -- leaving: strip when the pointer is well below it, dock when well above it (the dock page also says when)
  for n2, _ in pairs(S.frames) do
    local inThis = n2 == name
    if S.stripShown[n2] and (not inThis or p.y > f.y + (S.stripH[n2] or STRIP_H) + 24) then
      if not awayT["sw" .. n2] then awayT["sw" .. n2] = hs.timer.doAfter(.35, function() awayT["sw" .. n2] = nil
        local q = hs.mouse.absolutePosition(); local nn, ff = screenAt(q); if nn ~= n2 or q.y > ff.y + (S.stripH[n2] or STRIP_H) + 24 then S.stripAway(n2) end end) end
    end
    if S.dockShown[n2] and (not inThis or p.y < f.y + f.h - (DOCK_RISE_H0 * DOCK_K()) - 40) then
      if not awayT["dw" .. n2] then awayT["dw" .. n2] = hs.timer.doAfter(.35, function() awayT["dw" .. n2] = nil
        local q = hs.mouse.absolutePosition(); local nn, ff = screenAt(q); if nn ~= n2 or q.y < ff.y + ff.h - (DOCK_RISE_H0 * DOCK_K()) - 40 then S.dockAway(n2) end end) end
    end
  end
  return clamp or eat
end
S.edgeCheck = edgeCheck

-- the app's menus for the strip (read lazily: it's slow), simplified for the page
local function simplify(items, path)
  local out = {}
  for _, it in ipairs(items or {}) do
    local t = it.AXTitle or ""
    if t == "" then table.insert(out, { sep = true })
    else
      local pth = hs.fnutils.copy(path); table.insert(pth, t)
      local sc = it.AXMenuItemCmdChar and it.AXMenuItemCmdChar ~= "" and ("⌘" .. it.AXMenuItemCmdChar) or nil
      local sub = it.AXChildren and it.AXChildren[1] and simplify(it.AXChildren[1], pth) or nil
      table.insert(out, { title = t, enabled = it.AXEnabled ~= false, checked = (it.AXMenuItemMarkChar or "") ~= "", shortcut = sc, path = pth, items = sub })
    end
  end
  return out
end
S.loadMenus = function()
  local a = hs.application.frontmostApplication(); if not a or a:bundleID() == "org.hammerspoon.Hammerspoon" then a = S.menuApp end
  if not a then return end
  S.menuApp = a
  a:getMenuItems(function(items)
    local menus = {}
    for i, top in ipairs(items or {}) do
      if i > 1 and top.AXTitle and top.AXTitle ~= "" then table.insert(menus, { title = top.AXTitle, items = top.AXChildren and top.AXChildren[1] and simplify(top.AXChildren[1], { top.AXTitle }) or {} }) end
    end
    local st = json.encode({ menus = { app = a:name(), bundle = a:bundleID(), menus = menus } }); S.menusJSON = st
    for _, v in pairs(views.strip) do js(v, "window.Shrine&&Shrine.state(" .. st .. ")") end
  end)
end
S.appMenuWatch = hs.application.watcher.new(function(_, ev, a)
  if ev == hs.application.watcher.activated and a and a:bundleID() ~= "org.hammerspoon.Hammerspoon" then S.menuApp = a
    if S.menuT then S.menuT:stop() end; S.menuT = hs.timer.doAfter(.3, S.loadMenus) end
end):start()

local hoverBall = -1
S.hoverTap = hs.eventtap.new({ hs.eventtap.event.types.mouseMoved, hs.eventtap.event.types.rightMouseDragged, hs.eventtap.event.types.otherMouseDragged }, function(e)
  local r = edgeCheck(e:location())
  if type(r) == "table" then e:location(r); hs.mouse.absolutePosition(r); return false end -- keep the move, just lower it
  return false
end):start()
S.openBall = function(i) local b = BALLS[i + 1]; if b then hs.execute("mkdir -p " .. string.format("%q", b.folder)); hs.open(b.folder) end end

-- ---------- screenshots: the Mac saves into the one-star ball; each lands in its day's folder
local SHOTS = BALLS[1].folder
S.shotWatch = hs.pathwatcher.new(SHOTS, function(paths, flags)
  for k, path in ipairs(paths) do
    local dir, file = path:match("^(.*)/([^/]+)$")
    if dir == SHOTS and file and not file:match("^%.") and (file:match("%.png$") or file:match("%.jpg$") or file:match("%.mov$")) then
      local attr = hs.fs.attributes(path)
      if attr and attr.mode == "file" then
        local day = os.date("%Y-%m-%d", attr.creation or os.time())
        local dest = SHOTS .. "/" .. day
        hs.fs.mkdir(dest)
        local target = dest .. "/" .. file
        if not hs.fs.attributes(target) then os.rename(path, target); js(views.sky.sansui, "window.Shrine&&Shrine.pulse&&Shrine.pulse(0)") end
      end
    end
  end
end):start()

-- pause the sky when a full-screen app (the Shadow) covers it
-- a full-screen app (Claude, the Shadow) gets its screen to itself: strip and dock step aside, that sky pauses
-- full screen, per screen: the space showing on each screen is asked directly (not just the focused window), so a
-- full-screen app keeps its whole screen (no band, no strip, no seam over it) even while you work on the other screen
-- Lively's rule (its Performance page: a screen 95% covered counts as hidden): macOS only stops drawing a window
-- that is completely hidden, so a sky behind ordinary windows would keep drawing. Each screen is checked on a 32x18
-- grid against the windows actually on screen (front to back); 95% covered or a full-screen app = that sky pauses.
-- Runs on window events (moved, resized, opened, closed, hidden) and a 5 s safety check; about 10 ms each.
S.covered = {}
local COVER = .95
local function coverCheck()
  local wins = {}
  for _, w in ipairs(hs.window.orderedWindows()) do
    local a = w:application()
    if a and a:bundleID() ~= "org.hammerspoon.Hammerspoon" and w:isVisible() then table.insert(wins, w:frame()) end
  end
  local out = {}
  for name, scr in pairs(screens()) do
    -- windows are kept below the strip (clearStrip), so only the area under it counts
    local f, hit, GX, GY = scr:fullFrame(), 0, 32, 18
    local top, h = f.y + STRIP_H, f.h - STRIP_H
    for gy = 0, GY - 1 do for gx = 0, GX - 1 do
      local x, y = f.x + (gx + .5) * f.w / GX, top + (gy + .5) * h / GY
      for _, r in ipairs(wins) do if x >= r.x and x < r.x + r.w and y >= r.y and y < r.y + r.h then hit = hit + 1; break end end
    end end
    out[name] = hit >= COVER * GX * GY or nil
  end
  S.covered = out; S.skyPause()
end
S.coverCheck = coverCheck
local coverTimer
S.coverSoon = function() if coverTimer then coverTimer:stop() end; coverTimer = hs.timer.doAfter(.3, coverCheck) end
-- one place decides each sky: paused while its screen is full screen or covered; only changes are sent
S.skyPaused = {}
S.skyPause = function()
  for name, v in pairs(views.sky) do
    local p = (S.fullSet and S.fullSet[name]) or (S.covered and S.covered[name]) or (S.settings and S.settings.cfg.living == false) or false
    if S.skyPaused[name] ~= p then S.skyPaused[name] = p; js(v, "window.Shrine&&Shrine.pause(" .. tostring(p) .. ")") end
  end
end
local function pauseCheck()
  local set, key = {}, ""
  for name, scr in pairs(screens()) do
    local ok, sp = pcall(hs.spaces.activeSpaceOnScreen, scr)
    local full = ok and sp and hs.spaces.spaceType(sp) == "fullscreen" or false
    set[name] = full or nil; key = key .. name .. tostring(full)
  end
  if key == S.fullKey then return end
  S.fullKey = key; S.fullSet = set; S.fullOn = next(set)
  S.skyPause()
  for name, c in pairs(S.seams or {}) do if set[name] or S.dockShown[name] then c:hide() else c:show() end end
  for name, v in pairs(views.band) do if set[name] then v:hide() else v:show() end end
  for name, _ in pairs(set) do if S.stripShown and S.stripShown[name] and S.stripAway then S.stripAway(name) end end
end
S.pauseCheck = pauseCheck
S.fullWatch = hs.window.filter.new(function(w) local a = w:application(); return a ~= nil and a:bundleID() ~= "org.hammerspoon.Hammerspoon" end):subscribe({ hs.window.filter.windowFocused, hs.window.filter.windowFullscreened, hs.window.filter.windowUnfullscreened }, pauseCheck)
S.spaceWatch = hs.spaces.watcher.new(function() hs.timer.doAfter(.3, pauseCheck) end):start()

-- ---------- build everything (and rebuild when screens change)
local function build()
  screenCache = nil
  local _sc = screens(); S.sansuiFrame = _sc.sansui and _sc.sansui:fullFrame()
  S.frames = {}; for n, sc in pairs(_sc) do S.frames[n] = sc:fullFrame() end
  for _, c in pairs(S.seams or {}) do c:delete() end; S.seams = {}
  S.stripShown, S.dockShown = {}, {}
  for _, kind in pairs(views) do for k, v in pairs(kind) do v:delete(); kind[k] = nil end end
  if start then start:delete(); start = nil end
  S.fullOn = nil; S.fullKey = nil; S.fullSet = {}; S.skyPaused = {}; S.covered = {}
  local sc = screens()
  for name, scr in pairs(sc) do
    views.sky[name] = newView(scr:fullFrame(), BASE .. "sky.html?screen=" .. name, hs.drawing.windowLevels.desktop + 1, false)
    do local ff, fr = scr:fullFrame(), scr:frame(); local bh = math.max(24, fr.y - ff.y)
      views.band[name] = newView({ x = ff.x, y = ff.y, w = ff.w, h = bh + 12 }, BASE .. "sky.html?band=1&screen=" .. name, LV_BAND, true) end
    views.strip[name] = newView(stripFrame(scr), BASE .. "strip.html?screen=" .. name, LV_STRIP, true)
    views.strip[name]:hide()
    dockState[name] = "sleep"
    views.dock[name] = newView(dockFrame(scr, "rise"), BASE .. "dock.html?screen=" .. name, hs.drawing.windowLevels.floating, true)
    views.dock[name]:hide()
    -- the asleep dock: a gold seam drawn click-through, so it never blocks the windows under it
    local f = scr:fullFrame()
    local seam = hs.canvas.new({ x = f.x + (f.w - 560) / 2, y = f.y + f.h - 6, w = 560, h = 6 }):level(hs.canvas.windowLevels.floating)
    seam:behavior(hs.canvas.windowBehaviors.canJoinAllSpaces + hs.canvas.windowBehaviors.stationary)
    seam:canvasMouseEvents(false, false, false, false); seam:clickActivating(false)
    seam[1] = { type = "rectangle", action = "fill", frame = { x = 0, y = 2, w = 560, h = 2 }, roundedRectRadii = { xRadius = 1, yRadius = 1 },
      fillGradient = "linear", fillGradientColors = { { hex = "#fbcd5e", alpha = 0 }, { hex = "#fbcd5e", alpha = .9 }, { hex = "#fff0c4", alpha = 1 }, { hex = "#fbcd5e", alpha = .9 }, { hex = "#fbcd5e", alpha = 0 } },
      withShadow = true, shadow = { blurRadius = 6, color = { hex = "#fbcd5e", alpha = .8 }, offset = { h = 0, w = 0 } } }
    seam:show(); S.seams[name] = seam
  end
  hs.timer.doAfter(1, function() doPush(); drawEdge(); pauseCheck() end)
  S.applyTimer = hs.timer.doAfter(3, function() if S.settings then S.settings.applyPages(); S.settings.refresh() end end)
  hs.timer.doAfter(2.5, function() sendBalls(); if S.loadMenus then S.loadMenus() end end)
end
-- a fingerprint of the screens (which ones, where, what size): ShrineDockMac rebuilds only when it really changed
local function screenSig()
  local t = {}
  for _, sc in ipairs(hs.screen.allScreens()) do local f = sc:fullFrame(); table.insert(t, string.format("%s@%d,%d,%dx%d", sc:id(), f.x, f.y, f.w, f.h)) end
  table.sort(t); return table.concat(t, ";")
end
S.screenSig = screenSig
build()
S.lastSig = screenSig()

-- the chime: three soft rising notes when you unlock or wake the Mac
S.chime = hs.sound.getByFile(os.getenv("HOME") .. "/.hammerspoon/shrine/chime.wav")
S.click = hs.sound.getByFile(os.getenv("HOME") .. "/.hammerspoon/shrine/click.wav"); if S.click then S.click:volume(.35) end
if S.chime then S.chime:volume(.4) end
S.wakeWatch = hs.caffeinate.watcher.new(function(ev)
  if ev == hs.caffeinate.watcher.screensDidUnlock then if S.chime then S.chime:stop(); S.chime:play() end end
end):start()
S.finderDesktop = hs.execute("defaults read com.apple.finder CreateDesktop 2>/dev/null"):match("0") == nil
-- watchdog: macOS switches an event tap off if it ever answers too slowly (likely when memory is tight);
-- without it the top block and the edges stop working. Check twice a second and switch any stopped tap back on.
S.tapDog = hs.timer.doEvery(.5, function()
  for _, k in ipairs({ "hoverTap", "tap" }) do local t = S[k]; if t and not t:isEnabled() then t:start(); S.tapRestarts = (S.tapRestarts or 0) + 1 end end
end)
-- the pointer set: re-applied every time Hammerspoon starts (it starts at login), so it survives logging out
S.capeTask = hs.task.new("/Applications/Mousecape.app/Contents/MacOS/mousecloak", nil,
  { "--apply", os.getenv("HOME") .. "/Library/Application Support/Mousecape/capes/local.shrine.mac.cape" }):start()
-- the laptop's own screen (lid open): ShrineDockMac ignores it while a monitor is plugged in. Nothing new opens there
-- (windows that land on it move to the main screen) and its backlight goes to the minimum to save power and heat;
-- with no monitors plugged in it becomes the main screen again and its brightness comes back.
local function builtin() for _, sc in ipairs(hs.screen.allScreens()) do if (sc:name() or ""):find("Built%-in") then return sc end end end
local function externals() local n = 0; for _, sc in ipairs(hs.screen.allScreens()) do if not (sc:name() or ""):find("Built%-in") then n = n + 1 end end; return n end
-- Laptop screen off (2026-11-30, his ask): while a monitor is plugged in, the laptop screen mirrors the main monitor
-- (so nothing can land on it and macOS stops drawing a desktop for it), and laptopdark holds it black with its
-- backlight at 0. Unplug every monitor and it comes back on its own. The switch: open -g "hammerspoon://laptop?on=0"
-- (or on=1); it is remembered. A plain mirror makes the monitor take the laptop's size, so its own size is put back.
local DARK = os.getenv("HOME") .. "/.hammerspoon/shrine/laptopdark/laptopdark"
local UNMIRROR = os.getenv("HOME") .. "/.hammerspoon/shrine/unmirror/unmirror"
local function mainExternal() local sc = screens(); if sc.sansui and not (sc.sansui:name() or ""):find("Built%-in") then return sc.sansui end
  for _, x in ipairs(hs.screen.allScreens()) do if not (x:name() or ""):find("Built%-in") then return x end end end
-- each monitor's own good size: known for his two, remembered for any other (seen at 1x while nothing mirrors onto
-- it). Never "the biggest mode": macOS lists modes a monitor can't really show (the Acer offers 3360x2100).
local KNOWN = { SB220 = { w = 1920, h = 1080, freq = 75 }, G24 = { w = 1920, h = 1080, freq = 60 } }
local function goodMode(sc)
  local n = (sc:name() or ""):upper()
  for k, m in pairs(KNOWN) do if n:find(k) then return m end end
  local saved = (hs.settings.get("shrine.goodModes") or {})[n]
  return saved
end
local function rememberMode(sc)
  local n = (sc:name() or ""):upper(); if n:find("BUILT%-IN") then return end
  local c = sc:currentMode(); if c.scale ~= 1 then return end
  local t = hs.settings.get("shrine.goodModes") or {}; t[n] = { w = c.w, h = c.h, freq = c.freq }; hs.settings.set("shrine.goodModes", t)
end
local function putBack(sc)
  local m = goodMode(sc); if not m then return end
  local c = sc:currentMode(); if c.w ~= m.w or c.h ~= m.h or c.scale ~= 1 then sc:setMode(m.w, m.h, 1, m.freq, 8) end
end
S.putBack = putBack
local function keepMode(scr) S.keepTimer = hs.timer.doAfter(1.5, function()
  local s2 = hs.screen.find(scr:id()); if s2 then putBack(s2) end end) end
local function darkOn() if not (S.darkTask and S.darkTask:isRunning()) then S.darkTask = hs.task.new(DARK, nil); S.darkTask:start() end end
local function darkOff() if S.darkTask and S.darkTask:isRunning() then S.darkTask:terminate() end; S.darkTask = nil end
S.laptopCheck = function()
  if S.fixing then return end
  local want = hs.settings.get("shrine.laptopOff") ~= false
  local b, n = builtin(), externals()
  if want and n > 0 then
    if b then local m = mainExternal(); if m then rememberMode(m); b:mirrorOf(m); keepMode(m) end end
    darkOn()
  else
    darkOff()
    if not b and n > 0 then local m = mainExternal(); hs.execute(UNMIRROR); if m then keepMode(m) end end
  end
end
S.laptopSwitch = function(on) hs.settings.set("shrine.laptopOff", on and true or false); S.laptopCheck() end
hs.urlevent.bind("laptop", function(_, p) S.laptopSwitch(p and p.on ~= "0") end)
S.laptopWin = hs.window.filter.new(true):subscribe(hs.window.filter.windowCreated, function(w)
  local b = builtin(); if not b or externals() == 0 or not w or not w:screen() then return end
  if w:screen():id() == b:id() then local sc = screens(); if sc.sansui and sc.sansui:id() ~= b:id() then w:moveToScreen(sc.sansui, false, true, 0) end end
end)
S.laptopStart = hs.timer.doAfter(3, S.laptopCheck)   -- kept in S, or Lua may collect the timer before it fires
-- Screens coming and going (2026-11-30: he unplugged the Acer by accident and it came back with no sky).
-- One watcher for everything: wait until the screens have settled for 2 s, put the laptop screen right, then
-- rebuild only if the screens really changed. Timers are kept in S: an unkept hs.timer can be thrown away by Lua
-- before it fires, which is what left the Acer bare. Either monitor can go: the one left becomes the main screen
-- and gets the balls; plug it back in and both come back as they were.
S.screensSettled = function()
  if S.fixing then return end
  if S.laptopCheck then pcall(S.laptopCheck) end
  for _, sc in ipairs(hs.screen.allScreens()) do if not (sc:name() or ""):find("Built%-in") then pcall(putBack, sc) end end
  local sig = screenSig()
  if sig ~= S.lastSig then S.lastSig = sig; build(); if S.monitor then S.monitor.place() end; if S.clock then S.clock.place() end end
end
S.screenWatch = hs.screen.watcher.new(function()
  if S.screenTimer then S.screenTimer:stop() end
  S.screenTimer = hs.timer.doAfter(2, S.screensSettled)
end):start()
-- Recovery, from Terminal or a link (also in "Back to normal.md"):
--   hammerspoon://rebuild      rebuild the sky, strip, dock and bands on every screen
--   hammerspoon://fixscreens   undo any mirroring, put each monitor back to its own full size, then rebuild
hs.urlevent.bind("rebuild", function() S.lastSig = nil; S.screensSettled() end)
hs.urlevent.bind("fixscreens", function()
  S.fixing = true
  if S.darkTask and S.darkTask:isRunning() then S.darkTask:terminate() end; S.darkTask = nil
  hs.execute(os.getenv("HOME") .. "/.hammerspoon/shrine/unmirror/unmirror")
  S.fixTimer = hs.timer.doAfter(2.5, function()
    for _, sc in ipairs(hs.screen.allScreens()) do if not (sc:name() or ""):find("Built%-in") then pcall(putBack, sc) end end
    S.fixTimer = hs.timer.doAfter(2.5, function() S.fixing = false; S.lastSig = nil; S.screensSettled() end)
  end)
end)
S.views = views
-- the Dragon Radar Finder (its own module): clicking the radar in the ring opens it
S.radar = require("shrine.radar"); S.radar.start(S)
-- the PC monitor (sheet 24), its own module: on the sky, top right of the main screen
S.settings = require("shrine.settings"); S.settings.start(S)
S.monitor = require("shrine.monitor"); S.monitor.start(S)
-- the radio clock with Toronto's weather (sheet 24), also draggable
S.clock = require("shrine.clock"); S.clock.start(S)
return S
