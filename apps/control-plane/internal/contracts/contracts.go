package contracts

import (
	"crypto/sha256"
	"embed"
	"encoding/hex"
	"encoding/json"
	"fmt"
	"sort"
	"strings"
)

//go:embed bundle/*.json
var embeddedBundle embed.FS

type SchemaVersion struct {
	SchemaVersion  string            `json:"schemaVersion"`
	MasterChecksum string            `json:"masterChecksum"`
	Files          map[string]string `json:"files"`
}

type WorkspaceApp struct {
	ID       string `json:"id"`
	Path     string `json:"path"`
	Category string `json:"category"`
	Runtime  string `json:"runtime"`
	Owner    string `json:"owner"`
}

func LoadSchemaVersion() (*SchemaVersion, error) {
	raw, err := embeddedBundle.ReadFile("bundle/schema-version.json")
	if err != nil {
		return nil, fmt.Errorf("read embedded schema-version.json: %w", err)
	}
	var out SchemaVersion
	if err := json.Unmarshal(raw, &out); err != nil {
		return nil, fmt.Errorf("parse schema-version.json: %w", err)
	}
	return &out, nil
}

// VerifyBundleIntegrity verifies every embedded JSON contract against schema-version.json
// and recomputes the canonical SHA-256 masterChecksum identically to TypeScript and Rust.
func VerifyBundleIntegrity() (*SchemaVersion, error) {
	sv, err := LoadSchemaVersion()
	if err != nil {
		return nil, err
	}

	keys := make([]string, 0, len(sv.Files))
	for name := range sv.Files {
		keys = append(keys, name)
	}
	sort.Strings(keys)

	var lines []string
	for _, name := range keys {
		expected := sv.Files[name]
		raw, err := embeddedBundle.ReadFile("bundle/" + name)
		if err != nil {
			return nil, fmt.Errorf("missing embedded contract bundle/%s: %w", name, err)
		}
		sum := sha256.Sum256(raw)
		actual := hex.EncodeToString(sum[:])
		if actual != expected {
			return nil, fmt.Errorf("contract checksum mismatch for %s: expected %s got %s", name, expected, actual)
		}
		lines = append(lines, fmt.Sprintf("%s:%s", name, actual))
	}

	master := sha256.Sum256([]byte(strings.Join(lines, "\n")))
	if hex.EncodeToString(master[:]) != sv.MasterChecksum {
		return nil, fmt.Errorf("master checksum mismatch in Go embedded contracts bundle")
	}
	return sv, nil
}

// OidcClient is one client the control plane may issue a code for.
type OidcClient struct {
	ClientID      string   `json:"clientId"`
	Type          string   `json:"type"`
	AllowedScopes []string `json:"allowedScopes"`
	// RedirectUris are the addresses the client may be sent back to.
	//
	// Without them the code was handed to whichever address the caller
	// named, so a client could send it to somebody else.
	RedirectUris []string `json:"redirectUris"`
}

// ControlPlaneContract is the part of the contract the control plane reads.
type ControlPlaneContract struct {
	Oidc struct {
		Clients []OidcClient `json:"clients"`
	} `json:"oidc"`
	Webhooks struct {
		MaxReplaySkewSeconds int `json:"maxReplaySkewSeconds"`
	} `json:"webhooks"`
}

// LoadControlPlaneContract reads the contract of the control plane.
func LoadControlPlaneContract() (*ControlPlaneContract, error) {
	raw, err := embeddedBundle.ReadFile("bundle/control-plane.json")
	if err != nil {
		return nil, fmt.Errorf("read embedded control-plane.json: %w", err)
	}
	var out ControlPlaneContract
	if err := json.Unmarshal(raw, &out); err != nil {
		return nil, fmt.Errorf("parse control-plane.json: %w", err)
	}
	return &out, nil
}

// RedirectUriAllowed reports whether a client may be sent back to an
// address.
//
// A client that named no address at all is allowed any address the
// browser may follow, the way it was before the contract carried the list.
func RedirectUriAllowed(clientID string, redirectURI string) bool {
	client, ok := AllowedOidcClient(clientID)
	if !ok {
		return false
	}
	if len(client.RedirectUris) == 0 {
		return true
	}
	trimmed := strings.TrimSpace(redirectURI)
	for _, allowed := range client.RedirectUris {
		if strings.TrimSpace(allowed) == trimmed {
			return true
		}
	}
	return false
}

// AllowedOidcClient finds the client of an id, when the contract declares it.
func AllowedOidcClient(clientID string) (*OidcClient, bool) {
	contract, err := LoadControlPlaneContract()
	if err != nil {
		return nil, false
	}
	for i := range contract.Oidc.Clients {
		if contract.Oidc.Clients[i].ClientID == clientID {
			return &contract.Oidc.Clients[i], true
		}
	}
	return nil, false
}

// WebhookReplaySkewSeconds is how far the timestamp of an inbound webhook may
// be from now.
func WebhookReplaySkewSeconds() int {
	contract, err := LoadControlPlaneContract()
	if err != nil || contract.Webhooks.MaxReplaySkewSeconds <= 0 {
		return 300
	}
	return contract.Webhooks.MaxReplaySkewSeconds
}
