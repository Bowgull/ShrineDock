-- Hammerspoon: runs Shrine on the Mac. To go back to normal, quit Hammerspoon from its menu bar icon.
hs.autoLaunch(true)
hs.menuIcon(true)
hs.consoleOnTop(false)
hs.console.maxOutputHistory(300)
hs.logger.defaultLogLevel = "error"
hs.window.filter.setLogLevel("nothing")
require("hs.ipc")
local ok, err = xpcall(function() shrine = require("shrine") end, debug.traceback)
local f = io.open(os.getenv("HOME") .. "/.hammerspoon/shrine-status.log", "w")
f:write(ok and ("ok " .. os.date() .. " accessibility=" .. tostring(hs.accessibilityState())) or ("ERROR " .. tostring(err))); f:close()
