-- ShrineDockMac settings that belong to one person, kept out of the code.
-- The defaults below are neutral. Your own values go in shrine/local.lua (never committed; see .gitignore),
-- which returns a table with any of these keys, e.g.  return { balls = { "Screenshots", "Projects", ... } }
local C = {
  -- the seven Dragon Ball folders, one-star first: each is ~/Dragon Balls/<n> <name>
  balls = { "Screenshots", "Projects", "Work", "Paperwork", "Notes", "Pictures", "Handoffs" },
}
local ok, mine = pcall(require, "shrine.local")
if ok and type(mine) == "table" then for k, v in pairs(mine) do C[k] = v end end
return C
