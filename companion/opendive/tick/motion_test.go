package tick

import (
	"context"
	"fmt"
	"image"
	"io"
	"net/http"
	"net/http/httptest"
	"strings"
	"sync"
	"testing"
	"time"

	"github.com/Alezander9/OpenDive/capture"
	"github.com/Alezander9/OpenDive/command"
	"github.com/Alezander9/OpenDive/log"
	"github.com/Alezander9/OpenDive/model"
	"github.com/Alezander9/OpenDive/overlay"
)

func init() { log.NoFrames = true }

// screen is a drawn screen that sends ten frames a second, with a small animation that never stops.
type screen struct {
	mu   sync.Mutex
	page byte
}

func (s *screen) show(page byte) { s.mu.Lock(); s.page = page; s.mu.Unlock() }

func (s *screen) frame(n int) *image.RGBA {
	s.mu.Lock()
	defer s.mu.Unlock()
	img := image.NewRGBA(image.Rect(0, 0, 640, 400))
	for i := range img.Pix {
		img.Pix[i] = s.page
	}
	for y := 200; y < 220; y++ {
		for x := 300; x < 320; x++ {
			img.Pix[y*img.Stride+x*4] = byte(n * 50)
		}
	}
	return img
}

type ask struct {
	body string
	at   time.Time
}

// live runs a loop on s. on is called as each request comes and returns its
// reply and how long the model thinks; act is called for each click.
func live(t *testing.T, s *screen, act func(), on func(n int, l *Loop) (string, time.Duration)) (asks []ask, logged string) {
	t.Helper()
	t.Parallel()
	var l *Loop
	var mu sync.Mutex
	srv := httptest.NewServer(http.HandlerFunc(func(w http.ResponseWriter, r *http.Request) {
		b, _ := io.ReadAll(r.Body)
		mu.Lock()
		asks = append(asks, ask{string(b), time.Now()})
		n := len(asks)
		mu.Unlock()
		reply, thinks := on(n, l)
		select {
		case <-time.After(thinks):
		case <-r.Context().Done():
			return
		}
		w.Header().Set("Content-Type", "text/event-stream")
		fmt.Fprintf(w, "event: message_start\ndata: {\"type\":\"message_start\",\"message\":{\"usage\":{\"input_tokens\":1,\"output_tokens\":1}}}\n\n"+
			"event: content_block_start\ndata: {\"type\":\"content_block_start\",\"index\":0,\"content_block\":{\"type\":\"text\",\"text\":\"\"}}\n\n"+
			"event: content_block_delta\ndata: {\"type\":\"content_block_delta\",\"index\":0,\"delta\":{\"type\":\"text_delta\",\"text\":%q}}\n\n"+
			"event: content_block_stop\ndata: {\"type\":\"content_block_stop\",\"index\":0}\n\n"+
			"event: message_delta\ndata: {\"type\":\"message_delta\",\"delta\":{\"stop_reason\":\"end_turn\"},\"usage\":{\"output_tokens\":1}}\n\n"+
			"event: message_stop\ndata: {\"type\":\"message_stop\"}\n\n", reply)
	}))
	defer srv.Close()
	lg, err := log.Open(t.TempDir(), map[string]any{})
	if err != nil {
		t.Fatal(err)
	}
	src := model.Gateway(srv.URL, "claude-test", func() string { return "k" })
	env := &command.Env{Scale: 1, Overlay: &overlay.Overlay{}, Ask: func(string) bool { return true },
		Guard: func(c command.Cmd, _ [][2]float64) error {
			if c.Verb == "click" {
				act()
				return fmt.Errorf("drawn") // the real mouse stays where it is
			}
			return nil
		}}
	ctx, cancel := context.WithCancel(context.Background())
	defer cancel()
	l = New(model.New(src, src.Preset.Params, src.Preset.Cost, "p"), lg, env, func(bool) {}, func(tr *model.Trouble) {
		if tr != nil && ctx.Err() == nil {
			t.Error(tr)
		}
	})
	l.Period, l.Settle, l.Most, l.Blind = 50*time.Millisecond, 2*time.Second, 9, func() bool { return false }
	done := make(chan struct{})
	var once sync.Once
	l.Finish = func(bool, string) { once.Do(func() { close(done) }) }
	go func() {
		for n := 0; ctx.Err() == nil; n++ {
			l.Frame(capture.Frame{At: time.Now(), Img: s.frame(n)})
			time.Sleep(100 * time.Millisecond)
		}
	}()
	l.Typed("mở trang")
	go l.Run(ctx)
	select {
	case <-done:
	case <-time.After(15 * time.Second):
		t.Fatal("no end")
	}
	mu.Lock()
	defer mu.Unlock()
	return asks, lg.Path
}

