package webhook

import (
	"context"
	"io"
	"net/http"
	"net/http/httptest"
	"strconv"
	"strings"
	"testing"
	"time"
)

// TestASignatureThatWasCapturedEarlierIsRefused
//
// The timestamp is part of what is signed, but on its own it keeps a
// signature valid for ever. A signature that was captured earlier has to be
// refused once it falls outside the window the contract declares.
func TestASignatureThatWasCapturedEarlierIsRefused(t *testing.T) {
	secret := []byte("test-webhook-hmac-secret-256bit")
	body := `{"eventType":"craft.brain.synced"}`

	now := time.Now().Unix()
	fresh := strconv.FormatInt(now, 10)
	stale := strconv.FormatInt(now-3600, 10)

	if !VerifySignature(secret, fresh, body, SignPayload(secret, fresh, body)) {
		t.Error("a signature that was just made was refused")
	}
	if VerifySignature(secret, stale, body, SignPayload(secret, stale, body)) {
		t.Error("a signature that was made an hour ago was accepted")
	}
}

// TestASignatureThatIsNotThereIsRefused
func TestASignatureThatIsNotThereIsRefused(t *testing.T) {
	secret := []byte("test-webhook-hmac-secret-256bit")
	body := `{"eventType":"craft.brain.synced"}`
	now := strconv.FormatInt(time.Now().Unix(), 10)

	if VerifySignature(secret, now, body, "") {
		t.Error("a signature that is not there was accepted")
	}
	if VerifySignature(secret, now, body, "sha256=deadbeef") {
		t.Error("a signature that is wrong was accepted")
	}
	if VerifySignature([]byte("another-secret"), now, body, SignPayload(secret, now, body)) {
		t.Error("a signature made with another secret was accepted")
	}
}

// TestATimestampThatIsNotATimestampIsRefused
func TestATimestampThatIsNotATimestampIsRefused(t *testing.T) {
	secret := []byte("test-webhook-hmac-secret-256bit")
	body := `{"eventType":"craft.brain.synced"}`

	if VerifySignature(secret, "not-a-number", body, SignPayload(secret, "not-a-number", body)) {
		t.Error("a timestamp that is not a number was accepted")
	}
}

// TestASecretThatIsCutShortCannotBeChecked
//
// The secret of an endpoint used to be cut short before it was given to the
// subscriber, so the subscriber had no way of checking the signature of a
// delivery it received.
func TestASecretThatIsCutShortCannotBeChecked(t *testing.T) {
	hub := NewHub([]byte("test-webhook-hmac-secret-256bit"))
	ep, secret, err := hub.Register("ws-studio-zero", "https://hooks.craft-ops.example/v1/events", nil)
	if err != nil {
		t.Fatalf("the endpoint was refused: %v", err)
	}

	if !strings.HasPrefix(secret, "whsec_") {
		t.Errorf("the secret %q is not a secret of an endpoint", secret)
	}
	if len(secret) < 32 {
		t.Errorf("the secret is %d characters long, which is too short to check a signature with", len(secret))
	}
	if strings.Contains(secret, "...") {
		t.Errorf("the secret %q is cut short", secret)
	}

	// The secret the subscriber holds is the one the delivery is signed with.
	timestamp := strconv.FormatInt(time.Now().UTC().Unix(), 10)
	body := `{"eventType":"brain.task.synced"}`
	signature := SignPayload([]byte(ep.secret), timestamp, body)
	if !VerifySignature([]byte(secret), timestamp, body, signature) {
		t.Error("the subscriber cannot check the signature of a delivery with the secret it was given")
	}
}

// TestADeliveryReachesTheEndpoint
//
// The delivery used to be recorded with a fixed status of 202 and nothing
// ever reached the address it named.
func TestADeliveryReachesTheEndpoint(t *testing.T) {
	received := make(chan string, 1)
	server := httptest.NewTLSServer(http.HandlerFunc(func(w http.ResponseWriter, r *http.Request) {
		body, _ := io.ReadAll(r.Body)
		received <- string(body)
		if r.Header.Get("X-Craft-Signature-256") == "" {
			t.Error("the delivery carried no signature")
		}
		w.WriteHeader(http.StatusOK)
	}))
	defer server.Close()
	// The address of the test server carries a certificate of its own, so
	// the delivery trusts it.
	dispatchClient = server.Client()

	// The endpoint of the test is on the loopback, which the guard refuses
	// on purpose, so the delivery is made directly.
	ep := Endpoint{
		ID:     "ep-test",
		URL:    server.URL,
		Active: true,
		secret: "test-webhook-hmac-secret-256bit",
	}
	timestamp := strconv.FormatInt(time.Now().UTC().Unix(), 10)
	body := `{"hello":"world"}`
	signature := SignPayload([]byte(ep.secret), timestamp, body)

	status, delivered := deliver(context.Background(), ep, "craft.brain.synced", body, timestamp, signature)
	if !delivered {
		t.Error("the delivery was not marked as delivered")
	}
	if status != http.StatusOK {
		t.Errorf("the delivery reported %d, expected %d", status, http.StatusOK)
	}

	select {
	case body := <-received:
		if !strings.Contains(body, "hello") {
			t.Errorf("the endpoint received %q, expected the payload", body)
		}
	case <-time.After(2 * time.Second):
		t.Error("the endpoint was never reached")
	}
}

