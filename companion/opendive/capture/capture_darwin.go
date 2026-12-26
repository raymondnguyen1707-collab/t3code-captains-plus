package capture

/*
#cgo CFLAGS: -x objective-c -fobjc-arc
#cgo LDFLAGS: -framework ScreenCaptureKit -framework CoreGraphics -framework CoreMedia -framework CoreVideo -framework Foundation
const char *od_capture_start(unsigned int display, int width, int fps, unsigned int keep, const char *hidden);
#include <stdlib.h>
*/
import "C"

import (
	"errors"
	"image"
	"time"
	"unsafe"
)

// Start captures display at width pixels with ScreenCaptureKit, at
// most fps frames a second, and calls f from its own goroutine for each
// changed frame. The windows of this process are left out, except window keep
// (the overlay's drawings, which the model should see); 0 keeps none.
func Start(display uint32, width, fps int, keep uint32, hidden string, f func(Frame)) error {
	onFrame = f
	cs := C.CString(hidden)
	defer C.free(unsafe.Pointer(cs))
	if e := C.od_capture_start(C.uint(display), C.int(width), C.int(fps), C.uint(keep), cs); e != nil {
		return errors.New(C.GoString(e))
	}
	return nil
}

//export odFrame
func odFrame(base unsafe.Pointer, w, h, stride C.int, rects *C.int, n C.int) {
	at := time.Now()
	img := toRGBA(unsafe.Slice((*byte)(base), int(h*stride)), int(w), int(h), int(stride))
	r := unsafe.Slice((*C.int)(rects), int(n)*4)
	dirty := make([]image.Rectangle, n)
	for i := range dirty {
		dirty[i] = image.Rect(int(r[4*i]), int(r[4*i+1]), int(r[4*i+2]), int(r[4*i+3])).Intersect(img.Rect)
	}
	onFrame(Frame{At: at, Img: img, Dirty: dirty})
}
