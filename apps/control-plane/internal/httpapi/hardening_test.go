package httpapi

import (
	"encoding/json"
	"net/http"
	"net/http/httptest"
	"strings"
	"testing"
	"time"

	"github.com/craft-universe/craft-control-plane/internal/config"
	"github.com/craft-universe/craft-control-plane/internal/contracts"
	"github.com/craft-universe/craft-control-plane/internal/oidc"
)

// TestTheRoutesThatReadTheStateOfTheWorkspaceAskForACaller
//
// The summary of the telemetry, the tasks of the brain and the status of
// the brain read the work of the workspace: its titles, its owners and its
// hashes. They used to answer without asking who the caller was, and the
// data plane forwards exactly those paths to the control plane.
func TestTheRoutesThatReadTheStateOfTheWorkspaceAskForACaller(t *testing.T) {
	server := NewServer(config.Config{
		OidcIssuer:           "https://control-test.craft.dev",
		OidcSigningKey:       []byte("test-signing-key-256bit-verified"),
		WebhookSigningSecret: []byte("test-webhook-hmac-secret-256bit"),
		IngestToken:          "test-ingest-bearer-token",
	})
	handler := server.Handler()

	for _, path := range []string{
		"/api/control-plane/v1/dx/summary",
		"/api/control-plane/v1/brain/sync/pull",
		"/api/control-plane/v1/brain/status",
	} {
		req := httptest.NewRequest(http.MethodGet, path, nil)
		rec := httptest.NewRecorder()
		handler.ServeHTTP(rec, req)
		if rec.Code != http.StatusUnauthorized {
			t.Errorf("%s answered %d to an anonymous caller, expected 401", path, rec.Code)
		}
	}
}

// TestTheRoutesThatArePublicStayPublic
//
// The health of the plane and the documents a client needs before it can
// sign in are public by design.
func TestTheRoutesThatArePublicStayPublic(t *testing.T) {
	server := NewServer(config.Config{
		OidcIssuer:           "https://control-test.craft.dev",
		OidcSigningKey:       []byte("test-signing-key-256bit-verified"),
		WebhookSigningSecret: []byte("test-webhook-hmac-secret-256bit"),
		IngestToken:          "test-ingest-bearer-token",
	})
	handler := server.Handler()

	for _, path := range []string{
		"/health",
		"/api/control-plane/.well-known/openid-configuration",
		"/api/control-plane/.well-known/jwks.json",
	} {
		req := httptest.NewRequest(http.MethodGet, path, nil)
		rec := httptest.NewRecorder()
		handler.ServeHTTP(rec, req)
		if rec.Code == http.StatusUnauthorized {
			t.Errorf("%s refuses an anonymous caller, but it is public by design", path)
		}
	}
}

// TestOnlyAClientTheContractDeclaresMayBeAuthorized
//
// The control plane used to issue a code for any client that asked, with
// any scope it asked for.
func TestOnlyAClientTheContractDeclaresMayBeAuthorized(t *testing.T) {
	provider := oidc.NewProvider("https://control-test.craft.dev", []byte("test-signing-key-256bit-verified"))
	user := oidc.Principal{ID: "usr-1", Email: "a@craft.dev", Name: "A", Role: "Operator"}

	// A client the contract declares.
	if _, err := provider.IssueAuthorizationCode(
		"craft-web-os",
		"http://localhost:3000/auth/callback",
		strings.Repeat("a", 43),
		"S256",
		"openid profile craft:role",
		user,
	); err != nil {
		t.Errorf("a client the contract declares was refused: %v", err)
	}

	// A client nobody declared.
	if _, err := provider.IssueAuthorizationCode(
		"a-client-that-was-made-up",
		"http://localhost:3000/auth/callback",
		strings.Repeat("a", 43),
		"S256",
		"openid",
		user,
	); err == nil {
		t.Error("a code was issued for a client the contract does not declare")
	}
}

// TestAChallengeTooShortIsRefused
//
// The challenge of a SHA-256 derivation is forty three characters, so a
// shorter one cannot have come from a proper derivation.
func TestAChallengeTooShortIsRefused(t *testing.T) {
	provider := oidc.NewProvider("https://control-test.craft.dev", []byte("test-signing-key-256bit-verified"))
	user := oidc.Principal{ID: "usr-1", Email: "a@craft.dev", Name: "A", Role: "Operator"}

	for _, challenge := range []string{"", "short", strings.Repeat("a", 16), strings.Repeat("a", 31)} {
		if _, err := provider.IssueAuthorizationCode(
			"craft-web-os",
			"http://localhost:3000/auth/callback",
			challenge,
			"S256",
			"openid",
			user,
		); err == nil {
			t.Errorf("a challenge of %d characters was accepted", len(challenge))
		}
	}
}

