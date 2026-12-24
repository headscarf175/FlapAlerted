//go:build !disable_mod_httpAPI

package httpAPI

import (
	"net/http"
	"net/http/httptest"
	"strings"
	"testing"
)

func TestHardenMiddleware(t *testing.T) {
	reached := 0
	h := hardenMiddleware(http.HandlerFunc(func(http.ResponseWriter, *http.Request) { reached++ }))
	for method, want := range map[string]int{"GET": 200, "HEAD": 200, "POST": 405, "DELETE": 405} {
		rec := httptest.NewRecorder()
		h.ServeHTTP(rec, httptest.NewRequest(method, "/", nil))
		if rec.Code != want {
			t.Errorf("%s: got %d, want %d", method, rec.Code, want)
		}
		csp := rec.Header().Get("Content-Security-Policy")
		if !strings.Contains(csp, "frame-ancestors 'none'") || strings.Contains(csp, "unsafe-inline") {
			t.Errorf("%s: unexpected policy %q", method, csp)
		}
		if rec.Header().Get("X-Content-Type-Options") != "nosniff" {
			t.Errorf("%s: nosniff missing", method)
		}
	}
	if reached != 2 {
		t.Errorf("handler reached %d times, want 2", reached)
	}
}

func TestStreamLimit(t *testing.T) {
	old := *maxStreams
	defer func() { *maxStreams = old }()
	*maxStreams = 2
	m := &Module{clients: make(map[chan []byte]struct{})}
	if !m.addStream(make(chan []byte)) || !m.addStream(make(chan []byte)) {
		t.Fatal("streams under the limit were refused")
	}
	rec := httptest.NewRecorder()
	m.getStatisticStream(rec, httptest.NewRequest("GET", "/flaps/statStream", nil))
	if rec.Code != http.StatusServiceUnavailable || len(m.clients) != 2 {
		t.Errorf("got %d with %d clients, want 503 with 2", rec.Code, len(m.clients))
	}
	*maxStreams = 0
	if !m.addStream(make(chan []byte)) {
		t.Error("zero should mean no limit")
	}
}
