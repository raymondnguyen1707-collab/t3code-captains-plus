// Package model is the one context the model sees, over Mainplane's
// provider package: the instructions, then each tick's input and the reply to
// it. On OpenAI the provider keeps a WebSocket and sends only what is new,
// chained to the last response.
package model

import (
	"context"
	"encoding/json"
	"slices"
	"strings"
	"time"

	"github.com/mainplane-ai/mainplane/pkg/catalog"
	"github.com/mainplane-ai/mainplane/pkg/provider"
	"github.com/mainplane-ai/mainplane/pkg/statefile"
)

type Model struct {
	Cost    catalog.Cost   // USD per million tokens
	Failed  func(*Trouble) // gets each failed attempt that Send will try again
	Once    bool           // Send does not try again
	from    Source
	refused bool // the vendor refused the key: read it again before the next request
	conn    provider.Conn
	req     provider.Request
}

// New starts a context with instructions. params are the vendor's request
// fields, such as the service tier and reasoning effort.
func New(from Source, params map[string]json.RawMessage, cost catalog.Cost, instructions string) *Model {
	m := &Model{Cost: cost, Failed: func(*Trouble) {}, from: from, req: provider.Request{Model: from.Preset.Model, Key: "opendive-" + statefile.NewID(), Params: params}}
	m.add(statefile.System, "text/plain", []byte(instructions))
	// A record that is not System ends the instructions; the provider skips Start.
	m.add(statefile.Start, "", nil)
	return m
}

func (m *Model) add(kind statefile.Kind, typ string, body []byte) {
	h := statefile.Header{N: len(m.req.Context) + 1, Kind: kind, ID: statefile.NewID(), Time: time.Now().UTC(), Len: len(body), Type: typ}
	m.req.Context = append(m.req.Context, statefile.Record{Header: h, Body: body})
}

// Rebuild keeps the instructions, which stay a cached prefix, and the last
// keep ticks with each image replaced by a short text, so the model still
// sees its own recent replies. Their thinking goes: Anthropic signs it for one
// conversation and refuses it in another. The next Send sends the context whole.
func (m *Model) Rebuild(keep int) {
	c := m.req.Context
	from, steps := 2, 0
	for i := len(c) - 1; i >= 2; i-- {
		if c[i].Kind == statefile.Step {
			if steps++; steps > keep {
				from = i + 1
				break
			}
		}
	}
	kept := slices.Clone(c[from:])
	m.req.Context = c[:2:2]
	for _, r := range kept {
		if r.Kind == statefile.Thinking {
			continue
		}
		if r.Type == "image/jpeg" {
			m.add(statefile.System, "text/plain", []byte("(an older frame, dropped)"))
			continue
		}
		r.N = len(m.req.Context) + 1
		m.req.Context = append(m.req.Context, r)
	}
}

// Mark is the context's size, for Reset.
func (m *Model) Mark() int { return len(m.req.Context) }

// Reset forgets what was added since Mark, for a request that was cancelled.
func (m *Model) Reset(mark int) { m.req.Context, m.refused = m.req.Context[:mark:mark], false }

// Reply is how a reply went: when the provider created the response, when its
// first text came, and its usage.
type Reply struct {
	Created, First time.Time
	Usage          statefile.Usage
}

// Part is a piece of a request's input: text, or a JPEG.
type Part struct {
	Text string
	JPEG []byte
}

// Send adds the parts in order, then streams the reply and calls line with
// each complete line as it arrives. Its error is a *Trouble.
func (m *Model) Send(ctx context.Context, parts []Part, line func(string)) (Reply, error) {
	for _, p := range parts {
		if p.JPEG != nil {
			m.add(statefile.System, "image/jpeg", p.JPEG)
		} else {
			m.add(statefile.System, "text/plain", []byte(p.Text))
		}
	}
	var r Reply
	var buf strings.Builder
	m.req.Created = func() { r.Created = time.Now() }
	m.req.Delta = func(s string) {
		if r.First.IsZero() {
			r.First = time.Now()
		}
		buf.WriteString(s)
		for {
			l, rest, ok := strings.Cut(buf.String(), "\n")
			if !ok {
				break
			}
			buf.Reset()
			buf.WriteString(rest)
			if l = strings.TrimSpace(l); l != "" {
				line(l)
			}
		}
	}
	if m.refused {
		m.from.Provider.Key, m.refused = m.from.key(), false
	}
	var out []statefile.Record
	var last *Trouble
	ctx, cancel := context.WithCancel(ctx)
	defer cancel()
	h, err := m.from.Provider.Step(ctx, &m.conn, m.req, func(rec statefile.Record) {
		if rec.Kind != statefile.System {
			out = append(out, rec)
			return
		}
		// The provider's note on a failed attempt, before it tries again.
		if last = m.from.trouble(string(rec.Body)); last.Stop || m.Once {
			cancel()
			return
		}
		m.Failed(last)
	})
	if l := strings.TrimSpace(buf.String()); l != "" {
		line(l)
	}
	// claude-code streams no text: its lines come with the whole reply.
	streamed := !r.First.IsZero()
	for _, rec := range out {
		if !streamed && rec.Kind == statefile.Text {
			r.First = time.Now()
			for _, l := range strings.Split(string(rec.Body), "\n") {
				if l = strings.TrimSpace(l); l != "" {
					line(l)
				}
			}
		}
	}
	// An empty reply is no assistant turn: on OpenAI's socket the provider
	// would merge the next tick's input into this one and lose the chain. A
	// newline keeps the turn. Other vendors take the whole context each time,
	// and Anthropic refuses a blank text. Claude Code drops a turn of thinking
	// alone from its transcript, so the next request could not resume there and
	// would fail: such a turn is dropped here too.
	if !slices.ContainsFunc(out, func(r statefile.Record) bool { return r.Kind == statefile.Text }) {
		if m.from.Provider.Socket {
			m.add(statefile.Text, "text/plain", []byte("\n"))
		} else if m.from.Provider.Envelope.Name() == "claude-code" {
			out = nil
		}
	}
	for _, rec := range out {
		rec.N = len(m.req.Context) + 1
		m.req.Context = append(m.req.Context, rec)
	}
	m.add(statefile.Step, "", nil)
	if err != nil {
		if ctx.Err() == nil || last == nil {
			last = m.from.trouble(err.Error())
		}
		m.refused = last.Fix != ""
		return r, last
	}
	r.Usage = *h.Usage
	return r, nil
}

// USD is a reply's cost at the preset's prices.
func (m *Model) USD(u statefile.Usage) float64 {
	c := m.Cost
	return (float64(u.Input)*c.Input + float64(u.CacheRead)*c.CacheRead + float64(u.CacheWrite)*c.CacheWrite + float64(u.Output)*c.Output) / 1e6
}

// Source is where a model's replies come from.
type Source struct {
	Provider provider.Provider
	Preset   catalog.Preset
	Name     string        // the vendor's, as people know it
	login    bool          // a subscription, not a key
	key      func() string // reads the key again
}
