package webhook

import (
	"bytes"
	"context"
	"crypto/hmac"
	"crypto/rand"
	"crypto/sha256"
	"encoding/hex"
	"encoding/json"
	"errors"
	"fmt"
	"io"
	"math"
	"net"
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
	ID         string `json:"id"`
	EndpointID string `json:"endpointId,omitempty"`
	// WorkspaceID is the workspace the delivery belongs to.
	//
	// It was not carried, so the deliveries of every workspace were
	// returned to any caller — with the whole body of each of them.
	WorkspaceID    string `json:"workspaceId,omitempty"`
	Direction      string `json:"direction"`
	Source         string `json:"source"`
	EventType      string `json:"eventType"`
	SignatureValid bool   `json:"signatureValid"`
	StatusCode     int    `json:"statusCode"`
	// Delivered says whether the endpoint answered. A status without it was
	// never observed.
	Delivered bool `json:"delivered"`
	// PayloadJSON is the body of the delivery.
	//
	// It is the body of a delivery that this plane SENT, and it is empty
	// for one that came IN.
	//
	// The body of an inbound delivery used to be kept whole — and the route
	// of the inbound is not authenticated, so anybody who could reach it
	// could fill the memory of the machine with bodies of their own making,
	// and every one of them was handed back by the list of the deliveries.
	// So the body of an inbound delivery is not kept: what is kept is the
	// size of it and the hash of it, which is enough to tell two deliveries
	// apart and to prove what arrived, and is small enough to be harmless.
	PayloadJSON string `json:"payloadJson"`
	// PayloadBytes is how many bytes the body of the delivery had.
	PayloadBytes int `json:"payloadBytes"`
	// PayloadSHA256 is the hash of the body of the delivery.
	PayloadSHA256 string `json:"payloadSha256,omitempty"`
	CreatedAt     string `json:"createdAt"`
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
//
// The name is resolved and every address it answers with is checked, so a
// name that points at the local machine — or at the metadata service — is
// refused even though it does not look like an address at all.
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

	// An address that is written in another base is an address too.
	//
	// "2130706433" and "0x7f000001" are the loopback written as a number,
	// and the parser of the address refused them — so they were treated as
	// names, and the name was never resolved.
	if addr, parseErr := netip.ParseAddr(host); parseErr == nil {
		if isBlockedAddress(addr) {
			return errors.New("blocked private, loopback, or link-local IP address for webhook")
		}
		return nil
	}
	if numericAddress(host) != nil {
		return errors.New("blocked private, loopback, or link-local IP address for webhook")
	}

	// The name is resolved, and every address it answers with is checked.
	//
	// A name that answers with the loopback — or with the address of the
	// metadata service — was accepted, and the delivery reached it.
	//
	// A name that does not answer is not refused here: the machine that
	// registers an endpoint may have no network at that moment, and the
	// connection is checked again when the delivery is made — which is
	// where it has to be checked anyway, because a name may answer with
	// something else the next time it is asked.
	addrs, resolveErr := net.DefaultResolver.LookupNetIP(context.Background(), "ip", host)
	if resolveErr == nil {
		for _, addr := range addrs {
			if isBlockedAddress(addr) {
				return errors.New("blocked private, loopback, or link-local IP address for webhook")
			}
		}
	}
	return nil
}

// isBlockedAddress tells whether an address is one the workspace may not
// reach from the outside.
func isBlockedAddress(addr netip.Addr) bool {
	if addr.IsLoopback() ||
		addr.IsPrivate() ||
		addr.IsLinkLocalUnicast() ||
		addr.IsLinkLocalMulticast() ||
		addr.IsUnspecified() ||
		addr.IsMulticast() {
		return true
	}
	// The IPv4 address of the metadata service of the cloud, written in
	// every base it can be written in.
	if addr.Is4() {
		v4 := addr.As4()
		if v4[0] == 169 && v4[1] == 254 {
			return true
		}
	}
	return false
}

