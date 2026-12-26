package guard

import (
	"strings"
	"testing"

	"github.com/Alezander9/OpenDive/command"
)

func TestCheck(t *testing.T) {
	const safari, lark, term, t3 = "com.apple.Safari", "com.larksuite.larkApp", "com.apple.Terminal", "com.t3tools.t3code"
	for _, c := range []struct {
		line, front, at string
		yes, ok         bool
	}{
		{"click 10,10", safari, safari, false, true},
		{"click 10,10", t3, safari, false, true}, // another window than the front one
		{"click 10,10", safari, lark, false, false},
		{"drag 1,1 2,2", safari, term, false, false},
		{"text rm -rf x", term, safari, false, false},
		{"text xin chào", safari, lark, false, true},
		{"press return", t3, safari, false, false},
		{"press cmd+delete", safari, safari, false, false},
		{"press cmd+delete", safari, safari, true, true},
		{"press delete", safari, safari, false, true},
		{"open Safari", term, term, false, true},
	} {
		d := &Desk{Name: func(x, y float64) string { return "Mở" }, Focus: func() Focus { return Focus{} }, Front: func() string { return c.front }, At: func(x, y float64) string { return c.at }, Ask: func(string) bool { return c.yes }}
		cmd, err := command.Parse(c.line)
		if err != nil {
			t.Fatal(err)
		}
		if err := d.Check(cmd, [][2]float64{{10, 10}}); (err == nil) != c.ok {
			t.Errorf("%q in front %s at %s: %v", c.line, c.front, c.at, err)
		}
	}
	if !(&Desk{Front: func() string { return "com.vng.zalo" }}).Blind() || (&Desk{Front: func() string { return safari }}).Blind() {
		t.Error("blind")
	}
}

func TestRisky(t *testing.T) {
	for name, want := range map[string]bool{
		"Gửi": true, "Send": true, "Xoá": true, "Đăng bài": true, "Đăng nhập": false, "Đang gửi thư": true, "Đang mở": false,
		"Thanh toán ngay": true, "Posts": false, "Trash": true, "Tìm kiếm": false, "Delete…": true, "": false,
		"How to send money abroad without paying any fees at all": false, "Place order (2)": true,
	} {
		if Risky(name) != want {
			t.Errorf("%q: want %v", name, want)
		}
	}
}

// The lock holds whatever the model writes: it is asked at the press, and no is no.
func TestTheUserIsAsked(t *testing.T) {
	const web, editor = "com.citrolabs.ego.lite", "com.apple.TextEdit"
	chat, find := Focus{Address: "https://claude.ai/chat"}, Focus{Address: "https://www.google.com/"}
	for _, c := range []struct {
		lines, front, name string
		focus              Focus
		asks               int
	}{
		{"click 1,1", web, "Gửi", chat, 1},
		{"click 1,1", web, "Tin mới", chat, 0},
		{"click 1,1", web, "", chat, 0},
		{"text hi|click 1,1", web, "", chat, 1}, // a paper plane
		{"text hi|click 1,1", web, "", find, 0},
		{"text hi|press return", web, "", chat, 1},
		{"text hi|press enter", web, "", Focus{Address: "https://mail.google.com/"}, 1},
		{"text hi|press return", web, "", find, 0},
		{"text hi|press return", web, "", Focus{Role: "AXTextField"}, 0}, // the address bar
		{"text hi|press shift+return", web, "", chat, 0},
		{"text hi|press return", editor, "", Focus{Role: "AXTextArea"}, 0},
		{"press cmd+return", editor, "", Focus{}, 1},
		{"press return", editor, "", Focus{Default: "Delete"}, 1},
		{"press space", editor, "", Focus{Role: "AXButton", Name: "Xóa"}, 1},
		{"hold mouse", web, "Mua ngay", chat, 1},
		{"hold return", editor, "", Focus{Default: "Send"}, 1},
		{"drag 1,1 2,2", editor, "Trash", Focus{}, 1},
		{"press cmd+backspace", editor, "", Focus{}, 1},
	} {
		for _, yes := range []bool{false, true} {
			asked := 0
			d := &Desk{Front: func() string { return c.front }, At: func(x, y float64) string { return c.front },
				Ask: func(string) bool { asked++; return yes }, Name: func(x, y float64) string { return c.name },
				Focus: func() Focus { return c.focus }, Pos: func() (x, y float64) { return 1, 1 }}
			var err error
			for _, line := range strings.Split(c.lines, "|") {
				cmd, perr := command.Parse(line)
				if perr != nil {
					t.Fatal(perr)
				}
				var points [][2]float64
				for _, g := range cmd.Groups {
					points = append(points, [2]float64{g.N[0], g.N[1]})
				}
				err = d.Check(cmd, points)
			}
			if asked != c.asks || (err == nil) != (c.asks == 0 || yes) {
				t.Errorf("%q on %q, yes %v: asked %d, %v", c.lines, c.name, yes, asked, err)
			}
		}
	}
}

func TestNoIsNotAskedTwiceAndAChangedScreenDoesNotRun(t *testing.T) {
	asked, name := 0, "Xóa"
	d := &Desk{Front: func() string { return "x" }, At: func(x, y float64) string { return "x" }, Name: func(x, y float64) string { return name },
		Focus: func() Focus { return Focus{} }, Ask: func(string) bool { asked++; return false }}
	c, _ := command.Parse("click 1,1")
	p := [][2]float64{{1, 1}}
	if d.Check(c, p) == nil || d.Check(c, p) == nil || asked != 1 {
		t.Error("asked", asked)
	}
	name = "Gửi"
	d.Ask = func(string) bool { name = "Mua"; return true }
	if d.Check(c, p) == nil {
		t.Error("the button changed under the question")
	}
}

func TestTheQuestionsCanBeTurnedOff(t *testing.T) {
	d := &Desk{Front: func() string { return "x" }, At: func(x, y float64) string { return "com.apple.Terminal" }}
	send, _ := command.Parse("press cmd+return")
	if err := d.Check(send, nil); err != nil {
		t.Error(err)
	}
	click, _ := command.Parse("click 1,1")
	if d.Check(click, [][2]float64{{1, 1}}) == nil {
		t.Error("a shell still takes no input")
	}
}
