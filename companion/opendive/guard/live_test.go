package guard

import (
	"os"
	"strconv"
	"strings"
	"testing"
	"time"
)

// OPENDIVE_POINTS="X,Y=WORDS;..." reads the real screen at those points and clicks nothing.
func TestLiveNames(t *testing.T) {
	if os.Getenv("OPENDIVE_POINTS") == "" {
		t.Skip("reads the screen")
	}
	d := Mac()
	for _, p := range strings.Split(os.Getenv("OPENDIVE_POINTS"), ";") {
		at, want, _ := strings.Cut(p, "=")
		xs, ys, _ := strings.Cut(at, ",")
		x, _ := strconv.ParseFloat(xs, 64)
		y, _ := strconv.ParseFloat(ys, 64)
		start := time.Now()
		got := d.Name(x, y)
		t.Logf("%s: %q in %v, risky %v", at, got, time.Since(start), Risky(got))
		if got != want {
			t.Errorf("%s: want %q", at, want)
		}
	}
}
