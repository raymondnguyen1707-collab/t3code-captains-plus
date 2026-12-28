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
	d := &Desk{Free: true, Front: func() string { return "x" }, At: func(x, y float64) string { return "com.apple.Terminal" },
		Focus: func() Focus { return Focus{} }, Ask: func(string) bool { t.Error("asked"); return false }}
	send, _ := command.Parse("press cmd+return")
	if err := d.Check(send, nil); err != nil {
		t.Error(err)
	}
	click, _ := command.Parse("click 1,1")
	if d.Check(click, [][2]float64{{1, 1}}) == nil {
		t.Error("a shell still takes no input")
	}
}

// With the questions off, money is still asked and no is no.
func TestMoneyIsAlwaysAsked(t *testing.T) {
	const web, app = "com.citrolabs.ego.lite", "com.apple.AppStore"
	shop := Focus{Address: "https://shop.vn/checkout/123"}
	chat := Focus{Address: "https://claude.ai/chat"}
	flow := Focus{Address: "https://labs.google/fx/vi/tools/flow/project/1"}
	for _, c := range []struct {
		request, lines, front, name string
		focus                       Focus
		asks                        int
	}{
		{"", "click 1,1", web, "Thanh toán", chat, 1},
		{"", "click 1,1", web, "Mua ngay", chat, 1},
		{"", "click 1,1", app, "$4.99", Focus{}, 1},
		{"", "click 1,1", app, "99.000 ₫", Focus{}, 1},
		{"", "click 1,1", web, "Nạp tiền", chat, 1},
		{"", "click 1,1", web, "Tiếp tục", shop, 1},
		{"", "click 1,1", web, "Xác nhận", Focus{Title: "Thanh toán đơn hàng"}, 1},
		{"", "click 1,1", web, "Publish", Focus{Address: "https://adsmanager.facebook.com/adsmanager/manage"}, 1},
		{"", "click 1,1", web, "", Focus{Address: "https://ads.tiktok.com/i18n/dashboard"}, 1},
		{"", "click 1,1", web, "Publish", Focus{Title: "Ads Manager - Campaigns"}, 1},
		{"", "text 4111 1111 1111 1111|click 1,1", web, "", chat, 1},
		{"", "text 500000|press return", web, "", Focus{Role: "AXTextField", Address: "https://ebanking.vietcombank.com.vn/"}, 1},
		{"", "press return", web, "", shop, 1},
		{"", "press space", web, "", Focus{Role: "AXButton", Name: "Place order"}, 1},
		{"", "drag 1,1 2,2", web, "Subscribe", chat, 1},
		{"mua giúp anh cái này", "click 1,1", web, "Xác nhận", chat, 1},
		{"đăng ký gói pro", "text a@b.c|press return", web, "", chat, 1},
		{"đặt đồ ăn trưa", "click 1,1", web, "Xác nhận", chat, 1},
		{"", "click 1,1", web, "Complete your purchase and start your plan today", chat, 1},
		{"", "click 1,1", web, "Pay now and I agree to the terms of service and privacy policy", shop, 1},
		{"", "click 1,1", web, "Thanh toán ngay và đồng ý với điều khoản dịch vụ của chúng tôi", shop, 1},
		{"", "click 1,1", web, "Gửi tiền", chat, 1},
		{"", "click 1,1", web, "Send money", chat, 1},
		{"", "click 1,1", web, "Bán", chat, 1},
		{"", "click 1,1", web, "Place trade", chat, 1},
		{"", "click 1,1", web, "Đặt lệnh", chat, 1},
		{"", "click 1,1", web, "Đặt đơn", chat, 1},
		{"", "click 1,1", web, "Đặt món", chat, 1},
		{"", "click 1,1", web, "Bật quảng cáo", chat, 1},
		{"", "click 1,1", web, "Start free trial", chat, 1},
		{"", "click 1,1", web, "", shop, 1},  // a saved card, nothing typed
		{"", "click 1,1", web, "→", shop, 1}, // an icon read as a sign
		{"", "drag 1,1 1,1", web, "", shop, 1},
		{"", "press shift+return", web, "", shop, 1},
		{"", "press space", web, "", Focus{Role: "AXButton", Address: shop.Address}, 1},
		{"", "click 1,1", "com.coccoc.Coccoc", "Xác nhận", shop, 1},
		{"", "click 1,1", "com.operasoftware.Opera", "Xác nhận", shop, 1},
		{"", "click 1,1", "com.openai.atlas", "Xác nhận", shop, 1},
		{"", "click 1,1", "org.example.newbrowser", "Xác nhận", shop, 1},
		// Credits are money.
		{"", "click 1,1", web, "Tạo", flow, 1},
		{"", "click 1,1", web, "arrow_forward\nTạo", flow, 1},
		{"", "click 1,1", web, "arrow_forward", flow, 1},
		{"", "click 1,1", web, "Create", Focus{Title: "Google Flow - Untitled"}, 1},
		{"", "click 1,1", web, "Generate", chat, 1},
		{"", "click 1,1", web, "Tạo video", chat, 1},
		{"", "click 1,1", web, "Animate 20 credits", chat, 1},
		{"", "text a cat|click 1,1", web, "", flow, 1},
		{"", "text a cat|press return", web, "", flow, 1},
		{"", "text a cat|press return", web, "", Focus{Role: "AXTextField", Address: flow.Address}, 1},
		{"", "press cmd+return", web, "", flow, 1},
		{"tạo cho anh một video con mèo", "click 1,1", web, "Tạo", chat, 1},
		{"tạo một video (việc này tính phí)", "click 1,1", web, "", flow, 1},
		{"", "click 1,1", web, "Tạo", chat, 0},
		{"", "click 1,1", web, "Tạo dự án mới", flow, 0},
		{"", "click 1,1", web, "Cài đặt", flow, 0},
		{"", "click 1,1", web, "", flow, 0},
		{"", "text a cat|press shift+return", web, "", flow, 0},
		{"tạo thư mục ảnh", "click 1,1", web, "OK", chat, 0},
		{"", "click 1,1", web, "Cách tạo video AI bằng Veo 3", Focus{Address: "https://www.youtube.com/", Title: "Google Flow - YouTube"}, 0},
		// Not money: the questions stay off.
		{"", "click 1,1", web, "Gửi", chat, 0},
		{"", "click 1,1", web, "Xóa", chat, 0},
		{"", "click 1,1", web, "Xóa", shop, 0},
		{"", "click 1,1", web, "Gửi", shop, 1},
		{"", "click 1,1", web, "Bán chạy", chat, 0},
		{"", "click 1,1", web, "", chat, 0},
		{"", "drag 1,1 1,1", web, "", chat, 0},
		{"", "click 1,1", app, "Xác nhận", Focus{}, 0},
		{"", "click 1,1", web, "Đăng nhập", chat, 0},
		{"", "click 1,1", web, "Tiếp tục", chat, 0},
		{"", "text hi|press return", web, "", chat, 0},
		{"", "click 1,1", web, "Gửi", Focus{Address: "https://www.google.com/search?q=thanh+toan", Title: "thanh toán - Google"}, 0},
		{"gửi tin chào Nam", "text hi|click 1,1", web, "", chat, 0},
	} {
		for _, yes := range []bool{false, true} {
			asked := 0
			d := &Desk{Free: true, Front: func() string { return c.front }, At: func(x, y float64) string { return c.front },
				Ask: func(string) bool { asked++; return yes }, Name: func(x, y float64) string { return c.name },
				Focus: func() Focus { return c.focus }, Pos: func() (x, y float64) { return 1, 1 }}
			d.Heard(c.request)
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
				t.Errorf("%q %q on %q, yes %v: asked %d, %v", c.request, c.lines, c.name, yes, asked, err)
			}
		}
	}
}

