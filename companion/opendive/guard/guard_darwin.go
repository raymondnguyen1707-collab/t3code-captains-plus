package guard

/*
#cgo CFLAGS: -x objective-c -fobjc-arc
#cgo LDFLAGS: -framework AppKit -framework ApplicationServices -framework Vision -framework ScreenCaptureKit
#include <stdlib.h>
char *od_front(void);
char *od_at(double x, double y);
int od_ask(const char *text);
char *od_name(double x, double y);
char *od_read(double x, double y);
char *od_focus(void);
int od_inert(double x, double y);
*/
import "C"

import (
	"strings"
	"unsafe"

	"github.com/Alezander9/OpenDive/input"
)

// Mac is the desk of this Mac.
func Mac() *Desk {
	str := func(c *C.char) string { defer C.free(unsafe.Pointer(c)); return C.GoString(c) }
	return &Desk{
		Front: func() string { return str(C.od_front()) },
		At:    func(x, y float64) string { return str(C.od_at(C.double(x), C.double(y))) },
		Ask: func(text string) bool {
			cs := C.CString(text)
			defer C.free(unsafe.Pointer(cs))
			return C.od_ask(cs) != 0
		},
		Name: func(x, y float64) string {
			if s := str(C.od_name(C.double(x), C.double(y))); s != "" {
				return s
			}
			return str(C.od_read(C.double(x), C.double(y)))
		},
		Focus: func() Focus {
			f := append(strings.Split(str(C.od_focus()), "\x1f"), "", "", "", "", "")
			return Focus{f[0], f[1], f[2], f[3], f[4]}
		},
		Inert: func(x, y float64) bool { return C.od_inert(C.double(x), C.double(y)) != 0 },
		Pos:   input.Pos,
		Held:  input.Held,
	}
}
