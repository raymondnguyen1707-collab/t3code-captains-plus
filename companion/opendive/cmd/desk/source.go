package main

import (
	"bufio"
	"cmp"
	"context"
	"errors"
	"fmt"
	"os"
	"os/exec"
	"path/filepath"
	"strings"

	"github.com/mainplane-ai/mainplane/pkg/catalog"
	"github.com/mainplane-ai/mainplane/pkg/provider"

	"github.com/Alezander9/OpenDive/model"
)

// setting is the file name in ~/.opendive, or nil when there is none. macOS
// starts the app without the caller's environment, so choices live in files.
func setting(name string) []byte {
	b, err := os.ReadFile(filepath.Join(folder(), name))
	if err != nil {
		return nil
	}
	return append([]byte{}, b...)
}

// env is a variable of the login shell, read when needed and never saved.
func env(name string) string {
	b, _ := exec.Command("/bin/zsh", "-c", "printenv "+name).Output()
	return strings.TrimSpace(string(b))
}

func claudeDir() string { return filepath.Join(folder(), "claude") }

// source is the model: a Messages API at the address in ~/.opendive/url, else
// Anthropic's with ANTHROPIC_API_KEY, else the user's Claude subscription.
func source(name string) (model.Source, error) {
	if url := strings.TrimSpace(string(setting("url"))); url != "" {
		key := func() string { return cmp.Or(env("NINEROUTER_API_KEY"), env("ANTHROPIC_API_KEY")) }
		if key() == "" {
			return model.Source{}, errors.New("không đọc được key từ ~/.zshenv")
		}
		return model.Gateway(url, cmp.Or(name, "cc/"+defName), key), nil
	}
	name = cmp.Or(name, defName)
	key := func() string { return env("ANTHROPIC_API_KEY") }
	if key() != "" {
		return model.Gateway("https://api.anthropic.com", name, key), nil
	}
	if setting("claude/signed-in") == nil {
		return model.Source{}, errors.New("OpenDive chưa đăng nhập Claude. Mở Terminal, chạy: /Applications/OpenDive.app/Contents/MacOS/OpenDive login")
	}
	return model.Source{
		Provider: provider.ClaudeCode(claudeDir()),
		Preset:   catalog.Preset{Name: name, Provider: "claude-code", Model: name},
		Name:     "claude-code",
	}, nil
}

// login is Claude Code's own sign-in, kept in ~/.opendive/claude.
func login() error {
	if err := os.MkdirAll(claudeDir(), 0o700); err != nil {
		return err
	}
	paste := make(chan string)
	go func() {
		for in := bufio.NewScanner(os.Stdin); in.Scan(); {
			paste <- in.Text()
		}
	}()
	fmt.Println("Đang tải Claude Code (một lần, khoảng 1 phút)...")
	err := provider.Logins["claude-code"](context.Background(), claudeDir(), func(p provider.Prompt) {
		fmt.Printf("\nMở trang này, đăng nhập Claude, rồi dán mã nhận được vào đây và bấm Return:\n%s\n\n> ", p.URL)
		exec.Command("open", p.URL).Run()
	}, paste)
	if err != nil {
		return err
	}
	fmt.Println("Đã đăng nhập.")
	return os.WriteFile(filepath.Join(claudeDir(), "signed-in"), nil, 0o600)
}