func TestTheModelCannotAnswerForMoney(t *testing.T) {
	asked := 0
	d := &Desk{Free: true, Ask: func(string) bool { asked++; return false }}
	if !d.Confirm("Gửi tin cho Nam?") || asked != 0 {
		t.Error("a send is not asked")
	}
	for _, q := range []string{"Bật quảng cáo 200k một ngày?", "Trả 5 USD?", "Chuyển khoản cho Nam?"} {
		if d.Confirm(q) {
			t.Error(q)
		}
	}
	d.Heard("thanh toán hóa đơn điện")
	if d.Confirm("Làm tiếp?") || asked != 4 {
		t.Error("asked", asked)
	}
}

// Clicking into a box of a payment page, or closing its window, is not a press that pays.
func TestWhatCannotPayIsNotAsked(t *testing.T) {
	d := &Desk{Free: true, Front: func() string { return "com.apple.Safari" }, At: func(x, y float64) string { return "com.apple.Safari" },
		Name: func(x, y float64) string { return "" }, Inert: func(x, y float64) bool { return true },
		Focus: func() Focus { return Focus{Address: "https://shop.vn/checkout/1"} }, Ask: func(string) bool { t.Error("asked"); return false }}
	c, _ := command.Parse("click 1,1")
	if err := d.Check(c, [][2]float64{{1, 1}}); err != nil {
		t.Error(err)
	}
}
