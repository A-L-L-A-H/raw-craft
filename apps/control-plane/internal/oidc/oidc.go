package oidc

import (
	"crypto/hmac"
	"crypto/rand"
	"crypto/sha256"
	"crypto/subtle"
	"encoding/base64"
	"encoding/hex"
	"encoding/json"
	"errors"
	"net/url"
	"strings"
	"sync"
	"time"

	"github.com/craft-universe/craft-control-plane/internal/contracts"
)

type Principal struct {
	ID    string `json:"id"`
	Email string `json:"email"`
	Name  string `json:"name"`
	Role  string `json:"role"`
}

type Claims struct {
	Iss   string `json:"iss"`
	Sub   string `json:"sub"`
	Aud   string `json:"aud"`
	Jti   string `json:"jti"`
	Email string `json:"email"`
	Name  string `json:"name"`
	Role  string `json:"role"`
	Scope string `json:"scope"`
	Iat   int64  `json:"iat"`
	Exp   int64  `json:"exp"`
}

type authCodeRecord struct {
	Code          string
	ClientID      string
	RedirectURI   string
	CodeChallenge string
	Scope         string
	User          Principal
	ExpiresAt     time.Time
}

type Provider struct {
	mu         sync.RWMutex
	issuer     string
	signingKey []byte
	codes      map[string]authCodeRecord
	revoked    map[string]time.Time
}

func NewProvider(issuer string, signingKey []byte) *Provider {
	return &Provider{
		issuer:     strings.TrimRight(issuer, "/"),
		signingKey: append([]byte(nil), signingKey...),
		codes:      make(map[string]authCodeRecord),
		revoked:    make(map[string]time.Time),
	}
}

func (p *Provider) Discovery() map[string]any {
	return map[string]any{
		"issuer":                 p.issuer,
		"authorization_endpoint": p.issuer + "/oauth/authorize",
		"token_endpoint":         p.issuer + "/oauth/token",
		"userinfo_endpoint":      p.issuer + "/oauth/userinfo",
		"revocation_endpoint":    p.issuer + "/oauth/revoke",
		// The document says where a token may be asked about, so a
		// resource server can find the endpoint the plane implements.
		"introspection_endpoint":           p.issuer + "/oauth/introspect",
		"jwks_uri":                         p.issuer + "/.well-known/jwks.json",
		"response_types_supported":         []string{"code"},
		"grant_types_supported":            []string{"authorization_code"},
		"code_challenge_methods_supported": []string{"S256"},
		"scopes_supported": []string{
			"openid", "profile", "craft:role", "craft:brain:read", "craft:brain:write", "craft:otel:write",
		},
	}
}

func (p *Provider) JWKS() map[string]any {
	return map[string]any{
		"keys": []map[string]string{
			{
				"kid": "craft-go-control-plane-1",
				"kty": "oct",
				"alg": "HS256",
				"use": "sig",
			},
		},
	}
}

func randomHex(n int) string {
	b := make([]byte, n)
	_, _ = rand.Read(b)
	return hex.EncodeToString(b)
}

func computePkceS256(verifier string) string {
	sum := sha256.Sum256([]byte(verifier))
	return base64.RawURLEncoding.EncodeToString(sum[:])
}

// validateRedirectURI refuses a redirect that is not one the browser may
// follow.
//
// The scheme has to be one the browser can be sent back to, and the
// address has to be an absolute one, or the code would be handed to
// whoever answered the request.
//
// The scheme of the workspace is allowed, because four of the five clients
// of the contract register it — the mobile client, the desktop client,
// the coding agent and the server gateway. It was refused here, so those
// four clients could never obtain a code, while the edge worker handed
// them one.
//
// The plain http is only allowed on the local machine, because the
// address of the callback of a client of the contract is the loopback of
// the machine that runs it.
func validateRedirectURI(rawURI string) bool {
	parsed, err := url.Parse(strings.TrimSpace(rawURI))
	if err != nil || parsed.Scheme == "" {
		return false
	}
	switch strings.ToLower(parsed.Scheme) {
	case "craft":
		return parsed.Opaque != "" || parsed.Host != "" || parsed.Path != ""
	case "https":
		return parsed.Host != ""
	case "http":
		host := parsed.Hostname()
		return host == "localhost" || host == "127.0.0.1" || host == "::1"
	default:
		return false
	}
}

