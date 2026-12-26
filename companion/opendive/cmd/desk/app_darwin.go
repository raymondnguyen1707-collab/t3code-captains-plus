package main

/*
#cgo CFLAGS: -x objective-c -fobjc-arc
#cgo LDFLAGS: -framework AppKit -framework ApplicationServices
void od_app_run(void);
int od_allowed(void);
*/
import "C"

import (
	"os"
	"runtime"
	"strings"
	"syscall"
)

func init() { runtime.LockOSThread() } // AppKit runs on the main thread

// runApp runs f beside the app's main loop, with no Dock icon. It does not return.
func runApp(f func()) {
	go f()
	C.od_app_run()
}

// permissions names the macOS permissions that are missing and makes macOS ask for them.
func permissions() string {
	n, out := int(C.od_allowed()), []string{}
	if n&1 == 0 {
		out = append(out, "Screen Recording")
	}
	if n&2 == 0 {
		out = append(out, "Accessibility")
	}
	return strings.Join(out, " và ")
}

func redirect(f *os.File) { syscall.Dup2(int(f.Fd()), 2) }
