package tick

import (
	"image"
	"time"
)

// cell is the side of the squares motion looks at, in frame pixels.
const cell = 32

// motion tells what an action did to the screen from what moves on its own:
// an animation, a spinner, a clock, a video. Without this a screen with one
// small animation never stands still. The loop's lock guards it.
type motion struct {
	last  *image.RGBA
	cols  int
	times [][3]time.Time // per cell, its last changes, the newest first
	own   []bool         // cells that moved on their own before the last action
	at    time.Time      // the last change outside those cells
}

// A cell moves on its own when it changed three times in ownFor, and still did
// ownNow before the action. The cells around it count too: a spinner jumps
// between squares and pauses. Measured on 25/12/2026 with T3 in view, a screen
// nobody touched stood still 2% of the time with 1.5 s, 0.5 s and no cells
// around, and 70% with these.
const (
	ownFor = 3 * time.Second
	ownNow = 1500 * time.Millisecond
)

// see adds a frame and says whether it changed outside the cells that move on their own.
func (m *motion) see(img *image.RGBA, now time.Time) bool {
	old := m.last
	m.last = img
	if old == nil || old.Rect != img.Rect {
		m.cols = (img.Rect.Dx() + cell - 1) / cell
		n := m.cols * ((img.Rect.Dy() + cell - 1) / cell)
		m.times, m.own, m.at = make([][3]time.Time, n), make([]bool, n), now
		return true
	}
	n := 0
	for i, c := range m.diff(old, img) {
		if c == 0 {
			continue
		}
		m.times[i] = [3]time.Time{now, m.times[i][0], m.times[i][1]}
		if !m.own[i] {
			n += c
		}
	}
	if n < noise {
		return false
	}
	m.at = now
	return true
}

// act is called before the model's first action of a reply: what has kept
// moving until now does so on its own.
func (m *motion) act(now time.Time) {
	clear(m.own)
	for i, t := range m.times {
		if now.Sub(t[0]) >= ownNow || now.Sub(t[2]) >= ownFor {
			continue
		}
		for y := i/m.cols - 1; y <= i/m.cols+1; y++ {
			for x := max(i%m.cols-1, 0); x <= min(i%m.cols+1, m.cols-1); x++ {
				if j := y*m.cols + x; j >= 0 && j < len(m.own) {
					m.own[j] = true
				}
			}
		}
	}
}

// since is the share of the screen that differs from base, without the cells that move on their own.
func (m *motion) since(base *image.RGBA) float64 {
	if base == nil || m.last == nil || base == m.last || base.Rect != m.last.Rect {
		return 0
	}
	n := 0
	for i, c := range m.diff(base, m.last) {
		if !m.own[i] {
			n += c
		}
	}
	return float64(n) / float64(m.last.Rect.Dx()*m.last.Rect.Dy())
}

// diff counts the changed pixels of each cell, without the menu bar.
func (m *motion) diff(a, b *image.RGBA) []int {
	n := make([]int, len(m.times))
	w := b.Rect.Dx()
	for y := b.Rect.Dy()*4/100 + 1; y < b.Rect.Dy(); y++ {
		p, q, row := a.Pix[y*a.Stride:][:w*4], b.Pix[y*b.Stride:][:w*4], y/cell*m.cols
		for x := 0; x < w*4; x += 4 {
			if p[x] != q[x] || p[x+1] != q[x+1] || p[x+2] != q[x+2] {
				n[row+x/4/cell]++
			}
		}
	}
	return n
}
