-- Shrine settings on the Mac (sheet 28, mac-look/28-settings.html, built 1 Dec: "Yes, build it").
-- The Shadow's settings panel (ShrineDock SettingsPanel.cs) made Mac: six pages (Sky, Clock, Dock, Sound, Screens,
-- Widgets), four controls, every change applied at once and kept (hs.settings "shrine.cfg").
-- Opened like the Shadow: the seal under the monitor (tap it), Start's "Dock size" (opens the Dock page), and a
-- right-click on a widget. Esc or a click anywhere outside closes it.
-- Sizes step Small / Medium / Large / XL; Medium monitor = the Shadow's own 416 px. The clock and monitor stack the
-- Shadow's way (PlaceWidgets): top right of their screen just under the strip, monitor 12 px under the clock, centred,
-- the seal under the monitor's right end.
local M = {}
local S, panel, panelTap, seal, uc, prevWin
local DRAG = require("shrine.drag")
local URL = "http://127.0.0.1:8771/"

-- ---------- the settings, with today's behaviour as the defaults
local DEFAULTS = { living = true, scene = 0, fireflies = 2, ripples = true, motion = 0, ballNames = true,
  clockSize = 1, temp = 0, weather = true,
  dockSize = 1, dockHide = true, sinks = 0, names = 1,
  chime = 0,
  widgetScreen = 0,
  monSize = 1, lock = false, warm = 1, hot = 0 }
M.CLOCK_W = { 434, 506, 579, 650 }          -- Small 12 cm, Medium 14 cm, Large 16 cm, XL 18 cm on the Sansui
M.MON_W = { 346, 416, 486, 556 }            -- Medium = the Shadow's 416 px
local DOCK_K = { .85, 1, 1.15, 1.3 }        -- the Shadow's dock sizes
local SINK = { 400, 900, 1500, 3000 }       -- ms, as the Shadow
local NAMES = { -1, 0, 600, 1000 }          -- never, right away (today), after a pause, slowly
local FF = { .45, .75, 1 }                  -- few, some, many (today)
local SCENE = { "follow", "dawn", "day", "dusk", "night" }
local CHIME = { .4, .15, 0 }
local WARM, HOT = { 50, 60, 70, 80 }, { 80, 85, 90, 95 }
local PAD = 24                              -- the monitor window's clear room for the heat glow (monitor.lua)

local cfg = {}
local function load() local s = hs.settings.get("shrine.cfg") or {}; for k, v in pairs(DEFAULTS) do if s[k] == nil then cfg[k] = v else cfg[k] = s[k] end end end
local function save() hs.settings.set("shrine.cfg", cfg) end
M.cfg = cfg
function M.get(k) return cfg[k] end

-- ---------- sizes and the Shadow's stack
function M.clockW() return M.CLOCK_W[(cfg.clockSize or 1) + 1] end
function M.monW() return M.MON_W[(cfg.monSize or 1) + 1] end
function M.screen()
  local want = cfg.widgetScreen == 1 and "acer" or "sansui"
  return (S.frames and S.frames[want]) or (S.frames and S.frames.sansui) or hs.screen.primaryScreen():fullFrame()
end
-- where each piece sits by default (the Shadow's PlaceWidgets): returns the clock window, the monitor's widget rect
function M.stack()
  local f = M.screen()
  local cw, mw = M.clockW(), M.monW(); local ch, mh = 214 * cw / 758, 206 * mw / 432   -- the monitor is 432 x 206 (sheet 29 A)
  local sw = math.max(cw, mw); local left = f.x + f.w - 24 - sw; local top = f.y + 72   -- clears the strip
  return { x = left + (sw - cw) / 2, y = top, w = cw, h = ch }, { x = left + (sw - mw) / 2, y = top + ch + 12, w = mw, h = mh }
end
-- the monitor's window is its widget plus PAD all round (scaled)
function M.monWindow(r) local k = r.w / 432; return { x = r.x - PAD * k, y = r.y - PAD * k, w = r.w + 2 * PAD * k, h = r.h + 2 * PAD * k } end
-- 480 = 432 + 2 x PAD
function M.monWidget(fr) local k = fr.w / 480; return { x = fr.x + PAD * k, y = fr.y + PAD * k, w = fr.w - 2 * PAD * k, h = fr.h - 2 * PAD * k } end

-- ---------- the seal: a small carnelian seal under the monitor's right end; tap it for settings
function M.placeSeal()
  if not seal or not (S.monitor and S.monitor.view) then return end
  -- sheet 30 A: 48 px at Medium, its centre under the monitor's right end, 8 px below (the Shadow's spot)
  -- its own widget (1 Dec: "it should move freely as well"): a saved spot of its own once dragged, like the Shadow's
  local w = M.monWidget(S.monitor.home and S.monitor.home() or S.monitor.view:frame()); local k = w.w / 416; local d = math.floor(48 * k + .5)
  seal:frame(DRAG.frame("seal", d, d, { x = w.x + w.w - 54 * k, y = w.y + w.h + 8 * k, w = d, h = d }))
  seal:evaluateJavaScript("document.documentElement.style.zoom=" .. (d / 48))
