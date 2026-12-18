package httpapi

import (
	"encoding/json"
	"net/http"
	"net/http/httptest"
	"strings"
	"testing"

	"github.com/craft-universe/craft-control-plane/internal/config"
)

// A caller that names a demo operator is refused.
//
// The body used to be able to name the operator — so anybody who could
// reach the plane was given a code, and the code was exchanged for a
// token of the role Admin. And that token could register webhooks, read
// the endpoints of another workspace, and introspect tokens.
//
// The identity of a caller comes from the token it presents — and not
// from the body of the request. So a body that names an operator is
// refused, like any other caller that says nothing.
func TestAuthorizeRefusesACallerThatNamesADemoOperator(t *testing.T) {
	srv := NewServer(config.Config{
		OidcIssuer:           "https://control-test.craft.dev",
		OidcSigningKey:       []byte("test-signing-key-256bit-verified"),
		WebhookSigningSecret: []byte("test-webhook-hmac-secret-256bit"),
		IngestToken:          "test-ingest-bearer-token",
	})

	body := `{"clientId":"craft-web-os","redirectUri":"http://localhost:3000/auth/callback",` +
		`"codeChallenge":"abcdefghijklmnopqrstuvwxyz0123456789ABCDEFG","demoUserId":"usr-mina"}`

	req := httptest.NewRequest(http.MethodPost, "/api/control-plane/oauth/authorize", strings.NewReader(body))
	req.Header.Set("Content-Type", "application/json")
	rec := httptest.NewRecorder()
	srv.Handler().ServeHTTP(rec, req)

	if rec.Code != http.StatusUnauthorized {
		t.Fatalf("the caller that names an operator is refused: %d %s", rec.Code, rec.Body.String())
	}

	// And no code is handed out — so there is nothing to exchange for a
	// token.
	var answer struct {
		Code string `json:"code"`
	}
	if err := json.Unmarshal(rec.Body.Bytes(), &answer); err != nil {
		t.Fatalf("the answer is not JSON: %v", err)
	}
	if answer.Code != "" {
		t.Fatalf("a code was handed out anyway: %s", answer.Code)
	}
}

// A caller that says nothing is refused.
func TestAuthorizeRefusesACallerThatSaysNothing(t *testing.T) {
	srv := NewServer(config.Config{
		OidcIssuer:           "https://control-test.craft.dev",
		OidcSigningKey:       []byte("test-signing-key-256bit-verified"),
		WebhookSigningSecret: []byte("test-webhook-hmac-secret-256bit"),
		IngestToken:          "test-ingest-bearer-token",
	})

	body := `{"clientId":"craft-web-os","redirectUri":"http://localhost:3000/auth/callback",` +
		`"codeChallenge":"abcdefghijklmnopqrstuvwxyz0123456789ABCDEFG"}`

	req := httptest.NewRequest(http.MethodPost, "/api/control-plane/oauth/authorize", strings.NewReader(body))
	req.Header.Set("Content-Type", "application/json")
	rec := httptest.NewRecorder()
	srv.Handler().ServeHTTP(rec, req)

	if rec.Code != http.StatusUnauthorized {
		t.Fatalf("a caller that says nothing is not refused: %d", rec.Code)
	}
}

// A demo operator that is not one of the workspace is refused.
func TestAuthorizeRefusesADemoOperatorThatIsNotOne(t *testing.T) {
	srv := NewServer(config.Config{
		OidcIssuer:           "https://control-test.craft.dev",
		OidcSigningKey:       []byte("test-signing-key-256bit-verified"),
		WebhookSigningSecret: []byte("test-webhook-hmac-secret-256bit"),
		IngestToken:          "test-ingest-bearer-token",
	})

	body := `{"clientId":"craft-web-os","redirectUri":"http://localhost:3000/auth/callback",` +
		`"codeChallenge":"abcdefghijklmnopqrstuvwxyz0123456789ABCDEFG","demoUserId":"usr-not-real"}`

	req := httptest.NewRequest(http.MethodPost, "/api/control-plane/oauth/authorize", strings.NewReader(body))
	req.Header.Set("Content-Type", "application/json")
	rec := httptest.NewRecorder()
	srv.Handler().ServeHTTP(rec, req)

	if rec.Code != http.StatusUnauthorized {
		t.Fatalf("a demo operator that is not one is not refused: %d", rec.Code)
	}
}
