// Package guard is what the model cannot do whatever it writes: see apps with
// private messages, mail or passwords, act in them, or act in an app that
// would give it more power than the mouse (a shell, an agent, System Settings).
package guard

import (
	"fmt"
	"slices"
	"strings"
	"sync/atomic"

	"github.com/Alezander9/OpenDive/command"
)

// Private apps are left out of the frames. Bundle ids, matched as prefixes.
var Private = []string{
	"com.larksuite.", "com.bytedance.lark", "com.electron.lark", "com.vng.zalo", "ru.keepcoder.Telegram", "org.telegram.",
	"net.whatsapp.", "com.tinyspeck.slackmacgap", "com.facebook.archon", "com.hnc.Discord", "com.apple.MobileSMS", "com.apple.mail",
	"com.microsoft.Outlook", "com.apple.Passwords", "com.apple.keychainaccess", "com.1password.", "com.agilebits.", "com.bitwarden.",
}

// Powerful apps are seen but take no input.
var Powerful = []string{
	"com.t3tools.", "com.apple.Terminal", "com.googlecode.iterm2", "dev.warp.", "com.mitchellh.ghostty", "net.kovidgoyal.kitty",
	"com.github.wez.wezterm", "org.alacritty", "com.openai.codex", "com.anthropic.", "com.todesktop.", "com.microsoft.VSCode", "dev.zed.",
	"com.apple.systempreferences", "com.apple.ScriptEditor2", "com.apple.Automator", "com.apple.shortcuts", "com.apple.installer",
	"com.apple.SecurityAgent", "com.apple.UserNotificationCenter", "com.apple.LocalAuthentication",
}

func in(list []string, id string) bool {
	id = strings.ToLower(id)
	return slices.ContainsFunc(list, func(p string) bool { return strings.HasPrefix(id, strings.ToLower(p)) })
}

// Desk knows the app in front and the app whose window is at a point (""
// when there is none).
type Desk struct {
	Front func() string
	At    func(x, y float64) string
	Ask   func(text string) bool
	Name  func(x, y float64) string // what the button or text at a point says; "" when nothing does
	Focus func() Focus
	Inert func(x, y float64) bool // what is at the point cannot pay: a box to type in, a window control
	Pos   func() (x, y float64)   // our pointer
	Held  func() []string         // the keys we hold

	Free bool // the user turned the questions off, but for money

	typed    string      // the last text we typed, until the user agrees to a press after it
	no       []string    // the questions he said no to
	spending atomic.Bool // this run is about money
}

// Heard takes a request of the user. One about money turns every question of
// this run into one about money.
func (d *Desk) Heard(request string) {
	if about(request) {
		d.spending.Store(true)
	}
}

// Confirm answers the model's own ask. With the questions off it is yes, but
// money is always the user's to answer.
func (d *Desk) Confirm(text string) bool {
	if d.Free && !d.spending.Load() && !about(text) {
		return true
	}
	return d.Ask(text)
}

// Blind is true while a private app is in front.
func (d *Desk) Blind() bool { return in(Private, d.Front()) }

// Check refuses a command that would act in an app of either list.
func (d *Desk) Check(c command.Cmd, points [][2]float64) error {
	refuse := func(id string) error {
		if in(Private, id) || in(Powerful, id) {
			return fmt.Errorf("refused: %s takes no input from you; use another app, or finish and say so", id)
		}
		return nil
	}
	switch c.Verb {
	case "click", "drag", "scroll":
		for _, p := range points {
			if err := refuse(d.At(p[0], p[1])); err != nil {
				return err
			}
		}
	case "text", "press", "hold":
		if err := refuse(d.Front()); err != nil {
			return err
		}
		if len(c.Words) == 0 && c.Verb == "hold" || c.Verb == "hold" && c.Words[0] == "mouse" {
			if err := refuse(d.At(d.Pos())); err != nil {
				return err
			}
		}
	}
	if c.Verb == "text" && strings.TrimSpace(c.Text) != "" {
		d.typed = c.Text
		if card(c.Text) {
			d.spending.Store(true)
		}
	}
	q, costs := d.question(c, points)
	if q == "" || d.Free && !costs {
		return nil
	}
	text := q + "?"
	if costs {
		text = "Việc liên quan đến tiền. " + text
	}
	if d.typed != "" {
		text += "\n\nChữ em vừa gõ: " + clip(d.typed, 300)
	}
	no := fmt.Errorf("%w: the user said no: do not try it another way; finish and say what is left", command.ErrRefused)
	if slices.Contains(d.no, q) {
		return no // not asked twice in a run
	}
	if !d.Ask(text) {
		d.no = append(d.no, q)
		return no
	}
	// The screen may have changed while the question was open.
	if again, _ := d.question(c, points); again != q {
		return fmt.Errorf("%w: the screen changed while the user answered: look again", command.ErrRefused)
	}
	d.typed = ""
	return nil
}

func clip(s string, n int) string {
	if r := []rune(s); len(r) > n {
		return string(r[:n]) + "…"
	}
	return s
}
