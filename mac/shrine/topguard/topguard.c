// topguard: keeps the pointer off the top 3 rows of every display, so macOS never reveals its auto-hidden menu bar.
// Same idea as the open-source fkmenu: an event tap at the HID level (before WindowServer places the cursor)
// rewrites the location of any pointer move that would reach the reveal rows. Runs on its own, independent of
// Hammerspoon; if macOS ever switches the tap off (timeout / user input) it is switched straight back on.
// ShrineDockMac's strip still opens: Hammerspoon sees the pointer resting on row 3 and slides the strip in.
#include <ApplicationServices/ApplicationServices.h>
#include <stdio.h>
#include <unistd.h>
#define GUARD 3.0
static CFMachPortRef tap;
static CGRect disp[16];
static uint32_t nd;
static void refresh(void) {
  CGDirectDisplayID ids[16];
  if (CGGetActiveDisplayList(16, ids, &nd) != kCGErrorSuccess) nd = 0;
  for (uint32_t i = 0; i < nd; i++) disp[i] = CGDisplayBounds(ids[i]);
}
static void recfg(CGDirectDisplayID d, CGDisplayChangeSummaryFlags f, void *u) {
  if (!(f & kCGDisplayBeginConfigurationFlag)) refresh();
}
static CGEventRef cb(CGEventTapProxy p, CGEventType t, CGEventRef e, void *u) {
  if (t == kCGEventTapDisabledByTimeout || t == kCGEventTapDisabledByUserInput) { CGEventTapEnable(tap, true); return e; }
  CGPoint pt = CGEventGetLocation(e);
  for (uint32_t i = 0; i < nd; i++) {
    CGRect r = disp[i];
    if (pt.x >= r.origin.x && pt.x < r.origin.x + r.size.width && pt.y < r.origin.y + GUARD && pt.y > r.origin.y - 2) {
      pt.y = r.origin.y + GUARD;
      CGEventSetLocation(e, pt);
      break;
    }
  }
  return e;
}
int main(void) {
  // ask for Accessibility once (macOS shows its own prompt); without it the tap can't be made
  const void *k[] = { kAXTrustedCheckOptionPrompt }, *v[] = { kCFBooleanTrue };
  CFDictionaryRef opt = CFDictionaryCreate(NULL, k, v, 1, &kCFTypeDictionaryKeyCallBacks, &kCFTypeDictionaryValueCallBacks);
  AXIsProcessTrustedWithOptions(opt);
  refresh();
  CGDisplayRegisterReconfigurationCallback(recfg, NULL);
  CGEventMask m = CGEventMaskBit(kCGEventMouseMoved) | CGEventMaskBit(kCGEventLeftMouseDragged) |
                  CGEventMaskBit(kCGEventRightMouseDragged) | CGEventMaskBit(kCGEventOtherMouseDragged);
  tap = CGEventTapCreate(kCGHIDEventTap, kCGHeadInsertEventTap, kCGEventTapOptionDefault, m, cb, NULL);
  if (!tap) { fprintf(stderr, "topguard: no event tap yet (Accessibility not granted); retrying later\n"); sleep(15); return 1; }
  CFRunLoopSourceRef src = CFMachPortCreateRunLoopSource(NULL, tap, 0);
  CFRunLoopAddSource(CFRunLoopGetCurrent(), src, kCFRunLoopCommonModes);
  CGEventTapEnable(tap, true);
  fprintf(stderr, "topguard: on, %u displays\n", nd);
  CFRunLoopRun();
  return 0;
}
