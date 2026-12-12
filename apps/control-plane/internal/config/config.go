package config

import (
	"crypto/rand"
	"encoding/hex"
	"os"
	"strings"
)

// Config holds server-side environment configuration for the Go Control Plane.
// Secrets are strictly loaded from environment variables with ephemeral crypto fallbacks in local dev.
type Config struct {
	Port                 string
	OidcIssuer           string
	OidcSigningKey       []byte
	WebhookSigningSecret []byte
	IngestToken          string
}

func randomSecretHex(byteLen int) []byte {
	buf := make([]byte, byteLen)
	if _, err := rand.Read(buf); err != nil {
		panic("failed to generate ephemeral cryptographic key: " + err.Error())
	}
	return []byte(hex.EncodeToString(buf))
}

func Load() Config {
	port := strings.TrimSpace(os.Getenv("CRAFT_CONTROL_PLANE_PORT"))
	if port == "" {
		port = strings.TrimSpace(os.Getenv("PORT"))
	}
	if port == "" {
		port = "8080"
	}

	issuer := strings.TrimSpace(os.Getenv("OIDC_ISSUER"))
	if issuer == "" {
		issuer = "http://localhost:" + port + "/api/control-plane"
	}

	signingKey := []byte(strings.TrimSpace(os.Getenv("OIDC_SIGNING_KEY")))
	if len(signingKey) == 0 {
		signingKey = randomSecretHex(32)
	}

	webhookSecret := []byte(strings.TrimSpace(os.Getenv("WEBHOOK_SIGNING_SECRET")))
	if len(webhookSecret) == 0 {
		webhookSecret = randomSecretHex(32)
	}

	return Config{
		Port:                 port,
		OidcIssuer:           strings.TrimRight(issuer, "/"),
		OidcSigningKey:       signingKey,
		WebhookSigningSecret: webhookSecret,
		IngestToken:          strings.TrimSpace(os.Getenv("CRAFT_INGEST_TOKEN")),
	}
}
