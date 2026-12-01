#!/bin/sh
# Builds ShrineDockMac's three small helpers from source (needs Apple's Command Line Tools: xcode-select --install).
#   laptopdark  holds the built-in screen black while monitors are plugged in (Settings > Screens)
#   unmirror    clears display mirroring (used by "Fix them now")
#   topguard    optional: keeps the pointer off the top rows so the Mac's menu bar never slides down
# It also writes topguard's LaunchAgent with your home folder filled in; installing that is up to you.
set -e
cd "$(dirname "$0")/shrine"
for h in laptopdark unmirror topguard; do
  clang -O2 -Wall -o "$h/$h" "$h/$h.c" -framework ApplicationServices
  echo "built $h/$h"
done
sed "s|__HOME__|$HOME|g" topguard/local.shrine.topguard.plist.in > topguard/local.shrine.topguard.plist
echo "wrote topguard/local.shrine.topguard.plist"
