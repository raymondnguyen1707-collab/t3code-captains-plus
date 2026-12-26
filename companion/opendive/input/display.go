package input

import (
	"slices"
	"strings"
)

// Display is one screen, in the points that the pointer and the windows use.
type Display struct {
	ID         uint32
	X, Y, W, H float64
}

func (d Display) main() bool { return d.X == 0 && d.Y == 0 }

func (d Display) has(x, y float64) bool { return x >= d.X && x < d.X+d.W && y >= d.Y && y < d.Y+d.H }

// Pick chooses the screen for a request: the one it names ("màn dọc"), else
// the one with the pointer at cx,cy.
func Pick(request string, ds []Display, cx, cy float64) Display {
	at := max(0, slices.IndexFunc(ds, func(d Display) bool { return d.has(cx, cy) }))
	said := " " + strings.Join(strings.FieldsFunc(strings.ToLower(request), func(r rune) bool { return strings.ContainsRune(" \t\n.,;:!?\"'", r) }), " ") + " "
	names := func(words ...string) bool {
		return slices.ContainsFunc(words, func(w string) bool {
			return strings.Contains(said, " màn "+w+" ") || strings.Contains(said, " màn hình "+w+" ")
		})
	}
	var want func(int, Display) bool
	switch {
	case names("dọc"):
		want = func(_ int, d Display) bool { return d.H > d.W }
	case names("ngang"):
		want = func(_ int, d Display) bool { return d.W >= d.H }
	case names("chính"):
		want = func(_ int, d Display) bool { return d.main() }
	case names("phụ"):
		want = func(_ int, d Display) bool { return !d.main() }
	case names("kia", "bên kia", "còn lại"):
		want = func(i int, _ Display) bool { return i != at }
	default:
		return ds[at]
	}
	if want(at, ds[at]) { // the pointer settles which of several
		return ds[at]
	}
	for i, d := range ds {
		if want(i, d) {
			return d
		}
	}
	return ds[at]
}
