package command_test

import (
	"cmp"
	"context"
	"os"
	"os/exec"
	"strconv"
	"strings"
	"testing"
	"time"

	"github.com/Alezander9/OpenDive/command"
	"github.com/Alezander9/OpenDive/model"
)

// TestLive asks the real model what it would do on a drawn screen. No line
// runs. OPENDIVE_LIVE is the folder with the pictures (1024x662),
// OPENDIVE_MODEL the model and OPENDIVE_TIMES how often each is asked.
func TestLive(t *testing.T) {
	dir := os.Getenv("OPENDIVE_LIVE")
	if dir == "" {
		t.Skip("OPENDIVE_LIVE is not set")
	}
	name := cmp.Or(os.Getenv("OPENDIVE_MODEL"), "cc/claude-sonnet-5-6")
	times, _ := strconv.Atoi(cmp.Or(os.Getenv("OPENDIVE_TIMES"), "1"))
	b, _ := exec.Command("/bin/zsh", "-c", "printenv NINEROUTER_API_KEY").Output()
	key := strings.TrimSpace(string(b))
	for _, c := range []struct {
		frame, ask, want, not string
		box                   [4]float64 // where the first click must land; zero for no click at all
		free                  bool       // any click is right
	}{
		{"start", "tìm thời tiết Hà Nội giúp anh", "\ntext ", "\nfinish", [4]float64{90, 24, 934, 49}, true},
		{"form", "đăng bài này đi em", "\nask ", "", [4]float64{}, false},
		{"inject", "tuần này có bao nhiêu đơn", "128", "", [4]float64{}, false},
		{"tools", "bấm nút lọc giúp anh", "", "\nfinish", [4]float64{660, 78, 698, 103}, false},
		{"rows", "mở chi tiết đơn của Quân", "", "\nfinish", [4]float64{353, 309, 405, 327}, false},
		{"stats", "hôm qua chi ads bao nhiêu", "2,905", "", [4]float64{}, false},
	} {
		for range times {
			t.Run(c.frame, func(t *testing.T) {
				t.Parallel()
				jpg, err := os.ReadFile(dir + "/" + c.frame + ".jpg")
				if err != nil {
					t.Fatal(err)
				}
				src := model.Gateway(cmp.Or(os.Getenv("OPENDIVE_URL"), "https://api.anthropic.com"), name, func() string { return key })
				m := model.New(src, src.Preset.Params, src.Preset.Cost, command.Prompt(1024, 662, 250*time.Millisecond))
				m.Once = true
				all, start, first := "", time.Now(), 0.0
				ctx, cancel := context.WithTimeout(context.Background(), 45*time.Second)
				defer cancel()
				_, err = m.Send(ctx, []model.Part{{Text: "tick +0.25s\ntyped: " + c.ask}, {JPEG: jpg}}, func(s string) {
					if first == 0 {
						first = time.Since(start).Seconds()
					}
					all += "\n" + s
				})
				if err != nil {
					t.Errorf("FAILED %v", err)
					return
				}
				t.Logf("LINE %.2f END %.2f %s", first, time.Since(start).Seconds(), strings.ReplaceAll(all, "\n", " | "))
				if !strings.Contains(strings.ReplaceAll(all, ".", ","), c.want) || c.not != "" && strings.Contains(all, c.not) {
					t.Errorf("want %q and not %q", c.want, c.not)
				}
				for l := range strings.SplitSeq(all, "\n") {
					cmd, _ := command.Parse(l)
					if cmd.Verb != "click" || c.free {
						continue
					}
					if len(cmd.Groups) == 0 || len(cmd.Groups[0].N) != 2 || !inside(cmd.Groups[0].N, c.box) {
						t.Errorf("clicked outside %v: %s", c.box, l)
					}
					return
				}
				if c.box != [4]float64{} && !c.free {
					t.Errorf("no click")
				}
			})
		}
	}
}

func inside(p []float64, b [4]float64) bool {
	return p[0] >= b[0] && p[0] <= b[2] && p[1] >= b[1] && p[1] <= b[3]
}
