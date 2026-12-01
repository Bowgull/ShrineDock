-- The PC monitor, host side (sheet 24: mac-look/24-pc-monitor.html, in the Mac's cream enamel).
-- The page (www/monitor.html) only draws; this file reads the numbers, as cheaply as this Mac allows:
--   every 2 s, inside Hammerspoon (no new process): CPU (hs.host.cpuUsageTicks) and memory used (hs.host.vmStat)
--   every 4 s, one small shell script: memory pressure (Apple's level), swap, network bytes
--   every 8 s, one ioreg call: graphics use and disk bytes; every 30 s: pmset's speed limit (heat)
--   "who is using the most" (ps) only while the detail is open or a gauge is red: it costs ~0.1 s of CPU here
-- Nothing runs while the Sansui is covered or full screen (S.skyPaused), the same rule as the sky.
-- Wire-up in shrine.lua, just before `return S`:   S.monitor = require("shrine.monitor"); S.monitor.start(S)

local M = {}
local json = hs.json
local URL = "http://127.0.0.1:8771/monitor.html"
local MW, MH, PW, PH, GAP, RIGHT, TOP = 432, 206, 760, 384, 18, 46, 336   -- sheet 29 A: 206 tall (was 232)
local S, view, uc, tickT, clickTap
local open, wantTop, ready = false, false, false
local prevTicks, prevNet, prevDisk
local st = { gpu = 0, heat = 0, memL = "normal", swap = 0, comp = 0, dn = 0, up = 0, rd = 0, wr = 0, top = nil }
local busy = {}   -- one shell task of each kind at a time

local function enc(t) local s = json.encode(t) or "null"; return (s:gsub("\226\128\168", "\\u2028"):gsub("\226\128\169", "\\u2029")) end
local function js(code) if view then pcall(function() view:evaluateJavaScript(code) end) end end
local function paused() return S and S.skyPaused and S.skyPaused.sansui end
local function screenFrame() return (S and S.frames and S.frames.sansui) or hs.screen.primaryScreen():fullFrame() end
local DRAG = require("shrine.drag")
local side = "l"   -- which side the detail opens on: left of the monitor, or right when there's no room
local PAD = 24   -- clear room round the frame for the heat glow (sheet 27); the page draws the widget PAD in
local function K() return (S and S.settings) and S.settings.monW() / MW or 1 end   -- settings (sheet 28): Small..XL, the page zoomed
local function home()   -- the monitor alone: its saved spot, or the Shadow's stack under the clock
  local st = S and S.settings
  if st then local _, m = st.stack(); local w = st.monWindow(m); return DRAG.frame("monitor", w.w, w.h, w) end
  local f = screenFrame()
  return DRAG.frame("monitor", MW + 2 * PAD, MH + 2 * PAD, { x = f.x + f.w - RIGHT - MW - PAD, y = f.y + TOP - PAD, w = MW + 2 * PAD, h = MH + 2 * PAD })
end
M.home = home
local function frame()
  local h = home()
  if not open then return h end
  local sf = hs.screen.find({ x = h.x + 10, y = h.y + 10 }); sf = sf and sf:fullFrame() or screenFrame()
  local k = K()
  side = (h.x - (PW + GAP) * k >= sf.x) and "l" or "r"
  if side == "l" then return { x = h.x - (PW + GAP) * k, y = h.y, w = (PW + GAP) * k + h.w, h = math.max((PH + 2 * PAD) * k, h.h) } end
  return { x = h.x, y = h.y, w = h.w + (GAP + PW) * k, h = math.max((PH + 2 * PAD) * k, h.h) }
end

-- ---------- readings
local function cpu()
  local t = hs.host.cpuUsageTicks(); local o = t and t.overall; if not o then return 0 end
  local act, idle = o.user + o.system + o.nice, o.idle
  local p = 0
  if prevTicks then local da, di = act - prevTicks[1], idle - prevTicks[2]; if da + di > 0 then p = da / (da + di) * 100 end end
  prevTicks = { act, idle }; return p
end
local function mem()
  local v = hs.host.vmStat(); if not v or not v.memSize then return 0 end
  local used = (v.pagesActive or 0) + (v.pagesInactive or 0) + (v.pagesSpeculative or 0) + (v.pagesWiredDown or 0)
    + (v.pagesUsedByVMCompressor or 0) - (v.pagesPurgeable or 0) - (v.fileBackedPages or 0)
  st.comp = (v.pagesUsedByVMCompressor or 0) * v.pageSize / 2 ^ 30
  return math.max(0, math.min(100, used * v.pageSize / v.memSize * 100))
end
local function run(kind, script, cb)
  if busy[kind] then return end
  busy[kind] = hs.task.new("/bin/sh", function(_, out) busy[kind] = nil; pcall(cb, out or "") end, { "-c", script })
  if not busy[kind]:start() then busy[kind] = nil end
end
local function slow4()   -- pressure level (1 normal, 2 warning, 4 critical), swap used, network bytes in/out
  run("s4", [[sysctl -n kern.memorystatus_vm_pressure_level; sysctl -n vm.swapusage; netstat -ibn | awk '$1 ~ /^en/ && $3 ~ /Link/ {i+=$(NF-4); o+=$(NF-1)} END {print i, o}']], function(out)
    local lines = {}; for l in out:gmatch("[^\n]+") do lines[#lines + 1] = l end
    local lv = tonumber(lines[1] or "1") or 1; st.memL = lv >= 4 and "critical" or lv >= 2 and "warning" or "normal"
    local used = (lines[2] or ""):match("used = ([%d%.]+)M"); st.swap = (tonumber(used) or 0) / 1024
    local i, o = (lines[3] or ""):match("(%d+) (%d+)"); i, o = tonumber(i), tonumber(o)
    local now = hs.timer.secondsSinceEpoch()
    if i and prevNet and now > prevNet[3] then local dt = now - prevNet[3]
      st.dn = math.max(0, (i - prevNet[1]) * 8 / 1e6 / dt); st.up = math.max(0, (o - prevNet[2]) * 8 / 1e6 / dt) end
    if i then prevNet = { i, o, now } end
  end)
end
local function slow8()   -- graphics use and disk bytes
  run("s8", [[ioreg -r -c IOAccelerator -d 1 | grep -o '"Device Utilization %"=[0-9]*' | head -1; ioreg -r -c IOBlockStorageDriver -w0 | grep -o '"Bytes (Read)"=[0-9]*\|"Bytes (Write)"=[0-9]*']], function(out)
    st.gpu = tonumber(out:match('Utilization %%"=(%d+)')) or st.gpu
    local r, w = 0, 0
    for n in out:gmatch('Read%)"=(%d+)') do r = r + tonumber(n) end
    for n in out:gmatch('Write%)"=(%d+)') do w = w + tonumber(n) end
    local now = hs.timer.secondsSinceEpoch()
    if prevDisk and now > prevDisk[3] then local dt = now - prevDisk[3]
      st.rd = math.max(0, (r - prevDisk[1]) / 1e6 / dt); st.wr = math.max(0, (w - prevDisk[2]) / 1e6 / dt) end
    prevDisk = { r, w, now }
  end)
end
local function slow30()  -- heat: macOS's speed limit (100 = full speed)
  run("s30", "pmset -g therm", function(out) local l = tonumber(out:match("CPU_Speed_Limit%s*=%s*(%d+)")); st.heat = (l and l < 100) and l or 0 end)
end
-- Listening, not checking (sheet 27): one sleeping `pmset -g thermlog` prints only when macOS changes the heat
-- state; any line from it re-reads the speed limit. Run under `script` so its output comes line by line (a pty),
-- not held back in a pipe buffer. The 2-minute check in tick() is only a backup.
local thermTask
local function listenHeat()
  if thermTask and thermTask:isRunning() then return end
  thermTask = hs.task.new("/usr/bin/script", function() thermTask = nil; hs.timer.doAfter(30, listenHeat) end,
    function(_, out) if out and out:find("%S") then slow30() end; return true end, { "-q", "/dev/null", "/usr/bin/pmset", "-g", "thermlog" })
  thermTask:start()
end
-- helpers counted in their app: "Claude Helper (Renderer)" -> Claude, "com.apple.WebKit.WebContent" -> Web pages
local function appName(c)
  if c:find("^com%.apple%.WebKit") then return "Web pages" end
  c = c:gsub("%s+Helper.*$", ""):gsub("%s*%(.*$", ""); return c
end
local function who()
  run("who", "ps -Aceo pcpu=,rss=,comm= -r | head -80", function(out)
    local ncpu = hs.host.cpuUsageTicks().n or 4
    local by = {}
    for p, r, c in out:gmatch("%s*([%d%.]+)%s+(%d+)%s+([^\n]+)") do
      local n = appName(c); local e = by[n] or { n = n, h = 0, cpu = 0, mem = 0 }; by[n] = e
      e.h = e.h + 1; e.cpu = e.cpu + tonumber(p) / ncpu; e.mem = e.mem + tonumber(r) / 2 ^ 20
    end
    local list = {}; for _, e in pairs(by) do list[#list + 1] = e end
    local function top5(key, fmt) table.sort(list, function(a, b) return a[key] > b[key] end)
      local o = {}; for i = 1, math.min(5, #list) do o[i] = { list[i].n, list[i].h, fmt(list[i][key]) } end; return o end
    st.top = { cpu = top5("cpu", function(v) return math.floor(v + .5) end), mem = top5("mem", function(v) return math.floor(v * 10 + .5) / 10 end) }
  end)
end

local n = 0
local function tick(force)
  if not view or not ready or (paused() and not force) then return end
  n = n + 1
  local d = { cpu = cpu(), mem = mem() }
  if n % 2 == 1 then slow4() end
  if n % 4 == 1 then slow8() end
  if n % 60 == 1 then slow30() end   -- backup only; listenHeat() hears changes as they happen
  if wantTop or open then who() else st.top = nil end
  d.memL, d.gpu, d.heat, d.dn, d.up = st.memL, st.gpu, st.heat, st.dn, st.up
  if st.top then d.top = { cpu = st.top.cpu, mem = st.top.mem, swap = st.swap, comp = st.comp, rd = math.floor(st.rd * 10 + .5) / 10, wr = math.floor(st.wr * 10 + .5) / 10 } end
  d.swap, d.comp = st.swap, st.comp
  if n % 30 == 1 or not st.disk then   -- disk: how full the Mac's drive is (once a minute; no new process)
    local v = hs.host.volumeInformation()["/"]
    if v and v.NSURLVolumeTotalCapacityKey then local free = v.NSURLVolumeAvailableCapacityForImportantUsageKey or v.NSURLVolumeAvailableCapacityKey or 0
      st.disk = math.floor((1 - free / v.NSURLVolumeTotalCapacityKey) * 100 + .5) end
  end
  d.disk = st.disk
  js("window.Mon&&Mon.update(" .. enc(d) .. ")")
end

-- ---------- the window: on the sky, under every app window
local function setOpen(o)
  open = o
  if view then view:frame(frame()) end
  if o and not clickTap then   -- a click anywhere outside closes it (only listening while it's open)
    clickTap = hs.eventtap.new({ hs.eventtap.event.types.leftMouseDown, hs.eventtap.event.types.rightMouseDown }, function(e)
      local p, f = e:location(), view and view:frame()
      if f and not (p.x >= f.x and p.x < f.x + f.w and p.y >= f.y and p.y < f.y + f.h) then js("window.Mon&&Mon.close()") end
      return false end):start()
  elseif not o and clickTap then clickTap:stop(); clickTap = nil end
end
function M.test() tick(true) end   -- one reading even while covered (for checking)
-- for checking the look: pretend macOS set this speed limit (e.g. 46), or 0 for full speed; the next real reading puts it back
function M.heatTest(v) st.heat = v or 0; tick(true) end
local function zoom() if view then pcall(function() view:evaluateJavaScript("document.documentElement.style.zoom=" .. K()) end) end end
function M.place() if view then view:frame(frame()); zoom() end end
function M.start(s)
  S = s
  uc = hs.webview.usercontent.new("shrine")
  uc:setCallback(function(msg)
    local m = msg.body or {}
    if m.cmd == "monitorReady" then ready = true; zoom(); if S.settings then S.settings.applyPages() end; tick()
    elseif m.cmd == "settings" then if S.settings then S.settings.open("Widgets") end
    elseif m.cmd == "monitorWant" then wantTop = m.top and true or false
    elseif m.cmd == "monitorOpen" then setOpen(m.open and true or false); if m.open then js("window.Mon&&Mon.opened('" .. side .. "')"); tick() end
    elseif m.cmd == "monitorPress" then DRAG.press("monitor", view, function() if S.settings then S.settings.placeSeal() end end) end
  end)
  view = hs.webview.new(frame(), { developerExtrasEnabled = false }, uc)
  view:windowStyle({ "borderless", "nonactivating" })
  view:level(hs.drawing.windowLevels.desktop + 2)   -- above the sky, below every window
  view:behavior(hs.drawing.windowBehaviors.canJoinAllSpaces + hs.drawing.windowBehaviors.stationary + hs.drawing.windowBehaviors.ignoresCycle)
  view:transparent(true); view:shadow(false); view:allowTextEntry(false)
  view:url(URL); view:show()
  tickT = hs.timer.doEvery(2, tick)
  listenHeat()
  M.view = view
end
return M
