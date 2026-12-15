package httpapi

import (
	"encoding/json"
	"net/http"
	"net/http/httptest"
	"strings"
	"testing"

	"github.com/craft-universe/craft-control-plane/internal/config"
)

// The caller of the authorization may be a demo operator.
//
// The TypeScript plane accepts a demo operator for the bootstrap of the
// workspace, and the coding agent uses it — so the Go plane accepts it
// too. It did not, so the agent could never obtain a code from the plane
// that is deployed on its own, and every sync of the agent failed with a
// refusal it could not act on.
func TestAuthorizeAcceptsADemoOperator(t *testing.T) {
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

	if rec.Code != http.StatusCreated {
		t.Fatalf("the demo operator is refused: %d %s", rec.Code, rec.Body.String())
	}

	var answer struct {
		Code string `json:"code"`
	}
	if err := json.Unmarshal(rec.Body.Bytes(), &answer); err != nil {
		t.Fatalf("the answer is not JSON: %v", err)
	}
	if answer.Code == "" {
		t.Fatal("the answer carries no code")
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
