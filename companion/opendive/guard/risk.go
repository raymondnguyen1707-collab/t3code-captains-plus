package guard

import (
	"math"
	"net/url"
	"slices"
	"strings"
	"unicode"

	"github.com/Alezander9/OpenDive/command"
)

// Browsers show pages whose fields and buttons are not always named to Accessibility.
// An app not listed counts as one when it tells the address of a web page.
var Browsers = []string{
	"com.citrolabs.ego", "com.google.Chrome", "com.brave.Browser", "com.apple.Safari", "com.microsoft.edgemac",
	"company.thebrowser.", "com.vivaldi.Vivaldi", "org.mozilla.", "com.coccoc.", "com.operasoftware.", "com.openai.atlas",
	"ai.perplexity.comet", "com.kagi.kagimacOS", "app.zen-browser.", "com.duckduckgo.macos.browser", "org.chromium.",
}

// risky are the words on a button that sends, deletes, buys, publishes or grants something.
var risky = []string{
	"send", "delete", "remove", "erase", "discard", "trash", "bin", "buy", "purchase", "order", "pay", "checkout", "check out",
	"subscribe", "post", "publish", "submit", "share", "invite", "merge", "deploy", "transfer", "confirm", "approve", "authorize",
	"gửi", "xóa", "xoá", "gỡ", "thùng rác", "mua", "đặt hàng", "đặt mua", "thanh toán", "đăng", "đăng ký", "xuất bản", "gửi đi",
	"chia sẻ", "mời", "xác nhận", "chuyển tiền", "chuyển khoản", "phê duyệt", "duyệt", "cấp quyền",
}

// searching are sites where Return in a page searches. Their mail and documents are other hosts.
var searching = []string{"google.com", "google.com.vn", "youtube.com", "bing.com", "duckduckgo.com", "wikipedia.org"}

// Risky is true when a button with this name cannot simply be undone. A long
// text is something to read, not a button.
func Risky(name string) bool {
	w := strings.FieldsFunc(strings.ToLower(name), func(r rune) bool { return !unicode.IsLetter(r) && !unicode.IsNumber(r) && !unicode.Is(unicode.M, r) })
	if len(w) == 0 || len(w) > 7 {
		return false
	}
	s := " " + strings.Join(w, " ") + " "
	s = strings.NewReplacer(" đăng nhập ", " ", " đăng xuất ", " ").Replace(s)
	return slices.ContainsFunc(risky, func(r string) bool { return strings.Contains(s, " "+r+" ") })
}

func searches(address string) bool {
	u, err := url.Parse(address)
	if err != nil {
		return false
	}
	h := strings.TrimPrefix(strings.TrimPrefix(u.Hostname(), "www."), "m.")
	return slices.Contains(searching, h) || strings.HasSuffix(h, ".wikipedia.org")
}

// Focus is what the keyboard acts on: the focused element, the button Return
// presses in this window, and the address of its page ("" when unknown) and
// the title of the window.
type Focus struct{ Role, Name, Default, Address, Title string }

// question is what to ask the user before c, or "" when it may run at once, and
// whether it is about money. It is asked whatever the model wrote or said it had
// asked.
func (d *Desk) question(c command.Cmd, points [][2]float64) (string, bool) {
	app := d.Front()
	web := func(f Focus) bool { return in(Browsers, app) || strings.HasPrefix(f.Address, "http") }
	page := func() (pay, ads bool) {
		f := d.Focus()
		if !web(f) {
			return false, false
		}
		return money(f.Address, f.Title)
	}
	making := func() bool { f := d.Focus(); return web(f) && maker(f.Address, f.Title) }
	searching := func() bool { f := d.Focus(); return web(f) && searches(f.Address) }
	// named is the question for a button with a name, "" when it is harmless.
	named := func(verb, name string, paying bool) (string, bool) {
		costs := Spends(name) || (paying || d.spending.Load()) && proceedsWith(name) ||
			startsMaking(name) && (d.spending.Load() || making())
		if costs || Risky(name) {
			return verb + " “" + name + "”", costs
		}
		return "", false
	}
	press := func(p [2]float64) (string, bool) {
		name := d.Name(p[0], p[1])
		pay, ads := page()
		if q, costs := named("Bấm", name, pay || ads); q != "" {
			return q, costs
		}
		switch {
		case len(words(name)) > 0 || d.Inert != nil && d.Inert(p[0], p[1]): // a box to type in is not a button, nor does a window control pay
		case pay || ads: // a saved card pays with nothing typed
			return "Bấm một nút không có tên trên trang có tiền", true
		case (d.typed != "" || d.spending.Load()) && making():
			return "Bấm một nút không có tên trên trang tạo ảnh, video", true
		case d.typed != "" && !searching():
			return "Bấm một nút không có tên, sau khi đã gõ chữ", d.spending.Load()
		}
		return "", false
	}
	switch c.Verb {
	case "click":
		if len(points) > 0 && !slices.Contains(c.Words, "right") {
			return press(points[0])
		}
	case "drag":
		if len(points) > 0 {
			last := points[len(points)-1]
			if !slices.ContainsFunc(points, func(p [2]float64) bool { return math.Hypot(p[0]-last[0], p[1]-last[1]) > 20 }) {
				return press(last) // a drag that stays put is a click
			}
			name := d.Name(last[0], last[1])
			pay, ads := page()
			return named("Kéo vào", name, pay || ads)
		}
	case "hold", "press":
		if len(c.Words) == 0 || c.Words[0] == "mouse" {
			x, y := d.Pos()
			return press([2]float64{x, y})
		}
		k := strings.Split(c.Words[0], "+")
		has := func(names ...string) bool {
			return slices.ContainsFunc(names, func(n string) bool { return slices.Contains(k, n) || slices.Contains(d.held(), n) })
		}
		if has("cmd") && has("delete", "backspace", "forwarddelete") {
			return "Bấm " + c.Words[0] + " (có thể xóa file hoặc nội dung)", false
		}
		if !has("return", "enter", "space") {
			return "", false
		}
		f := d.Focus()
		pay, ads := page()
		onButton := strings.HasSuffix(f.Role, "Button")
		if onButton {
			if q, costs := named("Bấm", f.Name, pay || ads); q != "" {
				return q, costs
			}
			if f.Name == "" && (pay || ads) {
				return "Bấm một nút không có tên trên trang có tiền", true
			}
			if f.Name == "" && (d.typed != "" || d.spending.Load()) && making() {
				return "Bấm một nút không có tên trên trang tạo ảnh, video", true
			}
		}
		if !has("return", "enter") {
			return "", false
		}
		if pay || ads { // Shift+Return sends a form too
			return "Bấm " + c.Words[0] + " trên trang có tiền", true
		}
		if !has("shift") && (d.typed != "" || d.spending.Load() || has("cmd", "ctrl", "control")) && making() {
			return "Bấm " + c.Words[0] + " trên trang tạo ảnh, video", true
		}
		if has("cmd", "ctrl", "control") {
			return "Bấm " + c.Words[0] + " (thường là gửi)", d.spending.Load()
		}
		if q, costs := named("Bấm", f.Default, false); q != "" {
			return q, costs
		}
		// In a page, Return in a box of several lines sends in most chats. One line, as the address bar, goes or searches.
		if web(f) && d.typed != "" && !has("shift") && f.Role != "AXTextField" && f.Role != "AXComboBox" && !onButton && !searches(f.Address) {
			return "Bấm Return trong trang web (có thể gửi đi)", d.spending.Load()
		}
	}
	return "", false
}

func (d *Desk) held() []string {
	if d.Held == nil {
		return nil
	}
	return d.Held()
}
