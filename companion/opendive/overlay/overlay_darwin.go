package overlay

/*
#cgo CFLAGS: -x objective-c -fobjc-arc
#cgo LDFLAGS: -framework AppKit
#include <stdlib.h>
void od_overlay_init(const char *svg);
void od_overlay_use(unsigned display);
unsigned od_ink_window(void);
void od_ink_set(const char *shapes);
void od_hud(int what, double x, double y, const char *text);
void od_task(const char *text);
void od_hosted(int on, double stop_top);
void od_pass_click(double x, double y, int down);
*/
import "C"

import (
	"bytes"
	_ "embed"
	"encoding/json"
	"fmt"
	"net/http"
	"strings"
	"time"
	"unsafe"

	"github.com/Alezander9/OpenDive/input"
)

// New opens the overlay windows. The app's run loop must be running (tray.Run).
func New() *Overlay {
	cs := C.CString(MarkSVG)
	defer C.free(unsafe.Pointer(cs))
	C.od_overlay_init(cs)
	input.OnButton = func(x, y float64, down bool) {
		C.od_pass_click(C.double(x), C.double(y), C.int(map[bool]int{true: 1}[down]))
	}
	return &Overlay{}
}

// InkWindow is the window of the drawings, the one window of ours the capture keeps.
// Use puts the drawings and captions on display.
func (o *Overlay) Use(display uint32) { C.od_overlay_use(C.uint(display)) }

func (o *Overlay) InkWindow() uint32 { return uint32(C.od_ink_window()) }

// show hands every shape to the view, one record each, fields split by 0x1f:
// kind, numbers, angles, color, fill, width, label style, text, drawn at (Unix s).
func (o *Overlay) show() {
	var b strings.Builder
	nums := func(f []float64) string { return strings.Trim(fmt.Sprint(f), "[]") }
	for _, s := range o.shapes {
		fmt.Fprintf(&b, "%s\x1f%s\x1f%s\x1f%s\x1f%s\x1f%g\x1f%s\x1f%s\x1f%.3f\x1e", s.Kind, nums(s.N), nums(s.Angles),
			nums(s.Color[:]), nums(s.Fill[:]), s.Width, s.Style.Text, s.Text, float64(s.At.UnixMilli())/1000)
	}
	cs := C.CString(b.String())
	defer C.free(unsafe.Pointer(cs))
	C.od_ink_set(cs)
}

const (
	hudIntent = iota
	hudSay
	hudThinking
	hudStatus
	hudHeard
	hudStats
	hudHint
	hudTrouble
	hudWorking
)

// MarkSVG is the Mainplane mark (pkg/web/favicon.svg of the mainplane repo).
//
//go:embed mark.svg
var MarkSVG string

func hud(what int, x, y float64, text string) {
	cs := C.CString(text)
	defer C.free(unsafe.Pointer(cs))
	C.od_hud(C.int(what), C.double(x), C.double(y), cs)
}

// Intent shows where the pointer is about to act.
func (o *Overlay) Intent(x, y float64) { hud(hudIntent, x, y, "") }

// Say shows a caption to the user, centered under x,y, or at the bottom
// center when x is negative.
func (o *Overlay) Say(x, y float64, text string) { hud(hudSay, x, y, text) }

// Status is the state shown under the mark when no task runs, such as
// "Listening"; the mark breathes while the mic is live.
func (o *Overlay) Status(text string, live bool) {
	hud(hudStatus, map[bool]float64{true: 1}[live], 0, text)
}

// Working shows "Working" instead of the status.
func (o *Overlay) Working(on bool) { hud(hudWorking, map[bool]float64{true: 1}[on], 0, "") }

// Heard shows the utterance being heard, live.
func (o *Overlay) Heard(text string, final bool) {
	hud(hudHeard, map[bool]float64{true: 1}[final], 0, text)
}

// Stats shows the session's cost and the last request's latency over the mark.
func (o *Overlay) Stats(usd, ms float64) {
	hud(hudStats, 0, 0, fmt.Sprintf("%.1f giây", ms/1000))
}

// Trouble shows what is wrong, under the mark, until "" hides it.
func (o *Overlay) Trouble(text string) { o.trouble.Store(&text); hud(hudTrouble, 0, 0, text) }

// Hint shows how to start, under the mark; "" hides it.
func (o *Overlay) Hint(text string) { o.hint.Store(&text); hud(hudHint, 0, 0, text) }

// companion is T3 Companion, whose orb stands for the voice assistant.
const companion = "http://127.0.0.1:18990/hands"

// Host lets T3 Companion's orb show that a run is on, so the user sees one
// orb. While it does not answer, our own mark shows. stop is what the stop
// button calls while no task is open.
func (o *Overlay) Host(stop func()) {
	plainStop = stop
	c := &http.Client{Timeout: 400 * time.Millisecond}
	once := func() {
		on, top := o.host(c, companion)
		C.od_hosted(C.int(map[bool]int{true: 1}[on]), C.double(top))
	}
	once()
	go func() {
		for range time.Tick(500 * time.Millisecond) {
			once()
		}
	}()
}

var taskStop, plainStop func()

// Task shows the task with a stop button that calls stop; "" hides it.
func (o *Overlay) Task(text string, stop func()) {
	taskStop = stop
	cs := C.CString(text)
	defer C.free(unsafe.Pointer(cs))
	C.od_task(cs)
}

//export odTaskStop
func odTaskStop() {
	if taskStop != nil {
		go taskStop()
	} else if plainStop != nil {
		go plainStop()
	}
}

var markClick func(menu bool)

// OnMark calls f when the user clicks the Mainplane mark; menu is true for a
// right-click or ctrl+click.
func (o *Overlay) OnMark(f func(menu bool)) { markClick = f }

//export odMarkClick
func odMarkClick(menu C.int) {
	if markClick != nil {
		go markClick(menu != 0)
	}
}

// Thinking shows or hides the ring drawn while a reply streams.
func (o *Overlay) Thinking(on bool) { hud(hudThinking, map[bool]float64{true: 1}[on], 0, "") }

// host reports the run to T3 Companion and returns whether it answered, and
// where the stop button goes: 0 while T3 shows a stop of its own.
func (o *Overlay) host(c *http.Client, url string) (on bool, top float64) {
	caption := ""
	for _, p := range []*string{o.hint.Load(), o.trouble.Load()} {
		if p != nil && *p != "" {
			caption = *p
		}
	}
	b, _ := json.Marshal(map[string]any{"isActing": true, "caption": caption})
	r, err := http.NewRequest("POST", url, bytes.NewReader(b))
	if err != nil {
		return false, 0
	}
	r.Header.Set("x-t3-companion", "1")
	res, err := c.Do(r)
	if err != nil {
		return false, 0
	}
	defer res.Body.Close()
	var a struct {
		IsShown bool    `json:"isShown"`
		StopTop float64 `json:"stopTop"`
	}
	if res.StatusCode != 200 || json.NewDecoder(res.Body).Decode(&a) != nil {
		return false, 0
	}
	if !a.IsShown {
		return true, 0
	}
	return true, a.StopTop
}