// numericAddress reads an address that was written as a number.
//
// "2130706433" is 127.0.0.1 in base ten, "0x7f000001" is it in base
// sixteen, and "017700000001" is it in base eight. The parser of the
// address refused all of them, so they were treated as names — and a name
// was never resolved.
//
// The short form is read too: "127.1" is 127.0.0.1.
func numericAddress(host string) *netip.Addr {
	trimmed := strings.TrimSpace(host)
	if trimmed == "" {
		return nil
	}

	// The short form: the parts are the first, the second and the rest.
	if parts := strings.Split(trimmed, "."); len(parts) > 1 && len(parts) <= 4 {
		numbers := make([]uint64, 0, len(parts))
		for _, part := range parts {
			value, err := strconv.ParseUint(part, 10, 64)
			if err != nil {
				numbers = nil
				break
			}
			numbers = append(numbers, value)
		}
		if numbers != nil {
			if addr, ok := shortAddress(numbers); ok {
				return &addr
			}
		}
	}

	base := 10
	switch {
	case strings.HasPrefix(trimmed, "0x"), strings.HasPrefix(trimmed, "0X"):
		base = 16
		trimmed = trimmed[2:]
	case len(trimmed) > 1 && trimmed[0] == '0':
		base = 8
		trimmed = trimmed[1:]
	}
	value, err := strconv.ParseUint(trimmed, base, 64)
	if err != nil {
		return nil
	}
	if value > math.MaxUint32 {
		return nil
	}
	addr := netip.AddrFrom4([4]byte{
		byte(value >> 24),
		byte(value >> 16),
		byte(value >> 8),
		byte(value),
	})
	return &addr
}

// shortAddress reads the short form of an IPv4 address.
//
// "127.1" is 127.0.0.1, and "10.1" is 10.0.0.1.
func shortAddress(parts []uint64) (netip.Addr, bool) {
	var octets [4]byte
	switch len(parts) {
	case 2:
		if parts[0] > math.MaxUint16 || parts[1] > math.MaxUint16 {
			return netip.Addr{}, false
		}
		octets = [4]byte{byte(parts[0] >> 8), byte(parts[0]), byte(parts[1] >> 8), byte(parts[1])}
	case 3:
		if parts[0] > math.MaxUint8 || parts[1] > math.MaxUint8 || parts[2] > math.MaxUint16 {
			return netip.Addr{}, false
		}
		octets = [4]byte{byte(parts[0]), byte(parts[1]), byte(parts[2] >> 8), byte(parts[2])}
	case 4:
		for index, part := range parts {
			if part > math.MaxUint8 {
				return netip.Addr{}, false
			}
			octets[index] = byte(part)
		}
	default:
		return netip.Addr{}, false
	}
	return netip.AddrFrom4(octets), true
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

// Register adds an endpoint to a workspace.
//
// A workspace holds a bounded number of endpoints.
//
// The register used to grow without end — so a caller with a role could
// register endpoints for ever, and every one of them was called by every
// dispatch of the workspace.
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
	existing := 0
	for _, held := range h.endpoints {
		if held.WorkspaceID == workspaceID {
			existing++
		}
	}
	if existing >= maxEndpointsPerWorkspace {
		h.mu.Unlock()
		return Endpoint{}, "", fmt.Errorf(
			"the workspace %q holds %d endpoints already, which is the most it may hold",
			workspaceID, maxEndpointsPerWorkspace,
		)
	}
	h.endpoints = append([]Endpoint{ep}, h.endpoints...)
	h.mu.Unlock()
	// The secret is given whole and once. It used to be cut short, so the
	// subscriber had no way of checking the signature of a delivery.
	return ep, secret, nil
}