// TestADeliveryThatCannotReachItsEndpointIsReportedAsSuch
func TestADeliveryThatCannotReachItsEndpointIsReportedAsSuch(t *testing.T) {
	server := httptest.NewTLSServer(http.HandlerFunc(func(w http.ResponseWriter, _ *http.Request) {
		w.WriteHeader(http.StatusInternalServerError)
	}))
	address := server.URL
	dispatchClient = server.Client()
	server.Close()

	ep := Endpoint{
		ID:     "ep-test",
		URL:    address,
		Active: true,
		secret: "test-webhook-hmac-secret-256bit",
	}
	timestamp := strconv.FormatInt(time.Now().UTC().Unix(), 10)
	body := `{"hello":"world"}`
	signature := SignPayload([]byte(ep.secret), timestamp, body)

	_, delivered := deliver(context.Background(), ep, "craft.brain.synced", body, timestamp, signature)
	if delivered {
		t.Error("a delivery that reached nothing was marked as delivered")
	}
}

// TestAnEndpointIsOnlySentTheEventsItAskedFor
//
// The endpoint used to be sent every event of the workspace, so a
// subscriber that asked for one kind of event received another one.
func TestAnEndpointIsOnlySentTheEventsItAskedFor(t *testing.T) {
	received := make(chan string, 4)
	server := httptest.NewTLSServer(http.HandlerFunc(func(w http.ResponseWriter, r *http.Request) {
		body, _ := io.ReadAll(r.Body)
		received <- string(body)
		w.WriteHeader(http.StatusOK)
	}))
	defer server.Close()
	dispatchClient = server.Client()

	hub := NewHub([]byte("test-webhook-hmac-secret-256bit"))
	// The endpoint asked for one kind of event.
	hub.endpoints = append(hub.endpoints, Endpoint{
		ID:          "ep-filter",
		URL:         server.URL,
		WorkspaceID: "ws-studio-zero",
		Events:      []string{"brain.task.completed"},
		Active:      true,
		secret:      "test-webhook-hmac-secret-256bit",
	})

	// An event it did not ask for reaches nobody.
	deliveries, _, _ := hub.Dispatch(context.Background(), "ws-studio-zero", "brain.task.synced", map[string]any{"x": 1})
	if len(deliveries) != 0 {
		t.Errorf("the endpoint received %d deliveries of an event it did not ask for", len(deliveries))
	}
	select {
	case body := <-received:
		t.Errorf("the endpoint received %q", body)
	case <-time.After(300 * time.Millisecond):
	}

	// The event it asked for reaches it.
	deliveries, _, _ = hub.Dispatch(context.Background(), "ws-studio-zero", "brain.task.completed", map[string]any{"x": 1})
	if len(deliveries) != 1 {
		t.Errorf("the endpoint received %d deliveries of the event it asked for, expected 1", len(deliveries))
	}
	select {
	case <-received:
	case <-time.After(2 * time.Second):
		t.Error("the endpoint was never reached")
	}
}

// TestAnEndpointThatNamedNoEventIsSentEverything
func TestAnEndpointThatNamedNoEventIsSentEverything(t *testing.T) {
	received := make(chan string, 2)
	server := httptest.NewTLSServer(http.HandlerFunc(func(w http.ResponseWriter, r *http.Request) {
		body, _ := io.ReadAll(r.Body)
		received <- string(body)
		w.WriteHeader(http.StatusOK)
	}))
	defer server.Close()
	dispatchClient = server.Client()

	hub := NewHub([]byte("test-webhook-hmac-secret-256bit"))
	hub.endpoints = append(hub.endpoints, Endpoint{
		ID:          "ep-any",
		URL:         server.URL,
		WorkspaceID: "ws-studio-zero",
		Events:      []string{"*"},
		Active:      true,
		secret:      "test-webhook-hmac-secret-256bit",
	})

	deliveries, _, _ := hub.Dispatch(context.Background(), "ws-studio-zero", "brain.task.synced", map[string]any{"x": 1})
	if len(deliveries) != 1 {
		t.Errorf("the endpoint received %d deliveries, expected 1", len(deliveries))
	}
}