func (p *Provider) IssueAuthorizationCode(clientID, redirectURI, challenge, method, scope string, user Principal) (string, error) {
	// The values are trimmed once, and the trimmed ones are kept.
	//
	// They used to be trimmed for the check and the raw ones were stored —
	// so a code that was issued for a padded client id could never be
	// redeemed, because the redemption compared the texts as they were.
	clientID = strings.TrimSpace(clientID)
	redirectURI = strings.TrimSpace(redirectURI)
	challenge = strings.TrimSpace(challenge)
	if clientID == "" || redirectURI == "" {
		return "", errors.New("clientId and redirectUri are required")
	}
	if method != "" && method != "S256" {
		return "", errors.New("only PKCE S256 code_challenge_method is supported")
	}
	// A challenge of a SHA-256 digest is forty three characters at least, so
	// a shorter one cannot have come from a proper derivation.
	if len(strings.TrimSpace(challenge)) < 32 {
		return "", errors.New("valid PKCE S256 code_challenge is required")
	}
	// Only a client the contract declares may be authorized, so a code can
	// never be issued for a client that was made up.
	client, allowed := contracts.AllowedOidcClient(clientID)
	if !allowed {
		return "", errors.New("unknown OIDC client_id " + clientID)
	}
	if !validateRedirectURI(redirectURI) {
		return "", errors.New("invalid redirect_uri scheme")
	}
	// The client is sent back to an address the contract gives it, so the
	// code cannot be handed to somebody else.
	if !contracts.RedirectUriAllowed(client.ClientID, redirectURI) {
		return "", errors.New("redirect_uri is not registered for this client")
	}

	if strings.TrimSpace(scope) == "" {
		scope = "openid profile craft:role"
	}
	// The client is only granted the scopes the contract gives it.
	allowedScopes := make(map[string]bool, len(client.AllowedScopes))
	for _, s := range client.AllowedScopes {
		allowedScopes[s] = true
	}
	granted := make([]string, 0, 4)
	for _, s := range strings.Fields(scope) {
		if allowedScopes[s] {
			granted = append(granted, s)
		}
	}
	if len(granted) == 0 {
		granted = append(granted, client.AllowedScopes[0])
	}
	scope = strings.Join(granted, " ")

	code := "craft_code_" + randomHex(16)
	p.mu.Lock()
	p.sweepExpiredLocked()
	p.codes[code] = authCodeRecord{
		Code:          code,
		ClientID:      clientID,
		RedirectURI:   redirectURI,
		CodeChallenge: challenge,
		Scope:         scope,
		User:          user,
		ExpiresAt:     time.Now().Add(5 * time.Minute),
	}
	p.mu.Unlock()
	return code, nil
}

func (p *Provider) SignJWT(c Claims) (string, error) {
	headerBytes, _ := json.Marshal(map[string]string{"alg": "HS256", "typ": "JWT", "kid": "craft-go-control-plane-1"})
	payloadBytes, err := json.Marshal(c)
	if err != nil {
		return "", err
	}
	signingInput := base64.RawURLEncoding.EncodeToString(headerBytes) + "." + base64.RawURLEncoding.EncodeToString(payloadBytes)
	mac := hmac.New(sha256.New, p.signingKey)
	mac.Write([]byte(signingInput))
	sig := base64.RawURLEncoding.EncodeToString(mac.Sum(nil))
	return signingInput + "." + sig, nil
}

