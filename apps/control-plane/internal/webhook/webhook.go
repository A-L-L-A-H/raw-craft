package webhook

import (
	"crypto/hmac"
	"crypto/rand"
	"crypto/sha256"
	"encoding/hex"
	"encoding/json"
	"errors"
	"net/netip"
	"net/url"
	"strconv"
	"strings"
	"sync"
	"time"

	"github.com/craft-universe/craft-control-plane/internal/contracts"
)

type Endpoint struct {
	ID          string   `json:"id"`
	WorkspaceID string   `json:"workspaceId"`
	URL         string   `json:"url"`
	Events      []string `json:"events"`
	Active      bool     `json:"active"`
	CreatedAt   string   `json:"createdAt"`
	secret      string
}

type Delivery struct {
	ID             string `json:"id"`
	EndpointID     string `json:"endpointId,omitempty"`
	Direction      string `json:"direction"`
	Source         string `json:"source"`
	EventType      string `json:"eventType"`
	SignatureValid bool   `json:"signatureValid"`
	StatusCode     int    `json:"statusCode"`
	PayloadJSON    string `json:"payloadJson"`
	CreatedAt      string `json:"createdAt"`
}

type Hub struct {
	mu           sync.RWMutex
	masterSecret []byte
	endpoints    []Endpoint
	deliveries   []Delivery
}

func NewHub(masterSecret []byte) *Hub {
	return &Hub{
		masterSecret: append([]byte(nil), masterSecret...),
	}
}

func randomHex(n int) string {
	b := make([]byte, n)
	_, _ = rand.Read(b)
	return hex.EncodeToString(b)
}

// ValidateSafeWebhookURL enforces HTTPS and rejects loopback, RFC1918 private networks,
// link-local cloud metadata addresses (169.254.169.254), and internal domains.
func ValidateSafeWebhookURL(raw string) error {
	parsed, err := url.Parse(strings.TrimSpace(raw))
	if err != nil {
		return errors.New("invalid webhook URL")
	}
	if parsed.Scheme != "https" {
		return errors.New("webhook URL must use https://")
	}
	host := strings.ToLower(parsed.Hostname())
	if host == "" || host == "localhost" || strings.HasSuffix(host, ".local") || strings.HasSuffix(host, ".internal") {
		return errors.New("blocked localhost or internal hostname for webhook")
	}
	if addr, parseErr := netip.ParseAddr(host); parseErr == nil {
		if addr.IsLoopback() || addr.IsPrivate() || addr.IsLinkLocalUnicast() || addr.IsLinkLocalMulticast() || addr.IsUnspecified() {
			return errors.New("blocked private, loopback, or link-local IP address for webhook")
		}
	}
	return nil
}

func SignPayload(secret []byte, timestamp, rawBody string) string {
	mac := hmac.New(sha256.New, secret)
	mac.Write([]byte(timestamp + "." + rawBody))
	return "sha256=" + hex.EncodeToString(mac.Sum(nil))
}

// VerifySignature checks the signature of an inbound webhook.
//
// The timestamp is part of what is signed, but it is also checked against
// the clock: a signature that was captured earlier would otherwise be
// accepted for ever, because it stays valid.
func VerifySignature(secret []byte, timestamp, rawBody, signatureHeader string) bool {
	seconds, err := strconv.ParseInt(strings.TrimSpace(timestamp), 10, 64)
	if err != nil {
		return false
	}
	skew := int64(contracts.WebhookReplaySkewSeconds())
	now := time.Now().Unix()
	if seconds > now+skew || seconds < now-skew {
		return false
	}
	expected := SignPayload(secret, timestamp, rawBody)
	return hmac.Equal([]byte(expected), []byte(strings.TrimSpace(signatureHeader)))
}

func (h *Hub) Register(workspaceID, targetURL string, events []string) (Endpoint, string, error) {
	if err := ValidateSafeWebhookURL(targetURL); err != nil {
		return Endpoint{}, "", err
	}
	if len(events) == 0 {
		events = []string{"brain.task.synced"}
	}
	secret := "whsec_" + randomHex(20)
	ep := Endpoint{
		ID:          "wh_" + randomHex(8),
		WorkspaceID: workspaceID,
		URL:         strings.TrimSpace(targetURL),
		Events:      events,
		Active:      true,
		CreatedAt:   time.Now().UTC().Format(time.RFC3339),
		secret:      secret,
	}
	h.mu.Lock()
	h.endpoints = append([]Endpoint{ep}, h.endpoints...)
	h.mu.Unlock()
	return ep, secret[:12] + "...", nil
}

func (h *Hub) ListEndpoints(workspaceID string) []Endpoint {
	h.mu.RLock()
	defer h.mu.RUnlock()
	out := make([]Endpoint, 0, len(h.endpoints))
	for _, ep := range h.endpoints {
		if workspaceID == "" || ep.WorkspaceID == workspaceID {
			out = append(out, ep)
		}
	}
	return out
}

func (h *Hub) Dispatch(workspaceID, eventType string, payload map[string]any) ([]Delivery, string, string) {
	rawBytes, _ := json.Marshal(payload)
	rawBody := string(rawBytes)
	ts := time.Now().UTC().Format(time.RFC3339)
	masterSig := SignPayload(h.masterSecret, ts, rawBody)

	h.mu.Lock()
	defer h.mu.Unlock()

	var created []Delivery
	for _, ep := range h.endpoints {
		if !ep.Active || ep.WorkspaceID != workspaceID {
			continue
		}
		d := Delivery{
			ID:             "del_" + randomHex(8),
			EndpointID:     ep.ID,
			Direction:      "outbound",
			Source:         ep.URL,
			EventType:      eventType,
			SignatureValid: true,
			StatusCode:     202,
			PayloadJSON:    rawBody,
			CreatedAt:      ts,
		}
		h.deliveries = append([]Delivery{d}, h.deliveries...)
		created = append(created, d)
	}
	if len(h.deliveries) > 200 {
		h.deliveries = h.deliveries[:200]
	}
	return created, masterSig, ts
}

func (h *Hub) ReceiveInbound(source, eventType, timestamp, sigHeader, rawBody string) (Delivery, error) {
	valid := VerifySignature(h.masterSecret, timestamp, rawBody, sigHeader)
	status := 200
	if !valid {
		status = 401
	}
	d := Delivery{
		ID:             "del_" + randomHex(8),
		Direction:      "inbound",
		Source:         source,
		EventType:      eventType,
		SignatureValid: valid,
		StatusCode:     status,
		PayloadJSON:    rawBody,
		CreatedAt:      time.Now().UTC().Format(time.RFC3339),
	}
	h.mu.Lock()
	h.deliveries = append([]Delivery{d}, h.deliveries...)
	h.mu.Unlock()
	if !valid {
		return d, errors.New("invalid HMAC-SHA256 webhook signature")
	}
	return d, nil
}

func (h *Hub) ListDeliveries(limit int) []Delivery {
	h.mu.RLock()
	defer h.mu.RUnlock()
	if limit <= 0 || limit > len(h.deliveries) {
		limit = len(h.deliveries)
	}
	out := make([]Delivery, limit)
	copy(out, h.deliveries[:limit])
	return out
}
