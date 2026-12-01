// laptopdark: keeps the built-in screen black (gamma) with its backlight at 0 while this runs.
// Quit it (SIGTERM / SIGINT) and the gamma and backlight come back. macOS also restores gamma if it dies.
#include <ApplicationServices/ApplicationServices.h>
#include <dlfcn.h>
#include <signal.h>
#include <stdio.h>
#include <unistd.h>
typedef int (*GetB)(CGDirectDisplayID, float *);
typedef int (*SetB)(CGDirectDisplayID, float);
static CGDirectDisplayID builtin = 0; static float oldB = -1; static SetB setB = NULL;
static CGDirectDisplayID findBuiltin(void) {
  CGDirectDisplayID ids[16]; uint32_t n = 0; CGGetOnlineDisplayList(16, ids, &n);
  for (uint32_t i = 0; i < n; i++) if (CGDisplayIsBuiltin(ids[i])) return ids[i];
  return 0;
}
static void restore(int sig) {
  (void)sig;
  if (setB && builtin && oldB >= 0) setB(builtin, oldB);
  CGDisplayRestoreColorSyncSettings();
  _exit(0);
}
static void dark(void) {
  CGGammaValue z[2] = {0, 0};
  CGSetDisplayTransferByTable(builtin, 2, z, z, z);
  if (setB) setB(builtin, 0.0f);
}
int main(void) {
  builtin = findBuiltin();
  if (!builtin) { fprintf(stderr, "no built-in screen\n"); return 1; }
  void *ds = dlopen("/System/Library/PrivateFrameworks/DisplayServices.framework/DisplayServices", RTLD_LAZY);
  GetB getB = ds ? (GetB)dlsym(ds, "DisplayServicesGetBrightness") : NULL;
  setB = ds ? (SetB)dlsym(ds, "DisplayServicesSetBrightness") : NULL;
  if (getB) getB(builtin, &oldB);
  signal(SIGTERM, restore); signal(SIGINT, restore); signal(SIGHUP, restore);
  printf("builtin=%u oldBrightness=%.2f\n", builtin, oldB); fflush(stdout);
  pid_t parent = getppid();
  // re-applied every 5 s, in case macOS resets it (mirroring, wake); if Hammerspoon goes away, so does the dark
  for (;;) { if (getppid() != parent) restore(0); dark(); sleep(5); }
}
