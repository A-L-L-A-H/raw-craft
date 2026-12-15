package webhook

import (
	"crypto/hmac"
	"crypto/rand"
	"crypto/sha256"
	"encoding/hex"
	"encoding/json"
	"errors"
	"io"
	"net/http"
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
	// Delivered says whether the endpoint answered. A status without it was
	// never observed.
	Delivered   bool   `json:"delivered"`
	PayloadJSON string `json:"payloadJson"`
	CreatedAt   string `json:"createdAt"`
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
	// The secret is given whole and once. It used to be cut short, so the
	// subscriber had no way of checking the signature of a delivery.
	return ep, secret, nil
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

// epWantsEvent reports whether an endpoint asked for an event.
//
// An endpoint that named no event at all is sent everything, the way the
// edge worker sends it.
func epWantsEvent(ep Endpoint, eventType string) bool {
	if len(ep.Events) == 0 {
		return true
	}
	for _, wanted := range ep.Events {
		if wanted == "*" || wanted == eventType {
			return true
		}
	}
	return false
}

// dispatchTimeout bounds one attempt to deliver a webhook.
const dispatchTimeout = 10 * time.Second

// dispatchClient is the client the deliveries are made with.
//
// It is a variable so a test may trust the certificate of a server of its
// own. In production it is the ordinary client.
var dispatchClient = &http.Client{Timeout: dispatchTimeout}

// dispatchAttempts is how many times a delivery is tried before it is
// given up on.
const dispatchAttempts = 3

// deliver posts a payload to an endpoint and reports what the endpoint
// answered.
//
// The webhook used to be recorded as delivered with a fixed status of 202,
// and nothing ever reached the address. The status is now the one the
// endpoint answered with, and a failure to reach it is reported as such.
func deliver(ep Endpoint, eventType, rawBody, timestamp, signature string) (int, bool) {
	client := dispatchClient
	var lastStatus int
	for attempt := 0; attempt < dispatchAttempts; attempt++ {
		req, err := http.NewRequest(http.MethodPost, ep.URL, strings.NewReader(rawBody))
		if err != nil {
			return 0, false
		}
		req.Header.Set("Content-Type", "application/json")
		req.Header.Set("X-Craft-Event", eventType)
		req.Header.Set("X-Craft-Timestamp", timestamp)
		req.Header.Set("X-Craft-Signature-256", signature)

		res, err := client.Do(req)
		if err != nil {
			continue
		}
		// The body has to be drained, or the connection is not released.
		_, _ = io.Copy(io.Discard, res.Body)
		_ = res.Body.Close()
		lastStatus = res.StatusCode
		if res.StatusCode >= 200 && res.StatusCode < 300 {
			return res.StatusCode, true
		}
		if res.StatusCode < 500 && res.StatusCode != 429 {
			// The endpoint answered and refused, so trying again would not
			// help.
			return res.StatusCode, true
		}
	}
	return lastStatus, false
}

func (h *Hub) Dispatch(workspaceID, eventType string, payload map[string]any) ([]Delivery, string, string) {
	// The timestamp of a delivery is the number of seconds since the epoch,
	// the way the edge worker writes it. It used to be a date and a time,
	// which the other plane could not read, so a signature made here was
	// refused there.
	ts := strconv.FormatInt(time.Now().UTC().Unix(), 10)

	// The body of a delivery is the envelope, the way the edge worker
	// writes it.
	//
	// It used to be the payload alone, so the two planes handed the
	// subscriber two different bodies for the same event — and the fields
	// of the event were only in one of them.
	rawBytes, _ := json.Marshal(map[string]any{
		"eventType":   eventType,
		"workspaceId": workspaceID,
		"timestamp":   ts,
		"data":        payload,
	})
	rawBody := string(rawBytes)
	masterSig := SignPayload(h.masterSecret, ts, rawBody)

	h.mu.RLock()
	targets := make([]Endpoint, 0, len(h.endpoints))
	for _, ep := range h.endpoints {
		if !ep.Active || ep.WorkspaceID != workspaceID {
			continue
		}
		// The endpoint is only sent the events it asked for.
		//
		// It used to be sent every event of the workspace, so a subscriber
		// that asked for one kind of event received another one.
		if !epWantsEvent(ep, eventType) {
			continue
		}
		targets = append(targets, ep)
	}
	h.mu.RUnlock()

	var created []Delivery
	for _, ep := range targets {
		// Each endpoint has its own secret, so the signature it receives is
		// one it can check.
		signature := SignPayload([]byte(ep.secret), ts, rawBody)
		statusCode, delivered := deliver(ep, eventType, rawBody, ts, signature)

		d := Delivery{
			ID:             "del_" + randomHex(8),
			EndpointID:     ep.ID,
			Direction:      "outbound",
			Source:         ep.URL,
			EventType:      eventType,
			SignatureValid: true,
			StatusCode:     statusCode,
			Delivered:      delivered,
			PayloadJSON:    rawBody,
			CreatedAt:      ts,
		}
		h.mu.Lock()
		h.deliveries = append([]Delivery{d}, h.deliveries...)
		h.mu.Unlock()
		created = append(created, d)
	}
	h.mu.Lock()
	if len(h.deliveries) > 200 {
		h.deliveries = h.deliveries[:200]
	}
	h.mu.Unlock()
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
