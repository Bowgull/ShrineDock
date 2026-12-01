#include <ApplicationServices/ApplicationServices.h>
#include <stdio.h>
int main(void){
  CGDirectDisplayID ids[16]; uint32_t n=0; CGGetOnlineDisplayList(16, ids, &n);
  for(uint32_t i=0;i<n;i++) printf("id=%u builtin=%d mirrorOf=%u active=%d\n", ids[i], CGDisplayIsBuiltin(ids[i]), CGDisplayMirrorsDisplay(ids[i]), CGDisplayIsActive(ids[i]));
  CGDisplayConfigRef c; CGBeginDisplayConfiguration(&c);
  for(uint32_t i=0;i<n;i++) if(CGDisplayMirrorsDisplay(ids[i])) CGConfigureDisplayMirrorOfDisplay(c, ids[i], kCGNullDirectDisplay);
  CGError e=CGCompleteDisplayConfiguration(c, kCGConfigurePermanently); printf("done err=%d\n", e);
  return 0;
}
