package tick

import (
	"fmt"
	"strings"
	"testing"

	"github.com/Alezander9/OpenDive/command"
	"github.com/Alezander9/OpenDive/guard"
)

// A run is reported done only when the model saw the screen after its last
// action, said it is done, and the user refused nothing.
func TestHowARunIsReported(t *testing.T) {
	// The real guard over a made-up screen with one button, "Gửi", that the user says no to.
	desk := &guard.Desk{
		Front: func() string { return "com.apple.TextEdit" },
		At:    func(float64, float64) string { return "com.apple.TextEdit" },
		Name:  func(float64, float64) string { return "Gửi" },
		Focus: func() guard.Focus { return guard.Focus{} },
		Ask:   func(string) bool { return false },
	}
	// Nothing reaches the real mouse or keys: "release" with nothing held does
	// nothing, and every other action stops here.
	safe := func(c command.Cmd, points [][2]float64) error {
		switch c.Verb {
		case "release", "wait":
			return nil
		case "ask", "finish", "fail":
			return desk.Check(c, points)
		case "click":
			if err := desk.Check(c, points); err != nil {
				return err
			}
		}
		return fmt.Errorf("a test does not act")
	}
	for _, c := range []struct {
		name     string
		replies  []string
		ok       bool
		text     string
		requests int
	}{
		{"done, seen on the next frame", []string{"release\n", "finish Đã mở.\n"}, true, "Đã mở.", 2},
		{"a question answered", []string{"finish Paris 12 độ.\n"}, true, "Paris 12 độ.", 1},
		{"failed", []string{"fail Em chưa mở được YouTube ạ.\n"}, false, "Em chưa mở được YouTube ạ.", 1},
		{"out of steps", []string{"wait 1\n"}, false, "Quá 5 bước mà chưa xong.", 5},
		{"refused at the button", []string{"click 5,5\n", "finish Đã gửi.\n"}, false, "anh không đồng ý", 2},
		{"refused at the model's own question", []string{"ask Gửi?\n", "finish Đã gửi.\n"}, false, "anh không đồng ý", 2},
		{"not seen, then cannot tell", []string{"release\nfinish Đã bấm.\n", "fail Em chưa thấy gì đổi ạ.\n"}, false, "Em chưa thấy gì đổi ạ.", 2},
		{"not seen, then checked", []string{"release\nfinish Đã bấm.\n", "finish Trang đã mở.\n"}, true, "Trang đã mở.", 2},
	} {
		t.Run(c.name, func(t *testing.T) {
			bodies, ok, text := runWith(t, 5, func(l *Loop) { l.Env.Guard = safe }, func() error { return nil }, c.replies...)
			if ok != c.ok || !strings.Contains(text, c.text) || len(bodies) != c.requests {
				t.Errorf("done %v %q after %d requests, want done %v %q after %d", ok, text, len(bodies), c.ok, c.text, c.requests)
			}
		})
	}
}

func TestTheModelIsToldHowToSayItFailed(t *testing.T) {
	if !strings.Contains(command.Prompt(1024, 576, 0), "\nfail TEXT") {
		t.Error("without a command for failure every end of a run reads as done")
	}
}
