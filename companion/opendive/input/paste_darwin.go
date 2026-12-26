package input

/*
#cgo CFLAGS: -x objective-c -fobjc-arc
#cgo LDFLAGS: -framework AppKit
#include <stdlib.h>
void *od_clip_put(const char *text);
void od_clip_back(void *old);
*/
import "C"

import (
	"time"
	"unsafe"
)

// Paste enters text through the clipboard and puts the old clipboard back.
// Typed characters pass through a Vietnamese input method such as OpenKey,
// which changes them.
func Paste(text string) {
	cs := C.CString(text)
	defer C.free(unsafe.Pointer(cs))
	old := C.od_clip_put(cs)
	time.Sleep(50 * time.Millisecond)
	Key("cmd", true)
	Key("v", true)
	Key("v", false)
	Key("cmd", false)
	time.Sleep(400 * time.Millisecond) // the app reads the clipboard after the key
	C.od_clip_back(old)
}