// TestARedirectTheBrowserCannotFollowIsRefused
func TestARedirectTheBrowserCannotFollowIsRefused(t *testing.T) {
	provider := oidc.NewProvider("https://control-test.craft.dev", []byte("test-signing-key-256bit-verified"))
	user := oidc.Principal{ID: "usr-1", Email: "a@craft.dev", Name: "A", Role: "Operator"}

	for _, redirect := range []string{
		"javascript:alert(1)",
		"data:text/html,<script>alert(1)</script>",
		"file:///etc/passwd",
		"/relative/path",
		"not a url at all",
	} {
		if _, err := provider.IssueAuthorizationCode(
			"craft-web-os",
			redirect,
			strings.Repeat("a", 43),
			"S256",
			"openid",
			user,
		); err == nil {
			t.Errorf("the redirect %q was accepted", redirect)
		}
	}
}

// TestTheScopeOfAClientIsBoundedByTheContract
//
// The client asked for the scope that decides who may do what. It may only
// be granted the scopes the contract gives it.
func TestTheScopeOfAClientIsBoundedByTheContract(t *testing.T) {
	// The web client may not hold the scope that writes the brain.
	client, ok := contracts.AllowedOidcClient("craft-web-os")
	if !ok {
		t.Fatal("the web client is not in the contract")
	}
	for _, scope := range client.AllowedScopes {
		if scope == "craft:brain:write" {
			t.Error("the web client may write the brain, which it should not")
		}
	}
}

// TestTheIntrospectionOfATokenAnswers
//
// The document of the discovery names the endpoint of the introspection,
// and it was never implemented, so a resource server had no way of asking
// whether a token is still good.
func TestTheIntrospectionOfATokenAnswers(t *testing.T) {
	server := NewServer(config.Config{
		OidcIssuer:           "https://control-test.craft.dev",
		OidcSigningKey:       []byte("test-signing-key-256bit-verified"),
		WebhookSigningSecret: []byte("test-webhook-hmac-secret-256bit"),
		IngestToken:          "test-ingest-bearer-token",
	})
	handler := server.Handler()

	// The introspection is an oracle about a token, so it asks who the
	// caller is first.
	anonymous := httptest.NewRequest(http.MethodPost, "/api/control-plane/oauth/introspect", strings.NewReader(`{"token":"not-a-token"}`))
	anonymous.Header.Set("Content-Type", "application/json")
	anonRec := httptest.NewRecorder()
	handler.ServeHTTP(anonRec, anonymous)

	if anonRec.Code != http.StatusUnauthorized {
		t.Errorf("the introspection answered %d to an anonymous caller, expected 401", anonRec.Code)
	}

	// The token of the ingest is a service, and a service may not ask
	// whether a token is good.
	//
	// It used to be given the role of an administrator — so anybody who
	// held the shared token could reach the oracle.
	serviceReq := httptest.NewRequest(http.MethodPost, "/api/control-plane/oauth/introspect", strings.NewReader(`{"token":"not-a-token"}`))
	serviceReq.Header.Set("Content-Type", "application/json")
	serviceReq.Header.Set("Authorization", "Bearer test-ingest-bearer-token")
	serviceRec := httptest.NewRecorder()
	handler.ServeHTTP(serviceRec, serviceReq)

	if serviceRec.Code != http.StatusForbidden {
		t.Errorf("the introspection answered %d to the token of the ingest, expected 403", serviceRec.Code)
	}

	// A caller that is an administrator may ask.
	provider := oidc.NewProvider("https://control-test.craft.dev", []byte("test-signing-key-256bit-verified"))
	adminToken, err := provider.SignJWT(oidc.Claims{
		Iss:   "https://control-test.craft.dev",
		Sub:   "usr-admin",
		Aud:   "craft-web-os",
		Jti:   "jti-admin",
		Email: "admin@craft.dev",
		Name:  "Admin",
		Role:  "Admin",
		Scope: "openid craft:role",
		Iat:   time.Now().Unix(),
		Exp:   time.Now().Add(time.Hour).Unix(),
	})
	if err != nil {
		t.Fatalf("the token of the administrator could not be signed: %v", err)
	}

	// A token that is not there is not active.
	req := httptest.NewRequest(http.MethodPost, "/api/control-plane/oauth/introspect", strings.NewReader(`{"token":"not-a-token"}`))
	req.Header.Set("Content-Type", "application/json")
	req.Header.Set("Authorization", "Bearer "+adminToken)
	rec := httptest.NewRecorder()
	handler.ServeHTTP(rec, req)

	if rec.Code != http.StatusOK {
		t.Fatalf("the introspection answered %d, expected 200", rec.Code)
	}
	var out map[string]any
	if err := json.Unmarshal(rec.Body.Bytes(), &out); err != nil {
		t.Fatalf("the answer was not JSON: %v", err)
	}
	if out["active"] != false {
		t.Errorf("a token that is not there was reported as %v, expected false", out["active"])
	}

	// A token without one is refused, because there is nothing to report.
	req = httptest.NewRequest(http.MethodPost, "/api/control-plane/oauth/introspect", strings.NewReader(`{}`))
	req.Header.Set("Content-Type", "application/json")
	req.Header.Set("Authorization", "Bearer "+adminToken)
	rec = httptest.NewRecorder()
	handler.ServeHTTP(rec, req)
	if rec.Code != http.StatusBadRequest {
		t.Errorf("the introspection answered %d to a request without a token, expected 400", rec.Code)
	}
}