end
local function newSeal()
  seal = hs.webview.new({ x = 0, y = 0, w = 48, h = 48 }, { developerExtrasEnabled = false }, uc)
  seal:windowStyle({ "borderless", "nonactivating" }); seal:level(hs.drawing.windowLevels.desktop + 2)
  seal:behavior(hs.drawing.windowBehaviors.canJoinAllSpaces + hs.drawing.windowBehaviors.stationary + hs.drawing.windowBehaviors.ignoresCycle)
  seal:transparent(true); seal:shadow(false); seal:allowTextEntry(false)
  seal:url(URL .. "seal.html"); seal:show()
end

-- ---------- applying each setting to the live pieces
local function js(v, code) if v then pcall(function() v:evaluateJavaScript(code) end) end end
local function each(kind, code) for _, v in pairs((S.views or {})[kind] or {}) do js(v, code) end end
function M.applyPages()   -- the sky, balls and dock pages (also after every rebuild)
  each("sky", string.format("window.Shrine&&Shrine.cfg&&Shrine.cfg({ripples:%s,ff:%s,scene:%q});window.Shrine&&Shrine.setMotion&&Shrine.setMotion(%q);window.__noNames=%s",
    tostring(cfg.ripples), FF[cfg.fireflies + 1], SCENE[cfg.scene + 1], cfg.motion == 1 and "still" or "full", tostring(not cfg.ballNames)))
  each("dock", string.format("window.Shrine&&Shrine.cfg&&Shrine.cfg({sink:%d,names:%d});document.documentElement.style.zoom=%s", SINK[cfg.sinks + 1] - 150, NAMES[cfg.names + 1], DOCK_K[cfg.dockSize + 1]))
  S.dockK = DOCK_K[cfg.dockSize + 1]
  if S.skyPause then S.skyPaused = {}; S.skyPause() end
  if cfg.dockHide == false and S.dockKeepUp then S.dockKeepUp() end
  if S.chime then S.chime:volume(CHIME[cfg.chime + 1]) end
  if S.monitor and S.monitor.view then js(S.monitor.view, string.format("window.Mon&&Mon.limits&&Mon.limits(%d,%d)", WARM[cfg.warm + 1], HOT[cfg.hot + 1])) end
  if S.clock and S.clock.view then js(S.clock.view, "window.Clock&&Clock.showWx&&Clock.showWx(" .. tostring(cfg.weather) .. ")") end
