package httpapi

import (
	"net/http"
	"net/http/httptest"
	"strings"
	"testing"
)

// A request that arrives without an identifier is given one of its own, so
// two requests that happen at the same time can be told apart in the logs
// and in the traces. The identifier used to be the same for every one of
// them.
func TestRequestIDIsUniquePerRequest(t *testing.T) {
	first := requestID("")
	second := requestID("")

	if first == second {
		t.Fatalf("two requests without an identifier got the same one: %q", first)
	}
	if !strings.HasPrefix(first, "req_") {
		t.Errorf("the generated identifier %q does not carry the prefix of the data plane", first)
	}
	if len(first) != len("req_")+12 {
		t.Errorf("the generated identifier %q is not the length the data plane uses", first)
	}
}

// An identifier that arrives is the one that is used, so a request can be
// traced across the planes it crosses.
func TestRequestIDKeepsTheIncomingIdentifier(t *testing.T) {
	incoming := "trace-abc-123"
	if got := requestID(incoming); got != incoming {
		t.Errorf("the identifier %q was replaced with %q", incoming, got)
	}

	// The one that arrives with spaces around it is trimmed, the way the
	// data plane trims it.
	if got := requestID("  trace-def-456  "); got != "trace-def-456" {
		t.Errorf("the identifier was not trimmed: %q", got)
	}
}

// An identifier that is too long is not carried, because it would not fit
// the place it is written to. The data plane applies the same limit.
func TestRequestIDRejectsAnOverlongIdentifier(t *testing.T) {
	overlong := strings.Repeat("a", 65)
	got := requestID(overlong)
	if got == overlong {
		t.Errorf("an identifier of %d characters was carried as it is", len(overlong))
	}
	if !strings.HasPrefix(got, "req_") {
		t.Errorf("the generated identifier %q does not carry the prefix of the data plane", got)
	}
}

// The identifier the server writes back is the one it used for the request.
func TestHandlerWritesTheRequestIdentifier(t *testing.T) {
	var handler http.Handler = http.HandlerFunc(func(w http.ResponseWriter, r *http.Request) {
		w.Header().Set("X-Request-Id", requestID(r.Header.Get("X-Request-Id")))
		w.WriteHeader(http.StatusOK)
	})

	rec := httptest.NewRecorder()
	handler.ServeHTTP(rec, httptest.NewRequest(http.MethodGet, "/health", nil))

	got := rec.Header().Get("X-Request-Id")
	if got == "" {
		t.Fatal("the server wrote no identifier")
	}
	if got == "cp-go-req" {
		t.Fatal("the server wrote the identifier every request used to share")
	}
}