// TestTheLogsAreTaken
//
// The contract declares the endpoint of the logs, and it was never
// implemented, so the signal was dropped.
func TestTheLogsAreTaken(t *testing.T) {
	server := NewServer(config.Config{
		OidcIssuer:           "https://control-test.craft.dev",
		OidcSigningKey:       []byte("test-signing-key-256bit-verified"),
		WebhookSigningSecret: []byte("test-webhook-hmac-secret-256bit"),
		IngestToken:          "test-ingest-bearer-token",
	})
	handler := server.Handler()

	payload := `{"resourceLogs":[{"resource":{"attributes":[{"key":"service.name","value":{"stringValue":"craft-test"}}]},"scopeLogs":[{"logRecords":[{"severityText":"ERROR","body":{"stringValue":"something went wrong"},"traceId":"trace-1"}]}]}]}`

	req := httptest.NewRequest(http.MethodPost, "/api/control-plane/v1/logs", strings.NewReader(payload))
	req.Header.Set("Content-Type", "application/json")
	req.Header.Set("Authorization", "Bearer test-ingest-bearer-token")
	rec := httptest.NewRecorder()
	handler.ServeHTTP(rec, req)

	if rec.Code != http.StatusAccepted {
		t.Fatalf("the logs answered %d, expected 202", rec.Code)
	}
	var out map[string]any
	if err := json.Unmarshal(rec.Body.Bytes(), &out); err != nil {
		t.Fatalf("the answer was not JSON: %v", err)
	}
	if out["acceptedLogs"] != float64(1) {
		t.Errorf("the plane took %v logs, expected 1", out["acceptedLogs"])
	}

	// The log is kept, so it can be read back.
	req = httptest.NewRequest(http.MethodGet, "/api/control-plane/v1/logs", nil)
	req.Header.Set("Authorization", "Bearer test-ingest-bearer-token")
	rec = httptest.NewRecorder()
	handler.ServeHTTP(rec, req)

	if rec.Code != http.StatusOK {
		t.Fatalf("the logs were read with %d, expected 200", rec.Code)
	}
	var read map[string]any
	if err := json.Unmarshal(rec.Body.Bytes(), &read); err != nil {
		t.Fatalf("the answer was not JSON: %v", err)
	}
	logs, _ := read["logs"].([]any)
	if len(logs) != 1 {
		t.Fatalf("the plane holds %d logs, expected 1", len(logs))
	}
	first, _ := logs[0].(map[string]any)
	if first["body"] != "something went wrong" {
		t.Errorf("the log reads %v, expected the message", first["body"])
	}
	if first["severity"] != "ERROR" {
		t.Errorf("the severity reads %v, expected ERROR", first["severity"])
	}
}

// TestARedirectTheClientIsNotRegisteredForIsRefused
//
// The redirect used to be checked for its shape only, so the code was
// handed to whichever address the caller named.
func TestARedirectTheClientIsNotRegisteredForIsRefused(t *testing.T) {
	provider := oidc.NewProvider("https://control-test.craft.dev", []byte("test-signing-key-256bit-verified"))
	user := oidc.Principal{ID: "usr-1", Email: "a@craft.dev", Name: "A", Role: "Operator"}

	// An address that is not registered for the client is refused.
	for _, redirect := range []string{
		"https://attacker.example/callback",
		"http://attacker.example/cb",
	} {
		if _, err := provider.IssueAuthorizationCode(
			"craft-web-os",
			redirect,
			strings.Repeat("a", 43),
			"S256",
			"openid",
			user,
		); err == nil {
			t.Errorf("the redirect %q was accepted", redirect)
		}
	}

	// The address that is registered for the client is accepted.
	if _, err := provider.IssueAuthorizationCode(
		"craft-web-os",
		"http://localhost:3000/auth/callback",
		strings.Repeat("a", 43),
		"S256",
		"openid",
		user,
	); err != nil {
		t.Errorf("the registered redirect was refused: %v", err)
	}
}

// TestTheRevocationSaysWhenNothingWasRevoked
//
// The ingest token names no session, so nothing could be revoked for it,
// and it used to be answered with a revocation that never happened.
func TestTheRevocationSaysWhenNothingWasRevoked(t *testing.T) {
	server := NewServer(config.Config{
		OidcIssuer:           "https://control-test.craft.dev",
		OidcSigningKey:       []byte("test-signing-key-256bit-verified"),
		WebhookSigningSecret: []byte("test-webhook-hmac-secret-256bit"),
		IngestToken:          "test-ingest-bearer-token",
	})
	handler := server.Handler()

	req := httptest.NewRequest(http.MethodPost, "/api/control-plane/oauth/revoke", strings.NewReader(`{}`))
	req.Header.Set("Authorization", "Bearer test-ingest-bearer-token")
	rec := httptest.NewRecorder()
	handler.ServeHTTP(rec, req)

	if rec.Code == http.StatusOK {
		t.Error("the revocation answered 200 for a token that names no session")
	}
}