end
-- the widgets: sizes and spots. keep = "clock" grows the clock round its centre keeping its top and restacks the
-- monitor under it (the Shadow's SwapFace); keep = "monitor" grows the monitor round its centre; nil = the stack.
function M.placeWidgets(keep)
  local c, m = M.stack()
  local cv, mv = S.clock and S.clock.view, S.monitor and S.monitor.view
  if keep and cv and mv then   -- both stay where they are; only the one that changed grows round its centre
    local oc, om = cv:frame(), M.monWidget(mv:frame())
    if keep == "clock" then c.x = oc.x + (oc.w - c.w) / 2; c.y = oc.y; m.x = c.x + (c.w - m.w) / 2; m.y = c.y + c.h + 12
    else c = oc; m.x = om.x + (om.w - m.w) / 2; m.y = om.y end
  end
  DRAG.put("clock", c); DRAG.put("monitor", M.monWindow(m))
  if S.clock and S.clock.place then S.clock.place() end
  if S.monitor and S.monitor.place then S.monitor.place() end
  M.placeSeal()
end

-- after a rebuild or a screen change: put each widget where it belongs (its saved spot or the stack), no new spots
function M.refresh()
  if S.clock and S.clock.place then S.clock.place() end
  if S.monitor and S.monitor.place then S.monitor.place() end
  M.placeSeal()
end
local ACTS = {
  balls = function() hs.settings.set("shrine.ballPos", {}); if S.sendBalls then S.sendBalls() end end,
  chime = function() if S.chime then S.chime:stop(); S.chime:volume(math.max(.15, CHIME[cfg.chime + 1])); S.chime:play(); hs.timer.doAfter(3, function() S.chime:volume(CHIME[cfg.chime + 1]) end) end end,
  fix = function() hs.urlevent.openURL("hammerspoon://fixscreens") end,
  reset = function() DRAG.reset("clock"); DRAG.reset("monitor"); DRAG.reset("seal"); M.placeWidgets(nil) end,
}
local function set(k, v)
  if k == "laptopDark" then if S.laptopSwitch then S.laptopSwitch(v and true or false) end; return end
  if DEFAULTS[k] == nil then return end
  cfg[k] = v; save()
  if k == "clockSize" then M.placeWidgets("clock")
  elseif k == "monSize" then M.placeWidgets("monitor")
  elseif k == "widgetScreen" then DRAG.reset("clock"); DRAG.reset("monitor"); DRAG.reset("seal"); M.placeWidgets(nil)
  elseif k == "temp" or k == "weather" then if S.clock and S.clock.refresh then S.clock.refresh() end end
  M.applyPages()
end

-- ---------- the panel
local function state()
  local o = {}; for k, v in pairs(cfg) do o[k] = v end
  o.laptopDark = hs.settings.get("shrine.laptopOff") ~= false
  return hs.json.encode(o)
end
function M.close()
  if panelTap then panelTap:stop(); panelTap = nil end
  if panel then local p = panel; panel = nil; p:hide(.12); hs.timer.doAfter(.2, function() p:delete() end) end
  if prevWin then pcall(function() prevWin:focus() end); prevWin = nil end
end
function M.open(page)
  if panel then js(panel, "window.Panel&&Panel.page(" .. string.format("%q", page or "") .. ")"); return end
  prevWin = hs.window.focusedWindow()
  local f = M.screen()
  panel = hs.webview.new({ x = f.x + f.w - 500, y = f.y + 200, w = 476, h = 560 }, { developerExtrasEnabled = false }, uc)
  panel:windowStyle({ "borderless" }); panel:level(hs.drawing.windowLevels.popUpMenu + 3)
  panel:behavior(hs.drawing.windowBehaviors.canJoinAllSpaces + hs.drawing.windowBehaviors.ignoresCycle + hs.drawing.windowBehaviors.fullScreenAuxiliary)
  panel:transparent(true); panel:shadow(false); panel:allowTextEntry(true)
  panel:url(URL .. "settings.html" .. (page and ("?page=" .. page) or "")); panel:alpha(0); panel:show()
  M.page = page
  -- a click anywhere outside it closes it (the seal's own click toggles it instead)
  panelTap = hs.eventtap.new({ hs.eventtap.event.types.leftMouseDown, hs.eventtap.event.types.rightMouseDown }, function(e)
    local p = e:location()
    local inside = function(v) local r = v and v:frame(); return r and p.x >= r.x and p.x < r.x + r.w and p.y >= r.y and p.y < r.y + r.h end
    if panel and not inside(panel) and not inside(seal) then hs.timer.doAfter(0, M.close) end
    return false end):start()
end
-- for checking from the console: M.set("monSize", 3), M.panel() for the open panel
function M.set(k, v) set(k, v) end
function M.panel() return panel end
function M.toggle(page) if panel then M.close() else M.open(page) end end

function M.start(s)
  S = s; load()
  uc = hs.webview.usercontent.new("shrine")
  uc:setCallback(function(msg)
    local m = msg.body or {}
    if m.cmd == "sealPress" then DRAG.press("seal", seal, function(moved) if not moved then M.toggle() end end)   -- a tap opens settings, a drag moves it
    elseif m.cmd == "panelReady" then js(panel, "Panel.state(" .. state() .. ")")
    elseif m.cmd == "panelSize" and panel and m.w then   -- the PC's spot: the right edge of the screen, centred top to bottom
      local f = M.screen(); local w, h = m.w, m.h
      panel:frame({ x = f.x + f.w - w - 8, y = f.y + math.max(72, (f.h - h) / 2), w = w, h = h })
      panel:alpha(1); panel:bringToFront(true); pcall(function() panel:hswindow():focus() end)
    elseif m.cmd == "set" and m.k then set(m.k, m.v); js(panel, "Panel.state(" .. state() .. ")")
    elseif m.cmd == "act" and ACTS[m.a] then ACTS[m.a]()
    elseif m.cmd == "close" then M.close() end
  end)
  -- once: the old spots were for the old sizes; start from the Shadow's stack
  if hs.settings.get("shrine.cfgV") ~= 1 then DRAG.reset("clock"); DRAG.reset("monitor"); hs.settings.set("shrine.cfgV", 1) end
  newSeal()
  hs.urlevent.bind("settings", function(_, p) M.toggle(p and p.page) end)
  S.settingsTimer = hs.timer.doAfter(3, function() M.applyPages(); M.placeSeal() end)
end
return M
