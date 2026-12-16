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

// A webhook is of one workspace.
//
// The name of the workspace was taken as it was — so a caller could
// register a webhook in a workspace of its own making, and the
// deliveries of that workspace would be a secret nobody had to keep:
// they were written, and no list of any workspace showed them, and
// nothing could reach them.
func TestAWebhookIsOfOneWorkspace(t *testing.T) {
	srv := NewServer(config.Config{
		OidcIssuer:           "https://control-test.craft.dev",
		OidcSigningKey:       []byte("test-signing-key-256bit-verified"),
		WebhookSigningSecret: []byte("test-webhook-hmac-secret-256bit"),
		IngestToken:          "test-ingest-bearer-token",
	})
	token := adminToken(t, srv)

	body := `{"workspaceId":"ws-not-this-one","url":"https://hooks.example.com/x","events":["brain.task.synced"]}`
	req := httptest.NewRequest(http.MethodPost, "/api/control-plane/webhooks/endpoints", strings.NewReader(body))
	req.Header.Set("Content-Type", "application/json")
	req.Header.Set("Authorization", "Bearer "+token)
	rec := httptest.NewRecorder()
	srv.Handler().ServeHTTP(rec, req)

	if rec.Code != http.StatusForbidden {
		t.Fatalf("a webhook of a workspace of no workspace is refused: %d %s", rec.Code, rec.Body.String())
	}

	var answer struct {
		Code string `json:"code"`
	}
	if err := json.Unmarshal(rec.Body.Bytes(), &answer); err != nil {
		t.Fatalf("the refusal is written as JSON: %v", err)
	}
	if answer.Code != "WORKSPACE_FORBIDDEN" {
		t.Fatalf("the refusal says what kind of refusal it is: %s", rec.Body.String())
	}
}

// The deliveries are of one workspace.
//
// The name of the workspace was taken as it was — so a caller could send
// the deliveries of a workspace of its own making.
func TestTheDeliveriesAreOfOneWorkspace(t *testing.T) {
	srv := NewServer(config.Config{
		OidcIssuer:           "https://control-test.craft.dev",
		OidcSigningKey:       []byte("test-signing-key-256bit-verified"),
		WebhookSigningSecret: []byte("test-webhook-hmac-secret-256bit"),
		IngestToken:          "test-ingest-bearer-token",
	})
	token := adminToken(t, srv)

	body := `{"workspaceId":"ws-not-this-one","eventType":"brain.task.synced","payload":{"marker":"LEAK"}}`
	req := httptest.NewRequest(http.MethodPost, "/api/control-plane/webhooks/dispatch", strings.NewReader(body))
	req.Header.Set("Content-Type", "application/json")
	req.Header.Set("Authorization", "Bearer "+token)
	rec := httptest.NewRecorder()
	srv.Handler().ServeHTTP(rec, req)

	if rec.Code != http.StatusForbidden {
		t.Fatalf("a delivery of a workspace of no workspace is refused: %d %s", rec.Code, rec.Body.String())
	}
}

// A webhook of a workspace that is there is still written.
//
// The rule refuses a workspace that is of no workspace — so a caller
// that names a workspace that is there is not refused by mistake.
func TestAWebhookOfAWorkspaceThatIsThereIsStillWritten(t *testing.T) {
	srv := NewServer(config.Config{
		OidcIssuer:           "https://control-test.craft.dev",
		OidcSigningKey:       []byte("test-signing-key-256bit-verified"),
		WebhookSigningSecret: []byte("test-webhook-hmac-secret-256bit"),
		IngestToken:          "test-ingest-bearer-token",
	})
	token := adminToken(t, srv)

	body := `{"workspaceId":"ws-studio-zero","url":"https://hooks.example.com/x","events":["brain.task.synced"]}`
	req := httptest.NewRequest(http.MethodPost, "/api/control-plane/webhooks/endpoints", strings.NewReader(body))
	req.Header.Set("Content-Type", "application/json")
	req.Header.Set("Authorization", "Bearer "+token)
	rec := httptest.NewRecorder()
	srv.Handler().ServeHTTP(rec, req)

	if rec.Code != http.StatusCreated {
		t.Fatalf("a webhook of a workspace that is there is written: %d %s", rec.Code, rec.Body.String())
	}
}

// The list of the workspaces is the one of the contract.
//
// The control plane has no database of its own — so it reads the
// workspaces of the contract, which is what the database of the data
// plane was seeded from. So the two planes hold to the same list.
func TestTheListOfTheWorkspacesIsTheOneOfTheContract(t *testing.T) {
	ids := contracts.KnownWorkspaceIDs()
	if len(ids) == 0 {
		t.Fatal("the contract holds the workspaces")
	}

	for _, id := range ids {
		if !contracts.WorkspaceKnown(id) {
			t.Fatalf("the workspace %q is of this workspace", id)
		}
	}

	if contracts.WorkspaceKnown("ws-not-this-one") {
		t.Fatal("a workspace of no workspace is not of this workspace")
	}
	if contracts.WorkspaceKnown("") {
		t.Fatal("no name is not the name of a workspace")
	}
}

// adminToken signs a token of an administrator, so a route that asks
// for a privileged role lets it through.
func adminToken(t *testing.T, srv *Server) string {
	t.Helper()
	provider := oidc.NewProvider("https://control-test.craft.dev", []byte("test-signing-key-256bit-verified"))
	token, err := provider.SignJWT(oidc.Claims{
		Iss:  "https://control-test.craft.dev",
		Sub:  "usr-mina",
		Aud:  "craft-web-os",
		Jti:  "jti-admin-test",
		Role: "Admin",
		Iat:  time.Now().Unix(),
		Exp:  time.Now().Add(time.Hour).Unix(),
	})
	if err != nil {
		t.Fatalf("the token is signed: %v", err)
	}
	return token
}
