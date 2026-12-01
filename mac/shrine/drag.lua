-- Widgets you can drag anywhere, like ShrineDock's on the PC (WidgetKeeper): grab a widget and it follows the
-- pointer; let go and its spot is remembered (hs.settings "shrine.widgets"), per screen, as an offset from that
-- screen's corner, so it comes back in the same place after a restart or a screen change.
-- The page posts {cmd = "<name>Press"} on mousedown; the host follows the pointer only from then until mouse-up.
local D = {}
local T = hs.eventtap.event.types
local taps = {}

local function screens() return hs.screen.allScreens() end
local function screenAt(p)
  for _, s in ipairs(screens()) do local f = s:fullFrame(); if p.x >= f.x and p.x < f.x + f.w and p.y >= f.y and p.y < f.y + f.h then return s, f end end
end
-- where a widget lives: saved spot if its screen is still there and it fits, else the default
function D.frame(name, w, h, default)
  local all = hs.settings.get("shrine.widgets") or {}
  local s = all[name]
  if s then
    for _, sc in ipairs(screens()) do
      if (sc:name() or "") == s.screen then local f = sc:fullFrame()
        local x = math.max(f.x, math.min(f.x + f.w - w, f.x + s.dx)); local y = math.max(f.y, math.min(f.y + f.h - h, f.y + s.dy))
        return { x = x, y = y, w = w, h = h } end
    end
  end
  return default
end
local function save(name, fr)
  local sc, f = screenAt({ x = fr.x + 20, y = fr.y + 20 }); if not sc then return end
  local all = hs.settings.get("shrine.widgets") or {}
  all[name] = { screen = sc:name() or "", dx = math.floor(fr.x - f.x), dy = math.floor(fr.y - f.y) }
  hs.settings.set("shrine.widgets", all)
end
D.put = save   -- settings: a size change or the stack sets a widget's spot
function D.reset(name) local all = hs.settings.get("shrine.widgets") or {}; all[name] = nil; hs.settings.set("shrine.widgets", all) end
-- follow the pointer from a press until mouse-up; a move of under 5 px is a click, not a drag
function D.press(name, view, onDone)
  if not view or taps[name] then return end
  local c = hs.settings.get("shrine.cfg"); if c and c.lock then if onDone then onDone(false) end; return end   -- settings: Lock in place
  local start, f0, moved = hs.mouse.absolutePosition(), view:frame(), false
  taps[name] = hs.eventtap.new({ T.leftMouseDragged, T.leftMouseUp }, function(e)
    if e:getType() == T.leftMouseUp then
      local t = taps[name]; taps[name] = nil; if t then t:stop() end
      if moved then save(name, view:frame()) end
      if onDone then onDone(moved) end
      return false
    end
    local p = e:location(); local dx, dy = p.x - start.x, p.y - start.y
    if not moved and math.abs(dx) + math.abs(dy) < 5 then return false end
    moved = true; view:topLeft({ x = f0.x + dx, y = f0.y + dy })
    return false
  end):start()
end
return D
