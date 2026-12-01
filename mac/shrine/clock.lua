-- The radio clock, host side (sheet 14/24, satin cream). The page keeps its own time (one wake a minute).
-- Weather: the same source and place as ShrineDock's clock on the PC (ClockWindow.cs): Open-Meteo, no account,
-- Toronto (43.65, -79.38), every 30 minutes. Today's sunrise and sunset come with it and set the day/night colours
-- of the clock and the monitor. No weather is fetched while the main screen is covered (the sky's pause rule).
-- Wire-up in shrine.lua, just before `return S`:   S.clock = require("shrine.clock"); S.clock.start(S)

local M = {}
local json = hs.json
local URL = "http://127.0.0.1:8771/clock.html"
local WX = "https://api.open-meteo.com/v1/forecast?latitude=43.65&longitude=-79.38&current=temperature_2m,weather_code"
  .. "&daily=sunrise,sunset,temperature_2m_max,temperature_2m_min&timezone=America%2FToronto&forecast_days=1"
local CW, CH, RIGHT, TOP = 758, 214, 46, 96
local DRAG = require("shrine.drag")
local S, view, uc, wxT, last, retryT
local fetch

local function js(code) if view then pcall(function() view:evaluateJavaScript(code) end) end end
local function screenFrame() return (S and S.frames and S.frames.sansui) or hs.screen.primaryScreen():fullFrame() end
-- size and home from settings (sheet 28): Small..XL, the Shadow's stack; the page is drawn at 758 x 214 and zoomed
local function SET() return S and S.settings end
local function frame()
  local st = SET(); if not st then local f = screenFrame(); return DRAG.frame("clock", CW, CH, { x = f.x + f.w - RIGHT - CW, y = f.y + TOP, w = CW, h = CH }) end
  local c = st.stack(); return DRAG.frame("clock", c.w, c.h, c)
end
local function zoom() if view then local w = SET() and SET().clockW() or CW; pcall(function() view:evaluateJavaScript("document.documentElement.style.zoom=" .. (w / CW)) end) end end
local function hours(iso) local h, m = (iso or ""):match("T(%d+):(%d+)"); return h and (tonumber(h) + tonumber(m) / 60) or nil end

local function send()
  if not last then return end
  local o = last
  if SET() and SET().get("temp") == 1 then local F = function(c) return c and math.floor(c * 9 / 5 + 32 + .5) end; o = { t = F(last.t), hi = F(last.hi), lo = F(last.lo), rise = last.rise, set = last.set, code = last.code } end
  js("window.Clock&&Clock.weather(" .. json.encode(o) .. ")")
  js("window.Clock&&Clock.showWx&&Clock.showWx(" .. tostring(not SET() or SET().get("weather") ~= false) .. ")")
end
local function noWx()   -- no real reading yet: hide the temperature row rather than show placeholder numbers
  if not last then js("window.Clock&&Clock.showWx&&Clock.showWx(false)") end
  if S and S.monitor and S.monitor.view and last.rise then
    pcall(function() S.monitor.view:evaluateJavaScript(string.format("window.Mon&&Mon.sun&&Mon.sun(%.3f,%.3f)", last.rise, last.set)) end)
  end
end
function fetch()
  hs.http.asyncGet(WX, nil, function(code, body)
    -- a failed answer (1 Dec: "The service is overloaded") keeps the last real reading and tries again in 5 minutes
    local ok, j = pcall(json.decode, body or "")
    if code ~= 200 or not ok or not j or not j.current then
      if retryT then retryT:stop() end; retryT = hs.timer.doAfter(300, fetch); return end
    local d = j.daily or {}
    last = { t = math.floor((j.current.temperature_2m or 0) + .5), code = j.current.weather_code,
      hi = d.temperature_2m_max and math.floor(d.temperature_2m_max[1] + .5), lo = d.temperature_2m_min and math.floor(d.temperature_2m_min[1] + .5),
      rise = d.sunrise and hours(d.sunrise[1]), set = d.sunset and hours(d.sunset[1]) }
    hs.settings.set("shrine.wx", { at = os.time(), w = last })
    send()
  end)
end

function M.place() if view then view:frame(frame()); zoom() end end
function M.refresh() send() end
function M.start(s)
  S = s
  uc = hs.webview.usercontent.new("shrine")
  uc:setCallback(function(msg)
    local m = msg.body or {}
    if m.cmd == "clockReady" then zoom(); send(); noWx()
    elseif m.cmd == "settings" then if S.settings then S.settings.open("Clock") end
    elseif m.cmd == "clockPress" then DRAG.press("clock", view) end
  end)
  view = hs.webview.new(frame(), { developerExtrasEnabled = false }, uc)
  view:windowStyle({ "borderless", "nonactivating" })
  view:level(hs.drawing.windowLevels.desktop + 2)   -- above the sky, below every window
  view:behavior(hs.drawing.windowBehaviors.canJoinAllSpaces + hs.drawing.windowBehaviors.stationary + hs.drawing.windowBehaviors.ignoresCycle)
  view:transparent(true); view:shadow(false); view:allowTextEntry(false)
  view:url(URL); view:show()
  -- the last real reading (under 6 h old) until a new one comes; never the page's made-up placeholder numbers
  local saved = hs.settings.get("shrine.wx"); if saved and saved.w and os.time() - (saved.at or 0) < 6 * 3600 then last = saved.w end
  fetch()
  wxT = hs.timer.doEvery(30 * 60, function() if not (S.skyPaused and S.skyPaused.sansui) and not (SET() and SET().get("weather") == false) then fetch() end end)
  M.view = view
end
return M