// Seen in every run of 25/12/2026: something small always moved, so each step
// waited its full time for a screen that never stood still.
func TestAnAnimationDoesNotHoldUpTheNextStep(t *testing.T) {
	s := &screen{page: 10}
	var acted time.Time
	asks, _ := live(t, s, func() { acted = time.Now(); s.show(90) }, func(n int, _ *Loop) (string, time.Duration) {
		return []string{"click 5,5\n", "finish Xong.\n"}[min(n, 2)-1], 1700 * time.Millisecond
	})
	if len(asks) != 2 {
		t.Fatal(len(asks))
	}
	if d := asks[1].at.Sub(acted); d < quiet || d > 700*time.Millisecond {
		t.Error("the next request came after", d)
	}
}

func TestWaitIsForARealChange(t *testing.T) {
	s := &screen{page: 10}
	var changed time.Time
	asks, _ := live(t, s, func() {
		time.AfterFunc(600*time.Millisecond, func() { changed = time.Now(); s.show(90) })
	}, func(n int, _ *Loop) (string, time.Duration) {
		return []string{"click 5,5\nwait 3000\n", "finish Xong.\n"}[min(n, 2)-1], 1700 * time.Millisecond
	})
	if len(asks) != 2 || asks[1].at.Before(changed) {
		t.Error("the animation ended the wait", len(asks))
	}
}

func TestAScreenThatChangesUnderTheModelIsAskedAgain(t *testing.T) {
	s := &screen{page: 10}
	clicks := 0
	asks, _ := live(t, s, func() { clicks++ }, func(n int, _ *Loop) (string, time.Duration) {
		if n == 1 {
			time.AfterFunc(300*time.Millisecond, func() { s.show(90) })
			return "click 5,5\n", 3 * time.Second
		}
		return "finish Xong.\n", 0
	})
	if len(asks) != 2 || clicks != 0 {
		t.Fatal("the answer to the old screen must not run", len(asks), clicks)
	}
	if strings.Count(asks[1].body, "typed: mở trang") != 1 || strings.Count(asks[1].body, "image/jpeg") != 1 {
		t.Error("asked again, the request holds the words and one frame, once")
	}
}

func TestWhatTheUserAddsIsHeardBeforeTheAnswer(t *testing.T) {
	s := &screen{page: 10}
	clicks := 0
	asks, _ := live(t, s, func() { clicks++ }, func(n int, l *Loop) (string, time.Duration) {
		if n == 1 {
			time.AfterFunc(200*time.Millisecond, func() { l.Typed("à không, trang kia") })
			return "click 5,5\n", 3 * time.Second
		}
		return "finish Xong.\n", 0
	})
	if len(asks) != 2 || clicks != 0 || !strings.Contains(asks[1].body, "trang kia") {
		t.Error(len(asks), clicks)
	}
}

func TestAScreenThatNeverRestsIsNotAskedForEver(t *testing.T) {
	s := &screen{page: 10}
	asks, _ := live(t, s, func() {}, func(n int, _ *Loop) (string, time.Duration) {
		time.AfterFunc(100*time.Millisecond, func() { s.show(byte(n * 60)) })
		return "finish Xong.\n", 900 * time.Millisecond
	})
	if len(asks) != 1+retries {
		t.Error(len(asks))
	}
}

// Seen on 25/12/2026: the spinners in T3's sidebar jump between squares and
// pause, so no square changed often enough and every step waited its full time.
func TestASpinnerThatJumpsMovesOnItsOwn(t *testing.T) {
	var m motion
	at := time.Now()
	draw := func(spot int, page byte) *image.RGBA {
		img := image.NewRGBA(image.Rect(0, 0, 640, 400))
		for y := 200; y < 400; y++ {
			for x := 400; x < 640; x++ {
				img.Pix[y*img.Stride+x*4] = page
			}
		}
		for y := 104; y < 114; y++ {
			for x := range 10 {
				img.Pix[y*img.Stride+(40+spot*32+x)*4] = 200
			}
		}
		return img
	}
	n := 0
	turn := func(page byte) bool { // five squares in turn, each still for a second at a time
		at, n = at.Add(250*time.Millisecond), n+1
		return m.see(draw(n%5, page), at)
	}
	for range 12 {
		turn(0)
	}
	m.act(at)
	for range 6 {
		if turn(0) {
			t.Fatal("the spinner counted as an answer of the screen")
		}
	}
	if !turn(90) {
		t.Error("a real change next to it did not count")
	}
}
