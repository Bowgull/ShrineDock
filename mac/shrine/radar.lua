-- Dragon Radar Finder, the host side (sheet 20: mac-look/20-dragon-radar-finder.html).
-- The icon in the middle of the seven Dragon Balls is drawn by balls.js; its click calls S.openRadar, which opens
-- the window (www/radar.html, its own bridge named "radar"). Closing the window frees its memory.
-- Every slow thing runs as an hs.task (mdfind, qlmanage, mv, osascript), so Hammerspoon never waits.
-- Trash goes to the Trash (macOS's own trashItemAtURL), never a permanent delete.
-- Wire-up in shrine.lua, just before `return S`:   S.radar = require("shrine.radar"); S.radar.start(S)

local M = {}
local json = hs.json
local HOME = os.getenv("HOME")
local DB = HOME .. "/Dragon Balls"
local BALLS = require("shrine.config").balls
local CACHE = HOME .. "/Library/Caches/shrine-radar"
local THUMBS, QLTMP = CACHE .. "/thumbs", CACHE .. "/ql"
local URL = "http://127.0.0.1:8771/radar.html"
local W, H = 1240, 720                      -- the window, centred on the Sansui
local ICX, ICY = 930, 550                   -- the icon in the ring (balls.js .db.radar), where the window grows from
local SCAN_DIRS = { DB, HOME .. "/Desktop", HOME .. "/Documents", HOME .. "/Downloads" }
local MAX_SIGNALS, MAX_RESULTS, MAX_LIST = 96, 200, 400
local HIDE_FREE = 300                        -- a hidden window is closed (memory freed) after 5 minutes
local DEFAULTS = { theme = "green", style = "classic", anim = true, sound = true, chrome = true, view = "radar", count = 64 }

local S, view, uc, hideT, dragTap
local settings = {}

-- ---------- small helpers
local function loadSettings()
  local s = hs.settings.get("shrine.radar") or {}
  for k, v in pairs(DEFAULTS) do if s[k] == nil then settings[k] = v else settings[k] = s[k] end end
end
local function enc(t) local s = json.encode(t) or "null"; s = s:gsub("\226\128\168", "\\u2028"):gsub("\226\128\169", "\\u2029"); return s end
local function js(code) if view then pcall(function() view:evaluateJavaScript(code) end) end end
local function reply(id, data) if M.sink then return M.sink(id, data) end js("window.Radar&&Radar.reply(" .. (tonumber(id) or 0) .. "," .. enc({ v = data }) .. ".v)") end
local function push(kind, data) if M.sink then return M.sink("push:" .. kind, data) end js("window.Radar&&Radar.push(" .. enc({ k = kind, v = data }) .. ")") end
local function midnight() local t = os.date("*t"); t.hour, t.min, t.sec = 0, 0, 0; return os.time(t) end
local function exists(p) return hs.fs.attributes(p) ~= nil end
local function sansuiFrame()
  if S and S.frames and S.frames.sansui then return S.frames.sansui end
  if S and S.sansuiFrame then return S.sansuiFrame end
  for _, s in ipairs(hs.screen.allScreens()) do local n = (s:name() or ""):upper(); if n:find("G24") or n:find("SANSUI") then return s:fullFrame() end end
  return hs.screen.primaryScreen():fullFrame()
end

-- tasks: one per key; a newer one replaces (and silences) an older one with the same key
local gen, running = {}, {}
local function run(key, exe, args, done, cap)
  if key and running[key] then pcall(function() running[key]:terminate() end) end
  if key then gen[key] = (gen[key] or 0) + 1 end
  local my, buf, size = key and gen[key], {}, 0
  local t
  t = hs.task.new(exe, function(code, out, err)
    if key and running[key] == t then running[key] = nil end
    if key and my ~= gen[key] then return end
    if done then done(code, table.concat(buf) .. (out or ""), err or "") end
  end, function(task, out, err)
    if out and out ~= "" then buf[#buf + 1] = out; size = size + #out end
    if cap and size > cap then task:terminate(); return false end
    return true
  end, args)
  if key then running[key] = t end
  if not t:start() and done then done(-1, "", "could not start " .. exe) end
  return t
end

-- ---------- what kind of thing is it (Spotlight's content type tree first, the name as fallback)
local EXT = {}
for k, list in pairs({
  img = "jpg jpeg png gif heic heif webp tif tiff bmp svg psd ico raw cr2 nef",
  mov = "mov mp4 m4v mkv avi webm mpg",
  mus = "mp3 m4a wav aif aiff flac aac ogg",
  pdf = "pdf", md = "md markdown",
  zip = "zip gz tgz bz2 xz rar 7z tar dmg pkg",
  doc = "txt rtf rtfd doc docx pages xls xlsx csv numbers key ppt pptx html htm json lua js ts py swift css xml yml yaml log sh",
  app = "app" }) do
  for e in list:gmatch("%S+") do EXT[e] = k end
end
local GROUP = { folder = "folder", doc = "doc", pdf = "doc", md = "doc", img = "img", mov = "mov", mus = "mus", zip = "other", app = "other", other = "other" }
local function extKind(p, dir)
  local e = (p:match("%.([%w]+)/?$") or ""):lower()
  if dir then if e == "" or not EXT[e] then return "folder" end end
  return EXT[e] or "other"
end
local function treeKind(tree, p, dir)
  local has = {}; for _, u in ipairs(tree or {}) do has[u] = true end
  if has["com.apple.application"] or has["com.apple.application-bundle"] then return "app" end
  if has["public.folder"] then return "folder" end
  if has["com.adobe.pdf"] then return "pdf" end
  if has["net.daringfireball.markdown"] then return "md" end
  if has["public.image"] then return "img" end
  if has["public.movie"] or has["public.video"] then return "mov" end
  if has["public.audio"] then return "mus" end
  if has["public.archive"] or has["com.apple.disk-image"] then return "zip" end
  if has["public.text"] or has["public.composite-content"] or has["public.presentation"] or has["public.spreadsheet"] then return "doc" end
  return extKind(p, dir)
end

local function skip(p) return p:find("/%.") or p:find("/Library/") or p:find("/node_modules/") or p:find("%.app/") or p:find("%.photoslibrary/") end

local today0 = midnight()
local function item(p, k)
  local a = hs.fs.attributes(p); if not a then return nil end
  local dir = a.mode == "directory"
  k = k or extKind(p, dir)
  return { p = p, n = p:match("([^/]+)/?$") or p, k = k, g = GROUP[k] or "other", sz = dir and 0 or (a.size or 0),
    m = math.floor(a.modification or 0), c = math.floor(a.creation or a.change or 0), new = (a.creation or 0) >= today0 }
end

-- `mdfind -attr kMDItemContentTypeTree` prints "path   kMDItemContentTypeTree = (" then one type per line, then ")"
local function parseMd(out)
  local list, cur = {}, nil
  for line in out:gmatch("[^\n]+") do
    local p, rest = line:match("^(/.-)   kMDItemContentTypeTree = (.*)$")
    if p then cur = { p = p, tree = {}, open = rest:match("^%(%s*$") ~= nil }; list[#list + 1] = cur
    elseif cur and cur.open then
      if line:match("^%s*%)") then cur.open = false
      else local u = line:match('^%s*"?([^",%s]+)"?,?%s*$'); if u then cur.tree[#cur.tree + 1] = u end end
    end
  end
  return list
end

-- ---------- the commands the page can ask for
local C = {}

function C.hello(m)
  local balls = {}
  for i, n in ipairs(BALLS) do balls[i] = { n = n, p = DB .. "/" .. i .. " " .. n } end
  reply(m.id, { settings = settings, balls = balls, home = HOME, db = DB, scan = SCAN_DIRS })
end

-- the radar overview: what changed or was opened in the last 30 days in the Dragon Balls and the home folders
function C.scan(m)
  local t0 = hs.timer.secondsSinceEpoch()
  local args = {}
  for _, d in ipairs(SCAN_DIRS) do if exists(d) then args[#args + 1] = "-onlyin"; args[#args + 1] = d end end
  for _, a in ipairs({ "-attr", "kMDItemContentTypeTree", "(kMDItemFSContentChangeDate >= $time.today(-30)) || (kMDItemLastUsedDate >= $time.today(-30))" }) do args[#args + 1] = a end
  run("scan", "/usr/bin/mdfind", args, function(code, out)
    today0 = midnight()
    local all, seen = {}, {}
    for _, d in ipairs(SCAN_DIRS) do seen[d] = true end
    for i, n in ipairs(BALLS) do seen[DB .. "/" .. i .. " " .. n] = true end
    for _, r in ipairs(parseMd(out)) do
      if not seen[r.p] and not skip(r.p) then
        seen[r.p] = true
        local it = item(r.p, treeKind(r.tree, r.p, false)); if it then all[#all + 1] = it end
      end
    end
    table.sort(all, function(a, b) return a.m > b.m end)
    local cap = math.min(tonumber(settings.count) or 64, MAX_SIGNALS)
    local out2, new = {}, 0
    for _, it in ipairs(all) do if it.new then new = new + 1 end; if #out2 < cap then out2[#out2 + 1] = it end end
    reply(m.id, { items = out2, total = #all, new = new, secs = hs.timer.secondsSinceEpoch() - t0 })
  end, 2000000)
end

-- search by name with Spotlight; the whole Mac from the overview, else inside the folder you zoomed into
function C.search(m)
  local q = tostring(m.q or ""):gsub('[%c"\\*]', ""):gsub("^%s+", ""):gsub("%s+$", ""):sub(1, 64)
  if #q < 1 then return reply(m.id, { items = {}, total = 0, secs = 0 }) end
  local t0 = hs.timer.secondsSinceEpoch()
  local args = {}
  if m.dir and m.dir ~= "" and exists(m.dir) then args = { "-onlyin", m.dir } end
  for _, a in ipairs({ "-attr", "kMDItemContentTypeTree", 'kMDItemDisplayName == "*' .. q .. '*"cd' }) do args[#args + 1] = a end
  run("search", "/usr/bin/mdfind", args, function(code, out)
    local all, lq = {}, q:lower()
    for _, r in ipairs(parseMd(out)) do
      if not skip(r.p) then local it = item(r.p, treeKind(r.tree, r.p, false)); if it then
        local ln = it.n:lower(); it.score = (ln == lq and 0) or (ln:sub(1, #lq) == lq and 1) or 2; all[#all + 1] = it end end
      if #all >= MAX_RESULTS * 3 then break end
    end
    table.sort(all, function(a, b) if a.score ~= b.score then return a.score < b.score end return a.m > b.m end)
    local out2 = {}; for i = 1, math.min(#all, MAX_RESULTS) do out2[i] = all[i] end
    reply(m.id, { items = out2, total = #all, secs = hs.timer.secondsSinceEpoch() - t0 })
  end, 3000000)
end

-- a folder's own contents (the Finder view, and the radar zoomed into a folder)
function C.list(m)
  local dir = tostring(m.dir or DB)
  if not exists(dir) then return reply(m.id, { err = "That folder is gone.", items = {} }) end
  run("list", "/usr/bin/find", { dir, "-mindepth", "1", "-maxdepth", "1", "-not", "-name", ".*" }, function(code, out)
    today0 = midnight()
    local items = {}
    for p in out:gmatch("[^\n]+") do
      if #items >= MAX_LIST then break end
      local it = item(p); if it then items[#items + 1] = it end
    end
    reply(m.id, { dir = dir, items = items })
  end, 2000000)
end

-- details for the preview card: Spotlight's kind name, pixel size, length; item count for a folder
function C.info(m)
  local p = tostring(m.p or ""); local a = hs.fs.attributes(p)
  if not a then return reply(m.id, { err = "gone" }) end
  local count
  if a.mode == "directory" then
    count = 0; local ok, iter, d = pcall(hs.fs.dir, p)
    if ok and iter then for f in iter, d do if f:sub(1, 1) ~= "." then count = count + 1; if count >= 9999 then break end end end end
  end
  run("info", "/usr/bin/mdls", { "-raw", "-name", "kMDItemKind", "-name", "kMDItemPixelWidth", "-name", "kMDItemPixelHeight", "-name", "kMDItemDurationSeconds", p }, function(code, out)
    local v = {}; for s in (out .. "\0"):gmatch("([^%z]*)%z") do v[#v + 1] = (s ~= "(null)" and s ~= "") and s or nil end
    reply(m.id, { p = p, kind = v[1], w = tonumber(v[2] or ""), h = tonumber(v[3] or ""), dur = tonumber(v[4] or ""), count = count, c = a.creation, m = a.modification, sz = a.size })
  end)
end

-- thumbnails: qlmanage -t, a few files per run, one run at a time, cached by path + date + size
local thumbQ, thumbBusy, sent = {}, false, {}
local function thumbKey(p) local a = hs.fs.attributes(p); if not a then return nil end return hs.hash.MD5(p .. "|" .. (a.modification or 0) .. "|" .. (a.size or 0)) end
local function sendThumb(p, file)
  local f = io.open(file, "rb"); if not f then return end
  local data = f:read("a"); f:close()
  if data and #data > 0 then push("thumb", { p = p, url = "data:image/png;base64," .. hs.base64.encode(data) }) end
end
local function pumpThumbs()
  if thumbBusy or #thumbQ == 0 or not (view or M.sink) then return end
  local batch, names, args = {}, {}, { "-t", "-s", "384", "-o", QLTMP }
  while #thumbQ > 0 and #batch < 8 do
    local j = table.remove(thumbQ, 1); local base = j.p:match("([^/]+)$")
    if not names[base] then names[base] = true; batch[#batch + 1] = j; args[#args + 1] = j.p
    else table.insert(thumbQ, j); break end
  end
  thumbBusy = true
  run(nil, "/usr/bin/qlmanage", args, function()
    thumbBusy = false
    for _, j in ipairs(batch) do
      local made = QLTMP .. "/" .. j.p:match("([^/]+)$") .. ".png"
      if exists(made) then os.rename(made, THUMBS .. "/" .. j.key .. ".png"); sendThumb(j.p, THUMBS .. "/" .. j.key .. ".png")
      else push("thumb", { p = j.p, none = true }) end
    end
    pumpThumbs()
  end)
end
function C.thumbs(m)
  for _, p in ipairs(m.paths or {}) do
    local key = thumbKey(p)
    if key then
      local file = THUMBS .. "/" .. key .. ".png"
      if exists(file) then sendThumb(p, file) else thumbQ[#thumbQ + 1] = { p = p, key = key } end
    end
  end
  pumpThumbs()
end

-- ---------- actions on a file
local qlTask
function C.ql(m)
  if qlTask and qlTask:isRunning() then qlTask:terminate() end
  if not exists(m.p or "") then return end
  qlTask = hs.task.new("/usr/bin/qlmanage", nil, { "-p", m.p }); qlTask:start()
  hs.timer.doAfter(.6, function() local a = hs.application.get("qlmanage"); if a then a:activate() end end)
end
function C.open(m) if exists(m.p or "") then run(nil, "/usr/bin/open", { m.p }) end end
function C.reveal(m) if exists(m.p or "") then run(nil, "/usr/bin/open", { "-R", m.p }) end end

local function mv(id, src, dst)
  if not exists(src) then return reply(id, { err = "It isn't there any more." }) end
  if exists(dst) then return reply(id, { err = "Something there already has that name." }) end
  run(nil, "/bin/mv", { "-n", src, dst }, function(code, out, err)
    if exists(dst) and not exists(src) then reply(id, { ok = true, p = dst, n = dst:match("([^/]+)$") })
    else reply(id, { err = (err ~= "" and err or "It didn't move.") }) end
  end)
end
function C.rename(m)
  local src, name = tostring(m.p or ""), tostring(m.name or ""):gsub("^%s+", ""):gsub("%s+$", "")
  if name == "" or name:find("/") or name:find(":") or name == "." or name == ".." then return reply(m.id, { err = "That name won't work." }) end
  mv(m.id, src, src:match("^(.*)/[^/]+$") .. "/" .. name)
end
function C.move(m)
  local src = tostring(m.p or ""); local i = tonumber(m.ball)
  local dir = i and BALLS[i] and (DB .. "/" .. i .. " " .. BALLS[i]) or tostring(m.dir or "")
  if dir == "" then return reply(m.id, { err = "Where to?" }) end
  hs.fs.mkdir(DB); hs.fs.mkdir(dir)
  if src:match("^(.*)/[^/]+$") == dir then return reply(m.id, { err = "It's already there." }) end
  mv(m.id, src, dir .. "/" .. src:match("([^/]+)$"))
end
-- Trash only, never a permanent delete. The move to the Trash is done by macOS's own file manager
-- (NSFileManager trashItemAtURL, from a tiny JavaScript-for-Automation line): no Finder remote control,
-- so there is no permission prompt and nothing can hang waiting for one.
local JXA_TRASH = 'function run(a){ObjC.import("Foundation");var o=Ref();var ok=$.NSFileManager.defaultManager.trashItemAtURLResultingItemURLError($.NSURL.fileURLWithPath(a[0]),o,null);return ok?"ok":"fail"}'
function C.trash(m)
  local p = tostring(m.p or "")
  if not exists(p) then return reply(m.id, { err = "It isn't there any more." }) end
  local t = run(nil, "/usr/bin/osascript", { "-l", "JavaScript", "-e", JXA_TRASH, p }, function(code, out, err)
    if not exists(p) then reply(m.id, { ok = true }) else reply(m.id, { err = "It didn't go to the Trash." }) end
  end)
  hs.timer.doAfter(15, function() if t and t:isRunning() then t:terminate() end end)
end
local SHARE_NAMES = { ["com.apple.share.Mail.compose"] = "Mail", ["com.apple.share.Messages.window"] = "Messages", ["com.apple.share.AirDrop.send"] = "AirDrop",
  ["com.apple.Notes.SharingExtension"] = "Notes", ["com.apple.reminders.sharingextension"] = "Reminders" }
function C.shareTypes(m)
  local ok, types = pcall(hs.sharing.shareTypesFor, { hs.sharing.fileURL(m.p) })
  local out = {}
  for _, t in ipairs(ok and types or {}) do out[#out + 1] = { id = t, n = SHARE_NAMES[t] or t:match("([^%.]+)$") } end
  reply(m.id, { types = out })
end
function C.share(m)
  local ok, err = pcall(function() hs.sharing.newShare(m.type):shareItems({ hs.sharing.fileURL(m.p) }) end)
  reply(m.id, { ok = ok, err = (not ok) and tostring(err) or nil })
end
function C.free(m)
  run("free", "/bin/df", { "-k", HOME }, function(code, out)
    local avail = out:match("\n%S+%s+%d+%s+%d+%s+(%d+)")
    reply(m.id, { free = avail and tonumber(avail) * 1024 or nil })
  end)
end

-- ---------- settings, window
function C.settings(m)
  for k, v in pairs(m.settings or {}) do if DEFAULTS[k] ~= nil then settings[k] = v end end
  hs.settings.set("shrine.radar", settings)
end

function C.drag()
  if dragTap or not view then return end
  local p0, f0 = hs.mouse.absolutePosition(), view:frame()
  local T = hs.eventtap.event.types
  dragTap = hs.eventtap.new({ T.leftMouseDragged, T.leftMouseUp }, function(e)
    if not view then dragTap:stop(); dragTap = nil; return false end
    local p = hs.mouse.absolutePosition()
    view:topLeft({ x = f0.x + p.x - p0.x, y = f0.y + p.y - p0.y })
    if e:getType() == T.leftMouseUp then dragTap:stop(); dragTap = nil end
    return false
  end):start()
end
function C.close() M.close() end
function C.hide() M.hide() end

-- ---------- the window
function M.close()
  if hideT then hideT:stop(); hideT = nil end
  if dragTap then dragTap:stop(); dragTap = nil end
  if qlTask and qlTask:isRunning() then qlTask:terminate() end
  for k, t in pairs(running) do pcall(function() t:terminate() end); running[k] = nil end
  thumbQ = {}
  if view then local v = view; view = nil; v:delete() end
end
function M.hide()
  if not view then return end
  view:hide()
  if hideT then hideT:stop() end
  hideT = hs.timer.doAfter(HIDE_FREE, M.close)
end
function M.open()
  if hideT then hideT:stop(); hideT = nil end
  if view then view:show(); view:bringToFront(true); local w = view:hswindow(); if w then w:focus() end; js("window.Radar&&Radar.shown()"); return end
  local f = sansuiFrame()
  local fr = { x = f.x + math.floor((f.w - W) / 2), y = f.y + math.floor((f.h - H) / 2), w = W, h = H }
  local fx, fy = f.x + ICX - fr.x, f.y + ICY - fr.y
  view = hs.webview.new(fr, { developerExtrasEnabled = false }, uc)
  view:windowStyle({ "borderless" })
  view:level(hs.drawing.windowLevels.normal)
  view:transparent(true)
  view:allowTextEntry(true)
  view:shadow(true)
  view:closeOnEscape(false)
  view:url(URL .. "?from=" .. math.floor(fx) .. "," .. math.floor(fy))
  view:show()
  view:bringToFront(true)
  hs.timer.doAfter(.25, function() if view then local w = view:hswindow(); if w then w:focus() end end end)
end
function M.toggle() if view and view:isVisible() then M.hide() else M.open() end end

-- ---------- start (called once by shrine.lua)
function M.start(shared)
  S = shared or {}
  loadSettings()
  hs.fs.mkdir(CACHE); hs.fs.mkdir(THUMBS); hs.fs.mkdir(QLTMP)
  uc = hs.webview.usercontent.new("radar")
  uc:setCallback(function(msg)
    local m = msg.body; if type(m) ~= "table" or type(m.cmd) ~= "string" then return end
    local f = C[m.cmd]; if f then local ok, err = pcall(f, m); if not ok then reply(m.id, { err = tostring(err) }) end end
  end)
  -- the icon in the ring is drawn by balls.js on the sky; a click there posts {cmd:"radar"} and shrine.lua calls this
  S.openRadar = M.open
  M.started = true
  return M
end

function M.stop()
  M.close()
  if S and S.openRadar == M.open then S.openRadar = nil end
  M.started = false
end
function M._eval(code) if view then view:evaluateJavaScript(code, function(r) M._last = r end) end end
-- for testing from the hs command line: radar.cmd({cmd="list", dir=...}, function(reply) end)
M._C = C
M.settings = settings
return M
