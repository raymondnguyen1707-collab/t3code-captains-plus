package model

import "testing"

// A lost sign-in ends the run and says what to do, instead of trying again.
func TestNotSignedInStops(t *testing.T) {
	got := ClaudeCode(t.TempDir(), "claude-sonnet-5-6").trouble("claude-code: Not logged in · Please run /login")
	if !got.Stop || got.Fix != "OpenDive login" {
		t.Errorf("%+v", got)
	}
}