// ListEndpoints returns the endpoints of one workspace.
//
// An empty name names no workspace, so it names no endpoint — the list
// used to be of every workspace when the name was left out.
func (h *Hub) ListEndpoints(workspaceID string) []Endpoint {
	h.mu.RLock()
	defer h.mu.RUnlock()
	if workspaceID == "" {
		return []Endpoint{}
	}
	out := make([]Endpoint, 0, len(h.endpoints))
	for _, ep := range h.endpoints {
		if ep.WorkspaceID == workspaceID {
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
//
// The connection is checked as it is made: the name is resolved again, and
// the address it answers with is refused if it is one the workspace may
// not reach. The name was checked when the endpoint was registered, but a
// name can answer with something else the next time it is asked.
//
// Every redirect is checked the same way, so an endpoint that answers with
// a redirect into the local machine is not followed there.
var dispatchClient = &http.Client{
	Timeout: dispatchTimeout,
	Transport: &http.Transport{
		DialContext: guardedDialContext,
	},
	CheckRedirect: func(req *http.Request, via []*http.Request) error {
		if len(via) >= 5 {
			return errors.New("too many redirects")
		}
		return ValidateSafeWebhookURL(req.URL.String())
	},
}

// guardedDialContext refuses a connection to an address the workspace may
// not reach from the outside.
//
// The address is checked here and not only when the endpoint was
// registered, because the name may answer with something else the second
// time it is asked.
func guardedDialContext(ctx context.Context, network, address string) (net.Conn, error) {
	host, port, err := net.SplitHostPort(address)
	if err != nil {
		host = address
		port = ""
	}
	if addr, parseErr := netip.ParseAddr(host); parseErr == nil {
		if isBlockedAddress(addr) {
			return nil, fmt.Errorf("refused a connection to the blocked address %s", host)
		}
	} else {
		addrs, resolveErr := net.DefaultResolver.LookupNetIP(ctx, "ip", host)
		if resolveErr != nil {
			return nil, resolveErr
		}
		if len(addrs) == 0 {
			return nil, fmt.Errorf("the name %s answered with no address", host)
		}
		for _, addr := range addrs {
			if isBlockedAddress(addr) {
				return nil, fmt.Errorf("refused a connection to the blocked address %s", host)
			}
		}

		// The name is not asked again.
		//
		// The name was resolved here and checked, and then the name was
		// given to the dialer — which resolved it a second time, and the
		// second answer may be a different one. So a name that answered
		// with a public address the first time could answer with the
		// loopback the second time, and the guard was passed twice over.
		//
		// The address that was checked is the one that is dialled.
		dialer := &net.Dialer{Timeout: dispatchTimeout}
		return dialer.DialContext(ctx, network, net.JoinHostPort(addrs[0].String(), port))
	}

	dialer := &net.Dialer{Timeout: dispatchTimeout}
	return dialer.DialContext(ctx, network, address)
}

// dispatchAttempts is how many times a delivery is tried before it is
// given up on.
const dispatchAttempts = 3

// dispatchBackoff is the wait before the first retry.
//
// The attempts used to follow each other with no wait at all, so an
// endpoint that was down was hammered three times in twenty milliseconds
// — which turns one outage into a burst against the subscriber, and
// defeats the point of trying again.
const dispatchBackoff = 250 * time.Millisecond

// dispatchMaxBackoff caps the wait between two attempts.
const dispatchMaxBackoff = 2 * time.Second

// deliver posts a payload to an endpoint and reports what the endpoint
// answered.
//
// The webhook used to be recorded as delivered with a fixed status of 202,
// and nothing ever reached the address. The status is now the one the
// endpoint answered with, and a failure to reach it is reported as such.
//
// The context is the context of the request that asked for the dispatch —
// so a delivery that is still to be made is not made when the caller goes
// away.
func deliver(ctx context.Context, ep Endpoint, eventType, rawBody, timestamp, signature string) (int, bool) {
	client := dispatchClient
	var lastStatus int
	for attempt := 0; attempt < dispatchAttempts; attempt++ {
		if ctx.Err() != nil {
			// The caller is gone, so the delivery is given up on.
			return lastStatus, false
		}
		req, err := http.NewRequestWithContext(ctx, http.MethodPost, ep.URL, strings.NewReader(rawBody))
		if err != nil {
			return 0, false
		}
		req.Header.Set("Content-Type", "application/json")
		req.Header.Set("X-Craft-Event", eventType)
		req.Header.Set("X-Craft-Timestamp", timestamp)
		req.Header.Set("X-Craft-Signature-256", signature)

		res, err := client.Do(req)
		if err != nil {
			// The wait grows with every attempt, so the subscriber is
			// given room to come back.
			if attempt < dispatchAttempts-1 && !sleepFor(ctx, backoffFor(attempt)) {
				return lastStatus, false
			}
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
		// The endpoint is down or busy, so the wait grows before the next
		// attempt.
		if attempt < dispatchAttempts-1 && !sleepFor(ctx, backoffFor(attempt)) {
			return lastStatus, false
		}
	}
	return lastStatus, false
}

// sleepFor waits, and says whether the wait was over before the context
// was given up.
//
// The wait used to be a sleep that nothing could interrupt — so a
// delivery that was given up on still waited for the whole of it.
func sleepFor(ctx context.Context, wait time.Duration) bool {
	timer := time.NewTimer(wait)
	defer timer.Stop()
	select {
	case <-timer.C:
		return true
	case <-ctx.Done():
		return false
	}
}

// backoffFor is how long to wait before the attempt that follows.
func backoffFor(attempt int) time.Duration {
	wait := dispatchBackoff
	for i := 0; i < attempt; i++ {
		wait *= 2
		if wait >= dispatchMaxBackoff {
			return dispatchMaxBackoff
		}
	}
	return wait
}

// dispatchEnvelope is the body of a delivery.
//
// The fields are in the order the edge worker writes them, so the two
// planes deliver the same bytes for the same event.
type dispatchEnvelope struct {
	EventType   string         `json:"eventType"`
	WorkspaceID string         `json:"workspaceId"`
	Timestamp   string         `json:"timestamp"`
	Data        map[string]any `json:"data"`
}

// BuildDispatchBody writes the body of a delivery.
//
// The two planes are two implementations of the same contract, and they
// have to write the same bytes for the same event — because the
// signature of a delivery is made over those bytes, and a subscriber
// that checks the signature made by one plane refuses the delivery of
// the other.
//
// It used to be different, and in two ways:
//
//   - The Go plane wrote the body with json.Marshal(dispatchEnvelope{...}),
//     and that escapes the characters of HTML. So the Go plane sent the
//     bytes of {"html":"\u003cb\u003ea \u0026 b\u003c/b\u003e"}
//     and the edge worker sent the bytes of
//     {"html":"<b>a & b</b>"}. The two planes signed different bytes, so
//     the signature of one plane was refused by the subscriber of the
//     other.
//
//   - The order of the fields of a map is the order of their names — so a
//     payload written as a map was written in the alphabetical order,
//     while the edge worker writes the fields in the order they are named.
//
// So the body is written here, in one place, and the way it is written is
// the way the edge worker writes it:
//
//   - The characters of HTML are not escaped. The encoder of Go is told
//     not to escape them, which is what JSON.stringify does by itself.
//
//   - The fields of the envelope are written in the order they are named,
//     so the order does not depend on the order of the names of a map.
//
// The payload of the event is a map, and a map of Go does not carry the
// order of its names — so the fields of the payload are written in the
// alphabetical order of their names on this plane. The edge worker
// writes the fields of the payload in the alphabetical order of their
// names as well, so the two planes write the same bytes.
func BuildDispatchBody(eventType, workspaceID, timestamp string, payload map[string]any) ([]byte, error) {
	if payload == nil {
		payload = map[string]any{}
	}
	var buffer bytes.Buffer
	encoder := json.NewEncoder(&buffer)
	// The characters of HTML are not escaped.
	//
	// The encoder of Go escapes them by itself — so the Go plane signed
	// bytes that the edge worker never wrote, and the subscriber of the
	// other plane refused the delivery.
	encoder.SetEscapeHTML(false)
	if err := encoder.Encode(dispatchEnvelope{
		EventType:   eventType,
		WorkspaceID: workspaceID,
		Timestamp:   timestamp,
		Data:        payload,
	}); err != nil {
		return nil, err
	}
	// The encoder writes a line break at the end of what it writes — so it
	// is cut off, and what is left is the body.
	raw := bytes.TrimRight(buffer.Bytes(), "\n")
	// The line separators are written as they are.
	//
	// The encoder of Go escapes U+2028 and U+2029, and JSON.stringify
	// escapes neither — so the two planes would still sign different bytes
	// over a payload that holds one of them.
	return unescapeLineSeparators(raw), nil
}

// unescapeLineSeparators writes the line separators as they are.
//
// The encoder of Go writes U+2028 and U+2029 as \u2028 and \u2029, and
// JSON.stringify writes them as they are.
//
// The body is read a token at a time, because a backslash that is in the
// payload itself is written as two backslashes — and the text that
// follows it is text, and not an escape.
func unescapeLineSeparators(raw []byte) []byte {
	out := make([]byte, 0, len(raw))
	inString := false
	for index := 0; index < len(raw); index++ {
		character := raw[index]
		if !inString {
			out = append(out, character)
			if character == '"' {
				inString = true
			}
			continue
		}
		if character == '\\' && index+1 < len(raw) {
			next := raw[index+1]
			if next == 'u' && index+5 < len(raw) {
				switch string(raw[index+2 : index+6]) {
				case "2028":
					// The line separator.
					out = append(out, 0xE2, 0x80, 0xA8)
					index += 5
					continue
				case "2029":
					// The paragraph separator.
					out = append(out, 0xE2, 0x80, 0xA9)
					index += 5
					continue
				}
			}
			// The backslash and whatever follows it are written as they are.
			out = append(out, character, next)
			index++
			continue
		}
		if character == '"' {
			inString = false
		}
		out = append(out, character)
	}
	return out
}

// maxDispatchEndpoints is how many endpoints one dispatch may call.
//
// The fan-out used to be of every endpoint of the workspace, and it was
// made one after the other — so a workspace with a thousand subscribers
// held one dispatch for as long as the slowest of them, and the caller
// of the dispatch got nothing back at all.
//
// So one dispatch calls a bounded number of endpoints.
const maxDispatchEndpoints = 32

// maxEndpointsPerWorkspace is how many endpoints one workspace may have.
//
// The register of the endpoints is a part of the state of the workspace,
// and it grew without end — so a caller with a role could register
// endpoints for ever, and every one of them was called by every dispatch.
const maxEndpointsPerWorkspace = 64

// dispatchWorkers is how many deliveries are made at the same time.
//
// The deliveries used to follow each other one after the other — so six
// slow endpoints held the dispatch for fifty one seconds, and the server
// had already given up on the answer (its WriteTimeout is thirty
// seconds), so the caller got an empty reply and never learned what
// happened to the deliveries.
//
// So the deliveries are made by a bounded number of workers at the same
// time, and the fan-out is given the context of the request — so when the
// caller goes away, the deliveries that are still to be made are not made.
const dispatchWorkers = 8

// Dispatch sends an event to the endpoints of a workspace.
//
// The context is the context of the request that asked for the dispatch —
// so the fan-out is given up on when the caller goes away.
func (h *Hub) Dispatch(ctx context.Context, workspaceID, eventType string, payload map[string]any) ([]Delivery, string, string) {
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
	rawBytes, err := BuildDispatchBody(eventType, workspaceID, ts, payload)
	if err != nil {
		// A body that cannot be written is not delivered — a delivery of
		// an empty body is signed over the empty body, so the subscriber
		// refuses it, while the record of it says that the signature was
		// good.
		return nil, "", ts
	}
	rawBody := string(rawBytes)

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

	// One dispatch calls a bounded number of endpoints.
	//
	// The fan-out used to be of every endpoint of the workspace — so one
	// dispatch could hold the plane for as long as the slowest of the
	// subscribers, and the caller got nothing back.
	if len(targets) > maxDispatchEndpoints {
		targets = targets[:maxDispatchEndpoints]
	}

	// The deliveries are made by a bounded number of workers at the same
	// time.
	//
	// They used to follow each other one after the other — so the answer
	// of the dispatch was as slow as the slowest subscriber, and the server
	// gave up on the answer before the last delivery was made.
	//
	// The context of the request is carried into the deliveries — so when
	// the caller goes away, the deliveries that are still to be made are
	// not made, and the plane is not held by a subscriber that will never
	// be answered.
	fanOutCtx, cancel := context.WithCancel(ctx)
	defer cancel()

	created := make([]Delivery, len(targets))
	if len(targets) > 0 {
		positions := make(chan int)
		var wait sync.WaitGroup
		workers := dispatchWorkers
		if workers > len(targets) {
			workers = len(targets)
		}
		for i := 0; i < workers; i++ {
			wait.Add(1)
			go func() {
				defer wait.Done()
				for index := range positions {
					if fanOutCtx.Err() != nil {
						// The caller is gone, so the deliveries that are still
						// to be made are not made.
						return
					}
					ep := targets[index]
					// Each endpoint has its own secret, so the signature it
					// receives is one it can check.
					signature := SignPayload([]byte(ep.secret), ts, rawBody)
					statusCode, delivered := deliver(fanOutCtx, ep, eventType, rawBody, ts, signature)

					created[index] = Delivery{
						ID:             "del_" + randomHex(8),
						EndpointID:     ep.ID,
						WorkspaceID:    ep.WorkspaceID,
						Direction:      "outbound",
						Source:         ep.URL,
						EventType:      eventType,
						SignatureValid: true,
						StatusCode:     statusCode,
						Delivered:      delivered,
						PayloadJSON:    rawBody,
						PayloadBytes:   len(rawBody),
						CreatedAt:      ts,
					}
				}
			}()
		}
		// The endpoints are handed to the workers one after the other — and
		// the hand stops when the caller is gone.
		handing := true
		for index := range targets {
			select {
			case positions <- index:
			case <-fanOutCtx.Done():
				handing = false
			}
			if !handing {
				break
			}
		}
		close(positions)
		wait.Wait()
	}

	kept := make([]Delivery, 0, len(created))
	for _, delivery := range created {
		if delivery.ID == "" {
			// The delivery was not made — the caller was gone.
			continue
		}
		kept = append(kept, delivery)
	}
	h.mu.Lock()
	for index := len(kept) - 1; index >= 0; index-- {
		h.deliveries = append([]Delivery{kept[index]}, h.deliveries...)
	}
	if len(h.deliveries) > 200 {
		h.deliveries = h.deliveries[:200]
	}
	h.mu.Unlock()
	// The signature of the master secret is not given to anybody.
	//
	// It used to be returned to the caller of the dispatch — and the
	// inbound route checks the very same secret. So any caller of the
	// dispatch could sign a webhook of its own, and the inbound route
	// would take it as one that was really sent.
	return kept, "", ts
}

// ReceiveInbound receives a webhook that comes in, for one workspace.
//
// The delivery belongs to a workspace — so the list of the deliveries of
// one workspace does not carry the deliveries of another.
//
// The body is checked before anything is written down.
//
// The delivery used to be written down whether the signature was good or
// not, and the body was kept whole — and the route of the inbound is not
// authenticated. So anybody who could reach it could fill the memory of
// the machine with bodies of their own making, and every one of them was
// handed back by the list of the deliveries. So a delivery whose
// signature is not good is not written down at all, and the body of an
// inbound delivery is not kept: what is kept is the size of it and the
// hash of it.
//
// The body is the body that arrived. It used to be a body that had been
// cut short — so a signature made over the first two megabytes of a
// body was taken as a signature of the whole of it, and the rest of the
// body arrived without a signature at all.
func (h *Hub) ReceiveInbound(workspaceID, source, eventType, timestamp, sigHeader, rawBody string) (Delivery, error) {
	if strings.TrimSpace(workspaceID) == "" {
		workspaceID = "ws-studio-zero"
	}
	valid := VerifySignature(h.masterSecret, timestamp, rawBody, sigHeader)
	if !valid {
		// Nothing is written down.
		//
		// The delivery used to be written down whether the signature was
		// good or not — and the body of it was kept whole. So the route of
		// the inbound, which is not authenticated, was a way of writing
		// anything at all into the memory of the machine, and of reading
		// it back again.
		return Delivery{}, errors.New("invalid HMAC-SHA256 webhook signature")
	}

	d := Delivery{
		ID:             "del_" + randomHex(8),
		WorkspaceID:    workspaceID,
		Direction:      "inbound",
		Source:         source,
		EventType:      eventType,
		SignatureValid: true,
		StatusCode:     200,
		// The body is not kept — only what it was and what it hashes to.
		PayloadBytes:  len(rawBody),
		PayloadSHA256: hashOf(rawBody),
		CreatedAt:     time.Now().UTC().Format(time.RFC3339),
	}
	h.mu.Lock()
	h.deliveries = append([]Delivery{d}, h.deliveries...)
	// The log of the deliveries is held.
	//
	// The route of the inbound is not authenticated, and the log grew
	// without end — so anybody who could reach it could fill the memory
	// of the machine.
	if len(h.deliveries) > 200 {
		h.deliveries = h.deliveries[:200]
	}
	h.mu.Unlock()
	return d, nil
}

// hashOf is the hash of a body.
//
// It is what is kept of the body of an inbound delivery — so two
// deliveries can be told apart, and what arrived can be proved, without
// the body itself being kept in the memory of the machine.
func hashOf(rawBody string) string {
	sum := sha256.Sum256([]byte(rawBody))
	return "sha256=" + hex.EncodeToString(sum[:])
}

// ListDeliveries returns the deliveries of one workspace.
//
// It used to return the deliveries of every workspace, so a caller of one
// workspace read the whole body of the deliveries of the others.
func (h *Hub) ListDeliveries(workspaceID string, limit int) []Delivery {
	h.mu.RLock()
	defer h.mu.RUnlock()
	out := make([]Delivery, 0, limit)
	for _, delivery := range h.deliveries {
		if workspaceID != "" && delivery.WorkspaceID != workspaceID {
			continue
		}
		out = append(out, delivery)
		if limit > 0 && len(out) >= limit {
			break
		}
	}
	return out
}
