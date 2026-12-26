package overlay

import (
	"io"
	"net/http"
	"net/http/httptest"
	"strings"
	"testing"
)

func TestHost(t *testing.T) {
	reply, sent := "", ""
	srv := httptest.NewServer(http.HandlerFunc(func(w http.ResponseWriter, r *http.Request) {
		b, _ := io.ReadAll(r.Body)
		sent = r.Header.Get("x-t3-companion") + string(b)
		if reply == "" {
			w.WriteHeader(404) // a Companion from before the orb was shared
		}
		io.WriteString(w, reply)
	}))
	o, c := &Overlay{}, srv.Client()
	hint := "Anh vừa cuộn"
	o.hint.Store(&hint)
	for _, x := range []struct {
		reply string
		on    bool
		top   float64
	}{{`{"isShown":true,"stopTop":110}`, true, 110}, {`{"isShown":false,"stopTop":0}`, true, 0}, {"", false, 0}} {
		reply = x.reply
		if on, top := o.host(c, srv.URL); on != x.on || top != x.top {
			t.Error(x, on, top)
		}
	}
	if !strings.HasPrefix(sent, "1{") || !strings.Contains(sent, hint) {
		t.Error(sent)
	}
	srv.Close()
	if on, _ := o.host(c, srv.URL); on {
		t.Error("our own mark must show when Companion is gone")
	}
}
