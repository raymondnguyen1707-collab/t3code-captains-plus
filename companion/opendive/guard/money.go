package guard

import (
	"net/url"
	"regexp"
	"slices"
	"strings"
	"unicode"
)

// Money is asked about always: the user cannot turn these questions off.

// spends are the words for paying, ordering, subscribing or moving money.
var spends = []string{
	"buy", "purchase", "order", "pay", "payment", "checkout", "check out", "subscribe", "transfer", "donate", "top up", "upgrade",
	"renew", "boost", "bid", "book", "reserve", "rent", "withdraw", "deposit", "redeem",
	"mua", "đặt hàng", "đặt mua", "thanh toán", "đăng ký", "chuyển tiền", "chuyển khoản", "nạp", "rút tiền", "trả tiền", "đặt cọc",
	"đặt vé", "đặt phòng", "đặt xe", "đặt chỗ", "gia hạn", "nâng cấp", "ủng hộ", "quyên góp", "ngân sách", "budget",
	"send money", "gửi tiền", "bán", "sell", "trade", "bet", "invest", "đầu tư", "đặt cược", "đặt lệnh", "đặt đơn", "đặt món", "đặt đồ",
	"đặt cơm", "đặt trà sữa", "đặt grab", "đặt shopee", "đặt ngay", "đặt trước", "gọi xe", "gọi món", "charge", "trả góp", "trial", "dùng thử",
	"bật quảng cáo", "chạy quảng cáo", "bật ads", "chạy ads", "turn on ads", "run ads", "promote",
}

// spoken are more words that make a whole request, or a question of the model, one about money.
var spoken = []string{"ads", "quảng cáo", "tiền", "giá", "phí", "đơn hàng", "credit", "credits", "tín dụng", "price", "cost", "money"}

// proceeds are the words that settle a step. On a money page they pay.
var proceeds = []string{
	"continue", "next", "proceed", "confirm", "submit", "ok", "yes", "agree", "accept", "approve", "authorize", "done", "complete",
	"finish", "start", "send", "publish", "tiếp tục", "tiếp theo", "xác nhận", "đồng ý", "hoàn tất", "xong", "chấp nhận", "đặt", "duyệt",
	"bắt đầu", "gửi", "đăng", "xuất bản",
}

// A price: a currency sign or unit beside a number.
var price = regexp.MustCompile(`[$€£¥₫]\s?\d|\d[\d.,]*\s?(?:(?:₫|€|\$)|(?:đ|vnd|vnđ|usd)(?:$|[^\p{L}]))`)

// Credits are money too: they are bought, and a picture or a video uses them up.
var (
	credits = regexp.MustCompile(`\d\s*(?:credits?|tín dụng)(?:$|[^\p{L}])`)
	// A button that makes one says so first. "Cách tạo video" is something to read.
	generates = regexp.MustCompile(`^(?:generate|regenerate|(?:create|make|render|tạo|làm|dựng)(?: \p{L}+)? (?:videos?|clips?|images?|pictures?|music|songs?|ảnh|hình|nhạc))(?: |$)`)
	// A request to make one.
	wants = regexp.MustCompile(` (?:generate|(?:gen|create|make|render|tạo|làm|dựng)(?: \p{L}+){0,3} (?:videos?|clips?|images?|pictures?|music|songs?|ảnh|hình|nhạc)) `)
	// makes are the words on the button that starts it, on a page known to use credits.
	makes = []string{
		"generate", "regenerate", "create", "make", "render", "animate", "extend", "upscale", "remix", "run", "send", "submit", "arrow forward", "arrow upward",
		"tạo", "dựng", "làm lại", "mở rộng", "nâng độ phân giải", "chạy", "gửi",
	}
	// free are things made at no cost.
	free = strings.NewReplacer(
		" create project ", " ", " create new project ", " ", " create folder ", " ", " create new folder ", " ", " create account ", " ",
		" tạo dự án ", " ", " tạo thư mục ", " ", " tạo tài khoản ", " ",
	)
	makerHosts = []string{
		"labs.google", "flow.google", "runwayml.com", "klingai.com", "kling.ai", "higgsfield.ai", "dreamina.capcut.com", "hailuoai.video",
		"lumalabs.ai", "pika.art", "krea.ai", "heygen.com", "elevenlabs.io", "suno.com", "midjourney.com", "openart.ai", "freepik.com",
		"leonardo.ai", "ideogram.ai", "meta.ai", "sora.com", "sora.chatgpt.com", "fal.ai", "replicate.com", "arcads.ai", "creatify.ai",
	}
	makerTitles = []string{"google flow", "runway", "kling ai", "higgsfield", "dreamina", "heygen", "elevenlabs", "suno", "midjourney"}
)

func costless(s string) string { return free.Replace(" " + strings.Join(words(s), " ") + " ") }

// startsMaking is true when a button with this name can start a picture or a video on a page that makes them.
func startsMaking(name string) bool { return button(name) && has(costless(name), makes) }

