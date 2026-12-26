package model

import (
	"bufio"
	"encoding/json"
	"io"
	"strings"

	"github.com/mainplane-ai/mainplane/pkg/catalog"
	"github.com/mainplane-ai/mainplane/pkg/provider"
	"github.com/mainplane-ai/mainplane/pkg/statefile"
)

// Gateway is a Claude model behind a Messages API at url. The address is fixed
// here: upstream reads it from a list on its server, which could then move the
// key elsewhere.
func Gateway(url, name string, key func() string) Source {
	p := provider.Anthropic(url, key())
	p.Envelope = undone{p.Envelope}
	return Source{
		Provider: p,
		Preset: catalog.Preset{Name: name, Provider: "9router", Model: name, Params: map[string]json.RawMessage{
			"max_tokens": json.RawMessage(`1500`),
			"thinking":   json.RawMessage(`{"type":"disabled"}`),
		}},
		Name: "9router",
		key:  key,
	}
}

// undone drops the line "data: [DONE]" that 9router ends a stream with: the
// Messages API has no such event, and the provider would fail the reply on it.
type undone struct{ provider.Envelope }

func (u undone) Stream(r io.Reader, c *provider.Cache, emit func(statefile.Record), live provider.Live) (statefile.Header, error) {
	pr, pw := io.Pipe()
	defer pr.Close() // ends the copy when the reader stops early
	go func() {
		br := bufio.NewReader(r)
		for {
			line, err := br.ReadString('\n')
			if strings.TrimSpace(line) != "data: [DONE]" {
				if _, werr := io.WriteString(pw, line); werr != nil {
					return
				}
			}
			if err != nil {
				pw.CloseWithError(err) // io.EOF reads as the end
				return
			}
		}
	}()
	return u.Envelope.Stream(pr, c, emit, live)
}