func (p *Provider) ExchangeCode(code, clientID, redirectURI, verifier string) (map[string]any, error) {
	p.mu.Lock()
	rec, ok := p.codes[code]
	if ok {
		delete(p.codes, code)
	}
	p.mu.Unlock()

	if !ok {
		return nil, errors.New("invalid, expired, or already consumed authorization code")
	}
	if time.Now().After(rec.ExpiresAt) {
		return nil, errors.New("authorization code expired")
	}
	if rec.ClientID != clientID || rec.RedirectURI != redirectURI {
		return nil, errors.New("clientId or redirectUri mismatch")
	}
	computed := computePkceS256(verifier)
	if subtle.ConstantTimeCompare([]byte(computed), []byte(rec.CodeChallenge)) != 1 {
		return nil, errors.New("PKCE S256 code_verifier mismatch")
	}

	now := time.Now().Unix()
	accessClaims := Claims{
		Iss:   p.issuer,
		Sub:   rec.User.ID,
		Aud:   rec.ClientID,
		Jti:   "at_" + randomHex(12),
		Email: rec.User.Email,
		Name:  rec.User.Name,
		Role:  rec.User.Role,
		Scope: rec.Scope,
		Iat:   now,
		Exp:   now + 3600,
	}
	accessToken, err := p.SignJWT(accessClaims)
	if err != nil {
		return nil, err
	}
	idClaims := accessClaims
	idClaims.Jti = "id_" + randomHex(12)
	idToken, err := p.SignJWT(idClaims)
	if err != nil {
		return nil, err
	}

	return map[string]any{
		"token_type":   "Bearer",
		"expires_in":   3600,
		"scope":        rec.Scope,
		"access_token": accessToken,
		"id_token":     idToken,
	}, nil
}

func (p *Provider) VerifyJWT(token string) (*Claims, error) {
	parts := strings.Split(token, ".")
	if len(parts) != 3 {
		return nil, errors.New("malformed JWT")
	}
	signingInput := parts[0] + "." + parts[1]
	mac := hmac.New(sha256.New, p.signingKey)
	mac.Write([]byte(signingInput))
	expectedSig := base64.RawURLEncoding.EncodeToString(mac.Sum(nil))
	if subtle.ConstantTimeCompare([]byte(expectedSig), []byte(parts[2])) != 1 {
		return nil, errors.New("invalid JWT signature")
	}
	rawPayload, err := base64.RawURLEncoding.DecodeString(parts[1])
	if err != nil {
		return nil, errors.New("invalid JWT payload encoding")
	}
	var claims Claims
	if err := json.Unmarshal(rawPayload, &claims); err != nil {
		return nil, errors.New("invalid JWT claims JSON")
	}
	// The deadline has to be there.
	//
	// It used to be checked against the clock, and a token without one
	// compared as a moment that has passed — so a token that carried no
	// deadline at all was refused by accident, not by rule.
	if claims.Exp <= 0 {
		return nil, errors.New("JWT has no deadline")
	}
	if time.Now().Unix() >= claims.Exp {
		return nil, errors.New("JWT expired")
	}

	// The issuer has to be this one.
	//
	// It used to be checked never — so a token that was signed with the
	// same key for another issuer was taken as one of this issuer.
	if claims.Iss != p.issuer {
		return nil, errors.New("JWT was issued by another issuer")
	}

	// The audience has to be a client the contract declares.
	//
	// It used to be checked never — so a token that was signed with the
	// same key for another audience was taken as one of this audience.
	if _, allowed := contracts.AllowedOidcClient(strings.TrimSpace(claims.Aud)); !allowed {
		return nil, errors.New("JWT was issued for another audience")
	}

	p.mu.RLock()
	_, isRevoked := p.revoked[claims.Jti]
	p.mu.RUnlock()
	if isRevoked {
		return nil, errors.New("JWT has been revoked")
	}
	return &claims, nil
}

func (p *Provider) Revoke(jti string) {
	p.mu.Lock()
	p.sweepRevokedLocked()
	p.revoked[jti] = time.Now().UTC()
	p.mu.Unlock()
}

// sweepExpiredLocked throws away the codes that have passed.
//
// The codes used to be thrown away only when they were redeemed — so the
// map grew with every authorization, and a flood of them grew it without
// end.
//
// The caller holds the lock.
func (p *Provider) sweepExpiredLocked() {
	now := time.Now()
	for code, record := range p.codes {
		if now.After(record.ExpiresAt) {
			delete(p.codes, code)
		}
	}
}

// sweepRevokedLocked throws away the tokens that were revoked long ago.
//
// They used to be kept for ever — so the map grew with every revocation.
//
// The caller holds the lock.
func (p *Provider) sweepRevokedLocked() {
	cutoff := time.Now().Add(-24 * time.Hour)
	for jti, revokedAt := range p.revoked {
		if revokedAt.Before(cutoff) {
			delete(p.revoked, jti)
		}
	}
}
