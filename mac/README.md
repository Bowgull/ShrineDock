# shrinedock on the mac 🍂

the same idea as the windows shrinedock, rebuilt for my old macbook pro (2017, intel) as its own desktop layer. it runs in [hammerspoon](https://www.hammerspoon.org): lua for the brains, small web pages for everything you see. it keeps its own look: copper-brass rails in sections, ink-violet glass, a carnelian gem here and there, instead of the pc's bronze and cyan.

**what it does**
- a live sky on every screen, following the real sun where i live. click it and the water ripples. fireflies at night. it pauses itself when windows cover it, so it costs nothing while i work
- a top strip with the front app's menus, and a dock that rises from the bottom edge. both hide until the pointer pushes into the edge
- the mac's black menu bar never slides down (except in full-screen apps, where its buttons are needed)
- seven dragon ball folders round a dragon radar. drag a ball anywhere, right-click to put it back. the radar is a finder: search, preview, open, move, trash
- a pc monitor (cpu, memory, graphics, disk, network). gauges turn gold and red, the busiest app shows when one is red, and the frame runs hot only when macos is really slowing the mac to cool it
- a clock radio with today's weather and sunrise/sunset
- shrine settings, like the pc's: six pages (sky, clock, dock, sound, screens, widgets). sizes step small to xl
- every widget can be dragged anywhere and remembers its spot
- the laptop's own screen goes dark while monitors are plugged in, and the desktop heals itself when a screen is unplugged

**to run it**
1. install hammerspoon and give it accessibility access
2. copy everything in this folder into `~/.hammerspoon/`
3. run `./build.sh` once (builds the three small helpers)
4. add your own pictures: the sky in `shrine/www/art/`, seven balls in `shrine/www/balls/`, the exo 2 font in `shrine/www/fonts/` (none of these are in the repo)
5. optional: your own folder names in `shrine/local.lua` (see `shrine/config.lua`)

**built with** lua (hammerspoon), html/css/js in webviews, a little c for the helpers. mockups first, as always.
