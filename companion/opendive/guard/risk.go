package guard

import (
	"net/url"
	"slices"
	"strings"
	"unicode"

	"github.com/Alezander9/OpenDive/command"
)

// Browsers show pages whose fields and buttons are not always named to Accessibility.
var Browsers = []string{
	"com.citrolabs.ego", "com.google.Chrome", "com.brave.Browser", "com.apple.Safari", "com.microsoft.edgemac",
	"company.thebrowser.", "com.vivaldi.Vivaldi", "org.mozilla.",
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
// presses in this window, and the address of its page ("" when unknown).
type Focus struct{ Role, Name, Default, Address string }

// question is what to ask the user before c, or "" when it may run at once.
// It is asked whatever the model wrote or said it had asked.
func (d *Desk) question(c command.Cmd, points [][2]float64) string {
	app := d.Front()
	press := func(p [2]float64) string {
		name := d.Name(p[0], p[1])
		switch {
		case Risky(name):
			return "Bấm “" + name + "”"
		case name == "" && d.typed != "" && !(in(Browsers, app) && searches(d.Focus().Address)):
			return "Bấm một nút không có tên, sau khi đã gõ chữ"
		}
		return ""
	}
	switch c.Verb {
	case "click":
		if len(points) > 0 && !slices.Contains(c.Words, "right") {
			return press(points[0])
		}
	case "drag":
		if len(points) > 0 {
			if name := d.Name(points[len(points)-1][0], points[len(points)-1][1]); Risky(name) {
				return "Kéo vào “" + name + "”"
			}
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
			return "Bấm " + c.Words[0] + " (có thể xóa file hoặc nội dung)"
		}
		if !has("return", "enter", "space") {
			return ""
		}
		f := d.Focus()
		button := strings.HasSuffix(f.Role, "Button")
		if button && Risky(f.Name) {
			return "Bấm “" + f.Name + "”"
		}
		if !has("return", "enter") {
			return ""
		}
		if has("cmd", "ctrl", "control") {
			return "Bấm " + c.Words[0] + " (thường là gửi)"
		}
		if Risky(f.Default) {
			return "Bấm “" + f.Default + "”"
		}
		// In a page, Return in a box of several lines sends in most chats. One line, as the address bar, goes or searches.
		if in(Browsers, app) && d.typed != "" && !has("shift") && f.Role != "AXTextField" && f.Role != "AXComboBox" && !button && !searches(f.Address) {
			return "Bấm Return trong trang web (có thể gửi đi)"
		}
	}
	return ""
}

func (d *Desk) held() []string {
	if d.Held == nil {
		return nil
	}
	return d.Held()
}