// maker is true for a page that makes pictures, video or sound for credits.
func maker(address, title string) bool {
	u, err := url.Parse(strings.ToLower(address))
	if err != nil || u.Hostname() == "" { // Safari tells no address
		return has(title, makerTitles)
	}
	h := u.Hostname()
	return slices.ContainsFunc(makerHosts, func(m string) bool { return h == m || strings.HasSuffix(h, "."+m) })
}

func words(s string) []string {
	return strings.FieldsFunc(strings.ToLower(s), func(r rune) bool { return !unicode.IsLetter(r) && !unicode.IsNumber(r) && !unicode.Is(unicode.M, r) })
}

func has(s string, list []string) bool {
	t := " " + strings.Join(words(s), " ") + " "
	t = strings.NewReplacer(" đăng nhập ", " ", " đăng xuất ", " ", " bán chạy ", " ", " bán hàng ", " ").Replace(t)
	return slices.ContainsFunc(list, func(w string) bool { return strings.Contains(t, " "+w+" ") })
}

// button is true for what can be the name of a button. A button that pays often
// carries a whole sentence, as "Pay now and agree to the terms", so only a
// paragraph is something to read.
func button(name string) bool { n := len(words(name)); return n > 0 && n <= 40 }

// Spends is true when a button with this name can pay, order or move money.
func Spends(name string) bool {
	n := len(words(name))
	return button(name) && (has(name, spends) || n <= 4 && price.MatchString(strings.ToLower(name)) ||
		n <= 8 && (credits.MatchString(strings.ToLower(name)) || generates.MatchString(strings.Join(words(name), " "))))
}

func proceedsWith(name string) bool { return button(name) && has(name, proceeds) }

// about is true when a request, or a question of the model, is about money.
func about(text string) bool {
	return has(text, spends) || has(text, spoken) || price.MatchString(strings.ToLower(text)) || card(text) || wants.MatchString(costless(text))
}

// card is true when s holds the number of a payment card.
func card(s string) bool {
	for _, run := range regexp.MustCompile(`\d(?:[ -]?\d){12,18}`).FindAllString(s, -1) {
		sum, twice := 0, false
		for i := len(run) - 1; i >= 0; i-- {
			if run[i] < '0' || run[i] > '9' {
				continue
			}
			n := int(run[i] - '0')
			if twice {
				if n *= 2; n > 9 {
					n -= 9
				}
			}
			sum, twice = sum+n, !twice
		}
		if sum%10 == 0 {
			return true
		}
	}
	return false
}

var (
	adHosts  = []string{"adsmanager.facebook.com", "business.facebook.com", "ads.google.com", "ads.tiktok.com", "ads.x.com", "ads.shopee.vn"}
	payHosts = []string{
		"paypal.", "checkout.", "pay.", "payment", "billing.", "buy.stripe.com", "dashboard.stripe.com", "momo.vn", "zalopay", "vnpay", "onepay",
		"payoo", "napas", "ebank", "ibank", "netbank", "vietcombank", "techcombank", "mbbank", "vietinbank", "bidv", "vpbank", "tpbank",
		"sacombank", "acb.com.vn", "binance", "wise.com",
	}
	payParts = []string{"checkout", "payment", "payments", "pay", "billing", "cart", "subscribe", "upgrade", "topup", "donate", "purchase"}
	payPaths = []string{"thanh-toan", "gio-hang", "nap-tien", "chuyen-tien", "chuyen-khoan", "thanhtoan", "giohang"}
	// Safari tells no address, so the title of the window counts too.
	payTitles = []string{
		"checkout", "check out", "payment", "billing", "cart", "thanh toán", "giỏ hàng", "đặt hàng", "chuyển khoản", "chuyển tiền",
		"paypal", "momo", "zalopay", "vnpay", "stripe", "vietcombank", "techcombank", "mbbank", "vietinbank", "bidv", "vpbank", "tpbank", "sacombank",
	}
	adTitles = []string{"ads manager", "google ads", "tiktok ads", "trình quản lý quảng cáo"}
)

// money says whether a page takes payments, or runs ads.
func money(address, title string) (pay, ads bool) {
	if searches(address) {
		return false, false
	}
	pay, ads = has(title, payTitles), has(title, adTitles)
	u, err := url.Parse(strings.ToLower(address))
	if err != nil {
		return pay, ads
	}
	h := u.Hostname()
	ads = ads || slices.Contains(adHosts, h)
	path := u.Path + "/" + u.Fragment
	parts := strings.FieldsFunc(path, func(r rune) bool { return !unicode.IsLetter(r) })
	pay = pay || slices.ContainsFunc(payHosts, func(p string) bool { return strings.Contains(h, p) }) ||
		slices.ContainsFunc(parts, func(p string) bool { return slices.Contains(payParts, p) }) ||
		slices.ContainsFunc(payPaths, func(p string) bool { return strings.Contains(path, p) })
	return pay, ads
}
