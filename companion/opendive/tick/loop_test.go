package tick

import (
	"context"
	"fmt"
	"image"
	"io"
	"net/http"
	"net/http/httptest"
	"strings"
	"testing"
	"time"

	"github.com/Alezander9/OpenDive/capture"
	"github.com/Alezander9/OpenDive/command"
	"github.com/Alezander9/OpenDive/log"
	"github.com/Alezander9/OpenDive/model"
	"github.com/Alezander9/OpenDive/overlay"
)

// run plays replies to a loop whose guard refuses every line it is asked
// about, so nothing reaches the real mouse. It returns the requests and the result.
func run(t *testing.T, most int, blind bool, replies ...string) (bodies []string, ok bool, text string) {
	t.Helper()
	return runUser(t, most, blind, nil, replies...)
}

// runUser is run with the user's own events, sent while each reply is awaited.
func runUser(t *testing.T, most int, blind bool, user []string, replies ...string) (bodies []string, ok bool, text string) {
	t.Helper()
	return play(t, most, blind, user, func(*Loop) {}, func() error { return fmt.Errorf("refused") }, replies...)
}

func runWith(t *testing.T, most int, made func(*Loop), guard func() error, replies ...string) (bodies []string, ok bool, text string) {
	t.Helper()
	return play(t, most, false, nil, made, guard, replies...)
}

func play(t *testing.T, most int, blind bool, user []string, made func(*Loop), guard func() error, replies ...string) (bodies []string, ok bool, text string) {
	t.Helper()
	var l *Loop
	srv := httptest.NewServer(http.HandlerFunc(func(w http.ResponseWriter, r *http.Request) {
		b, _ := io.ReadAll(r.Body)
		bodies = append(bodies, string(b))
		reply := replies[min(len(bodies), len(replies))-1]
		for _, k := range user {
			l.User(k)
		}
		w.Header().Set("Content-Type", "text/event-stream")
		for _, e := range []string{
			`{"type":"message_start","message":{"usage":{"input_tokens":1,"output_tokens":1}}}`,
			`{"type":"content_block_start","index":0,"content_block":{"type":"text","text":""}}`,
			fmt.Sprintf(`{"type":"content_block_delta","index":0,"delta":{"type":"text_delta","text":%q}}`, reply),
			`{"type":"content_block_stop","index":0}`,
			`{"type":"message_delta","delta":{"stop_reason":"end_turn"},"usage":{"output_tokens":1}}`,
			`{"type":"message_stop"}`,
		} {
			typ := strings.Split(e, `"`)[3]
			fmt.Fprintf(w, "event: %s\ndata: %s\n\n", typ, e)
		}
		fmt.Fprint(w, "data: [DONE]\n\n") // as 9router does
	}))
	defer srv.Close()
	log.NoFrames = true
	lg, err := log.Open(t.TempDir(), map[string]any{})
	if err != nil {
		t.Fatal(err)
	}
	src := model.Gateway(srv.URL, "claude-test", func() string { return "k" })
	env := &command.Env{Scale: 1, Overlay: &overlay.Overlay{}, Ask: func(string) bool { return false },
		Guard: func(c command.Cmd, _ [][2]float64) error {
			if c.Verb == "ask" || c.Verb == "finish" || c.Verb == "fail" {
				return nil
			}
			return guard()
		}}
	ctx, cancel := context.WithCancel(context.Background())
	defer cancel()
	l = New(model.New(src, src.Preset.Params, src.Preset.Cost, "p"), lg, env, func(bool) {}, func(tr *model.Trouble) {
		if tr != nil && ctx.Err() == nil { // the end of the test cancels a request in flight
			t.Error(tr)
		}
	})
	l.Period, l.Settle, l.Most, l.Blind = 20*time.Millisecond, 10*time.Millisecond, most, func() bool { return blind }
	made(l)
	done := make(chan struct{})
	l.Finish = func(o bool, s string) {
		if text == "" {
			ok, text = o, s
			close(done)
		}
	}
	for i := range 5 {
		img := image.NewRGBA(image.Rect(0, 0, 100, 100))
		for j := range img.Pix {
			img.Pix[j] = byte(i * 40)
		}
		l.Frame(capture.Frame{At: time.Now(), Img: img})
	}
	l.Typed("mở trang")
	go l.Run(ctx)
	select {
	case <-done:
	case <-time.After(10 * time.Second):
		t.Fatal("no end")
	}
	return
}

func TestRun(t *testing.T) {
	bodies, ok, text := run(t, 9, false, "click 5,5\n", "ask Gửi?\n", "finish Xong rồi.\n")
	if ok || !strings.HasSuffix(text, "Xong rồi.") { // he answered no, so the run is not done
		t.Fatal(ok, text)
	}
	if !strings.Contains(bodies[0], "typed: mở trang") || strings.Count(bodies[0], "image/jpeg") != 1 {
		t.Error("the first request wants the words and only the newest frame")
	}
	if !strings.Contains(bodies[1], "error: click 5,5: refused") || !strings.Contains(bodies[2], "user answered no: Gửi?") {
		t.Error("the model must hear of the refusal and the answer")
	}
}

func TestBlindSendsNoFrame(t *testing.T) {
	bodies, _, _ := run(t, 9, true, "finish x\n")
	if strings.Contains(bodies[0], "image/jpeg") {
		t.Error("a private app is in front")
	}
}

func TestMostRequests(t *testing.T) {
	if bodies, ok, _ := run(t, 3, false, "click 5,5\n"); ok || len(bodies) != 3 {
		t.Error(ok, len(bodies))
	}
}

// Seen on 25/12/2026: the user clicked and scrolled during a slow request, the
// right answer was skipped twice and the run never ended.
func TestFinishSurvivesTheUsersInput(t *testing.T) {
	bodies, ok, text := runUser(t, 5, false, []string{"click", "scroll", "key"}, "finish Đang mở T3.\n")
	if !ok || text != "Đang mở T3." || len(bodies) != 1 {
		t.Error(ok, text, len(bodies))
	}
}

func TestFinishAfterASkippedLineIsSkipped(t *testing.T) {
	bodies, ok, _ := runUser(t, 2, false, []string{"click"}, "click 5,5\nfinish Đã bấm.\n")
	if ok || len(bodies) != 2 {
		t.Error("finish must not report a click that never ran", ok, len(bodies))
	}
}

func TestEscapeTwiceStops(t *testing.T) {
	if _, ok, text := runUser(t, 5, false, []string{"escape", "escape"}, "finish Xong.\n"); ok || text != "Anh đã bấm dừng." {
		t.Error(ok, text)
	}
}

func TestThePointerIsATakeover(t *testing.T) {
	bodies, ok, _ := runUser(t, 2, false, []string{"move"}, "click 5,5\nfinish Đã bấm.\n")
	if ok || len(bodies) != 2 || !strings.Contains(bodies[1], "user input (move)") {
		t.Error("the user's hand on the mouse must cancel the click", ok, len(bodies))
	}
}

func TestANoIsHeardThoughTheAnswerWasAClick(t *testing.T) {
	var l *Loop
	refuse := func() error { l.User("click"); return fmt.Errorf("%w: the user said no", command.ErrRefused) }
	bodies, _, _ := runWith(t, 9, func(x *Loop) { l = x }, refuse, "click 5,5\n", "finish Em chưa gửi.\n")
	if len(bodies) != 2 || !strings.Contains(bodies[1], "the user said no") {
		t.Error(len(bodies))
	}
}
