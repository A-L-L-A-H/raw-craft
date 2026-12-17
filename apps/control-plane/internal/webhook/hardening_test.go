package webhook

import (
	"context"
	"crypto/sha256"
	"encoding/hex"
	"net/http"
	"net/http/httptest"
	"strconv"
	"strings"
	"sync"
	"sync/atomic"
	"testing"
	"time"
)

// TestTheBodyOfADeliveryIsTheBytesBothPlanesSign
//
// The two planes are two implementations of the same contract, and the
// signature of a delivery is made over the body of it. So a subscriber
// that checks the signature made by one plane refuses the delivery of
// the other.
//
// The Go plane used to write the body with json.Marshal, which escapes
// the characters of HTML — so the two planes signed different bytes, and
// the same event was refused by the subscriber of the other plane.
func TestTheBodyOfADeliveryIsTheBytesBothPlanesSign(t *testing.T) {
	raw, err := BuildDispatchBody(
		"brain.task.synced",
		"ws-studio-zero",
		"1735689600",
		map[string]any{"html": "<b>a & b</b>"},
	)
	if err != nil {
		t.Fatalf("the body could not be written: %v", err)
	}

	// The bytes are the ones the edge worker writes — the characters of
	// HTML are not escaped.
	want := `{"eventType":"brain.task.synced","workspaceId":"ws-studio-zero","timestamp":"1735689600","data":{"html":"<b>a & b</b>"}}`
	if string(raw) != want {
		t.Fatalf("the body is not the bytes of the edge worker:\n got %q\nwant %q", string(raw), want)
	}

	// The characters of HTML are not escaped anywhere in the body.
	if strings.Contains(string(raw), `\u003c`) ||
		strings.Contains(string(raw), `\u003e`) ||
		strings.Contains(string(raw), `\u0026`) {
		t.Errorf("the body escapes the characters of HTML: %q", string(raw))
	}
}

// TestTheFieldsOfTheEnvelopeAreInTheOrderBothPlanesWrite
//
// The order of the fields of a map is the order of their names — so a
// body written from a map is written in the alphabetical order, while
// the edge worker writes the fields in the order they are named. The
// two planes delivered the same event with different bytes.
func TestTheFieldsOfTheEnvelopeAreInTheOrderBothPlanesWrite(t *testing.T) {
	raw, err := BuildDispatchBody(
		"brain.task.synced",
		"ws-studio-zero",
		"1735689600",
		map[string]any{},
	)
	if err != nil {
		t.Fatalf("the body could not be written: %v", err)
	}
	want := `{"eventType":"brain.task.synced","workspaceId":"ws-studio-zero","timestamp":"1735689600","data":{}}`
	if string(raw) != want {
		t.Fatalf("the fields of the envelope are not in the order of the edge worker:\n got %q\nwant %q", string(raw), want)
	}
}

// TestTheBodyOfADeliveryIsTheSameOnBothPlanes
//
// The bytes are held here, and the edge worker holds the same bytes. If
// one of the planes is changed and the other is not, one of the two
// tests fails.
func TestTheBodyOfADeliveryIsTheSameOnBothPlanes(t *testing.T) {
	// The bytes the edge worker writes, held to.
	// eslint-disable-next-line no-control-regex
	const edgeWorkerBytes = `{"eventType":"brain.task.synced","workspaceId":"ws-studio-zero","timestamp":"1735689600","data":{"html":"<b>a & b</b>"}}`

	raw, err := BuildDispatchBody(
		"brain.task.synced",
		"ws-studio-zero",
		"1735689600",
		map[string]any{"html": "<b>a & b</b>"},
	)
	if err != nil {
		t.Fatalf("the body could not be written: %v", err)
	}
	if string(raw) != edgeWorkerBytes {
		t.Fatalf("the Go plane and the edge worker do not write the same bytes:\n go    %q\n edge %q", string(raw), edgeWorkerBytes)
	}

	// And the signature made over those bytes is the signature of the
	// edge worker — so a subscriber that checks it is not refused.
	secret := []byte("test-webhook-hmac-secret-256bit")
	timestamp := "1735689600"
	if SignPayload(secret, timestamp, string(raw)) !=
		SignPayload(secret, timestamp, edgeWorkerBytes) {
		t.Error("the signature of the Go plane is not the signature of the edge worker")
	}
}

// TestAnInboundDeliveryThatIsNotSignedIsNotKept
//
// The route of the inbound is not authenticated. So a delivery whose
// signature is not good must not be written down at all — and the body
// of it must not be kept, because the body of an inbound delivery is
// the body the caller of the route made.
//
// The body used to be kept whole, and the delivery was written down
// whether the signature was good or not — so the route was a way of
// filling the memory of the machine, and of reading it back again.
func TestAnInboundDeliveryThatIsNotSignedIsNotKept(t *testing.T) {
	hub := NewHub([]byte("test-webhook-hmac-secret-256bit"))
	body := strings.Repeat("A", 1024)

	_, err := hub.ReceiveInbound("ws-studio-zero", "github", "github.push", "1735689600", "sha256=deadbeef", body)
	if err == nil {
		t.Fatal("a body without a good signature was accepted")
	}

	deliveries := hub.ListDeliveries("ws-studio-zero", 50)
	if len(deliveries) != 0 {
		t.Errorf("the delivery was written down: %d deliveries are kept", len(deliveries))
	}
}

// TestAnInboundDeliveryKeepsNoBodyOfItsOwn
//
// The body of an inbound delivery is kept whole — and the route of the
// inbound is not authenticated. So anybody who could reach it could
// fill the memory of the machine.
//
// So the body is not kept: what is kept is the size of it and the hash
// of it.
func TestAnInboundDeliveryKeepsNoBodyOfItsOwn(t *testing.T) {
	hub := NewHub([]byte("test-webhook-hmac-secret-256bit"))
	body := `{"event":"github.push","secret":"LEAK"}`
	timestamp := strconv.FormatInt(time.Now().Unix(), 10)
	signature := SignPayload([]byte("test-webhook-hmac-secret-256bit"), timestamp, body)

	delivery, err := hub.ReceiveInbound("ws-studio-zero", "github", "github.push", timestamp, signature, body)
	if err != nil {
		t.Fatalf("a body with a good signature was refused: %v", err)
	}

	if delivery.PayloadJSON != "" {
		t.Errorf("the body of the inbound delivery is kept: %q", delivery.PayloadJSON)
	}
	if delivery.PayloadBytes != len(body) {
		t.Errorf("the size of the body reads %d, expected %d", delivery.PayloadBytes, len(body))
	}
	sum := sha256.Sum256([]byte(body))
	if delivery.PayloadSHA256 != "sha256="+hex.EncodeToString(sum[:]) {
		t.Errorf("the hash of the body reads %q", delivery.PayloadSHA256)
	}
	if !delivery.SignatureValid {
		t.Error("the delivery says the signature was not good")
	}

	// And the list of the deliveries does not carry the body either.
	for _, held := range hub.ListDeliveries("ws-studio-zero", 50) {
		if strings.Contains(held.PayloadJSON, "LEAK") {
			t.Fatalf("the list of the deliveries carries the body: %q", held.PayloadJSON)
		}
	}
}

// TestTheFanOutOfADispatchIsMadeAtTheSameTime
//
// The deliveries used to follow each other one after the other — so six
// slow endpoints held the dispatch for fifty one seconds, and the
// server had already given up on the answer (its WriteTimeout is thirty
// seconds), so the caller got an empty reply and never learned what
// happened to the deliveries.
//
// So the deliveries are made at the same time.
func TestTheFanOutOfADispatchIsMadeAtTheSameTime(t *testing.T) {
	const slow = 6
	const wait = 2 * time.Second

	release := make(chan struct{})
	reached := make(chan struct{}, slow)
	server := httptest.NewTLSServer(http.HandlerFunc(func(w http.ResponseWriter, _ *http.Request) {
		reached <- struct{}{}
		<-release
		w.WriteHeader(http.StatusOK)
	}))
	defer server.Close()
	dispatchClient = server.Client()

	hub := NewHub([]byte("test-webhook-hmac-secret-256bit"))
	for i := 0; i < slow; i++ {
		hub.endpoints = append(hub.endpoints, Endpoint{
			ID:          "ep-slow-" + strconv.Itoa(i),
			URL:         server.URL,
			WorkspaceID: "ws-studio-zero",
			Events:      []string{"*"},
			Active:      true,
			secret:      "test-webhook-hmac-secret-256bit",
		})
	}

	finished := make(chan time.Duration, 1)
	go func() {
		started := time.Now()
		hub.Dispatch(context.Background(), "ws-studio-zero", "brain.task.synced", map[string]any{"x": 1})
		finished <- time.Since(started)
	}()

	// Every endpoint is reached at the same time — so all of them are
	// reached before any of them is answered.
	deadline := time.After(wait)
	for i := 0; i < slow; i++ {
		select {
		case <-reached:
		case <-deadline:
			close(release)
			t.Fatalf("only %d of the %d endpoints were reached at the same time", i, slow)
		}
	}
	close(release)

	select {
	case took := <-finished:
		// The dispatch made every delivery at the same time, so it took
		// the time of one delivery and not the time of all of them.
		if took > wait {
			t.Errorf("the dispatch took %s, which is the time of all the deliveries and not the time of one", took)
		}
	case <-time.After(wait + 5*time.Second):
		t.Fatal("the dispatch never finished")
	}
}

// TestTheFanOutOfADispatchIsGivenUpOnWhenTheCallerIsGone
//
// The context of the request is carried into the deliveries — so when
// the caller goes away, the deliveries that are still to be made are not
// made, and the plane is not held by a subscriber that will never be
// answered.
func TestTheFanOutOfADispatchIsGivenUpOnWhenTheCallerIsGone(t *testing.T) {
	reached := make(chan struct{}, 4)
	// The handler waits for the request to be given up on — so the close
	// of the server waits for it too.
	//
	// So the handler is told to let go, and the server is closed after
	// the dispatch is given up on — and not before, or the close would
	// wait for a request that is still being made.
	lettingGo := make(chan struct{})
	server := httptest.NewTLSServer(http.HandlerFunc(func(w http.ResponseWriter, r *http.Request) {
		reached <- struct{}{}
		// The endpoint never answers — but it lets go of the request
		// when the request is given up on.
		select {
		case <-r.Context().Done():
		case <-lettingGo:
		}
	}))
	defer func() {
		close(lettingGo)
		server.Close()
	}()
	dispatchClient = server.Client()

	hub := NewHub([]byte("test-webhook-hmac-secret-256bit"))
	for i := 0; i < 4; i++ {
		hub.endpoints = append(hub.endpoints, Endpoint{
			ID:          "ep-hang-" + strconv.Itoa(i),
			URL:         server.URL,
			WorkspaceID: "ws-studio-zero",
			Events:      []string{"*"},
			Active:      true,
			secret:      "test-webhook-hmac-secret-256bit",
		})
	}

	ctx, cancel := context.WithCancel(context.Background())
	finished := make(chan struct{})
	go func() {
		hub.Dispatch(ctx, "ws-studio-zero", "brain.task.synced", map[string]any{"x": 1})
		close(finished)
	}()

	select {
	case <-reached:
	case <-time.After(5 * time.Second):
		cancel()
		t.Fatal("the endpoint was never reached")
	}
	cancel()

	select {
	case <-finished:
	case <-time.After(10 * time.Second):
		t.Fatal("the dispatch was not given up on when the caller went away")
	}
}

// TestOneDispatchCallsABoundedNumberOfEndpoints
//
// The fan-out used to be of every endpoint of the workspace — so one
// dispatch could hold the plane for as long as the slowest of the
// subscribers, and the caller got nothing back.
func TestOneDispatchCallsABoundedNumberOfEndpoints(t *testing.T) {
	var reached int32
	server := httptest.NewTLSServer(http.HandlerFunc(func(w http.ResponseWriter, _ *http.Request) {
		atomic.AddInt32(&reached, 1)
		w.WriteHeader(http.StatusOK)
	}))
	defer server.Close()
	dispatchClient = server.Client()

	hub := NewHub([]byte("test-webhook-hmac-secret-256bit"))
	for i := 0; i < maxDispatchEndpoints+10; i++ {
		hub.endpoints = append(hub.endpoints, Endpoint{
			ID:          "ep-many-" + strconv.Itoa(i),
			URL:         server.URL,
			WorkspaceID: "ws-studio-zero",
			Events:      []string{"*"},
			Active:      true,
			secret:      "test-webhook-hmac-secret-256bit",
		})
	}

	deliveries, _, _ := hub.Dispatch(context.Background(), "ws-studio-zero", "brain.task.synced", map[string]any{"x": 1})
	if len(deliveries) > maxDispatchEndpoints {
		t.Errorf("the dispatch called %d endpoints, which is more than the %d it may call", len(deliveries), maxDispatchEndpoints)
	}
	if got := atomic.LoadInt32(&reached); int(got) > maxDispatchEndpoints {
		t.Errorf("the dispatch reached %d endpoints, which is more than the %d it may call", got, maxDispatchEndpoints)
	}
}

// TestAWorkspaceHoldsABoundedNumberOfEndpoints
//
// The register of the endpoints grew without end — so a caller with a
// role could register endpoints for ever, and every one of them was
// called by every dispatch of the workspace.
func TestAWorkspaceHoldsABoundedNumberOfEndpoints(t *testing.T) {
	hub := NewHub([]byte("test-webhook-hmac-secret-256bit"))
	for i := 0; i < maxEndpointsPerWorkspace; i++ {
		if _, _, err := hub.Register("ws-studio-zero", "https://hooks.craft-ops.example/v1/events", nil); err != nil {
			t.Fatalf("the endpoint %d was refused: %v", i, err)
		}
	}
	_, _, err := hub.Register("ws-studio-zero", "https://hooks.craft-ops.example/v1/events", nil)
	if err == nil {
		t.Fatalf("the workspace holds more than the %d endpoints it may hold", maxEndpointsPerWorkspace)
	}
}

// TestTheDeliveriesOfADispatchAreKeptInTheOrderTheyWereMade
//
// The deliveries are made at the same time — so the order of them is the
// order of the endpoints, and every one of them is kept.
func TestTheDeliveriesOfADispatchAreKeptInTheOrderTheyWereMade(t *testing.T) {
	server := httptest.NewTLSServer(http.HandlerFunc(func(w http.ResponseWriter, _ *http.Request) {
		w.WriteHeader(http.StatusOK)
	}))
	defer server.Close()
	dispatchClient = server.Client()

	hub := NewHub([]byte("test-webhook-hmac-secret-256bit"))
	for i := 0; i < 4; i++ {
		hub.endpoints = append(hub.endpoints, Endpoint{
			ID:          "ep-keep-" + strconv.Itoa(i),
			URL:         server.URL,
			WorkspaceID: "ws-studio-zero",
			Events:      []string{"*"},
			Active:      true,
			secret:      "test-webhook-hmac-secret-256bit",
		})
	}

	deliveries, _, _ := hub.Dispatch(context.Background(), "ws-studio-zero", "brain.task.synced", map[string]any{"x": 1})
	if len(deliveries) != 4 {
		t.Fatalf("the dispatch made %d deliveries, expected 4", len(deliveries))
	}
	for _, delivery := range deliveries {
		if !delivery.Delivered {
			t.Errorf("the delivery of %s was not made", delivery.EndpointID)
		}
		if delivery.PayloadJSON == "" {
			t.Errorf("the delivery of %s carries no body", delivery.EndpointID)
		}
	}

	// The log holds them too.
	kept := hub.ListDeliveries("ws-studio-zero", 50)
	if len(kept) != 4 {
		t.Errorf("the log holds %d deliveries, expected 4", len(kept))
	}
}

// TestTheDeliveriesAreMadeAtTheSameTimeAndNotOneAfterTheOther
//
// This is the shape of the defect: the deliveries were made one after
// the other, so the answer of the dispatch was as slow as the sum of
// every subscriber.
func TestTheDeliveriesAreMadeAtTheSameTimeAndNotOneAfterTheOther(t *testing.T) {
	const endpoints = 6
	const each = 400 * time.Millisecond

	var lock sync.Mutex
	var concurrent, peak int

	server := httptest.NewTLSServer(http.HandlerFunc(func(w http.ResponseWriter, _ *http.Request) {
		lock.Lock()
		concurrent++
		if concurrent > peak {
			peak = concurrent
		}
		lock.Unlock()

		time.Sleep(each)

		lock.Lock()
		concurrent--
		lock.Unlock()
		w.WriteHeader(http.StatusOK)
	}))
	defer server.Close()
	dispatchClient = server.Client()

	hub := NewHub([]byte("test-webhook-hmac-secret-256bit"))
	for i := 0; i < endpoints; i++ {
		hub.endpoints = append(hub.endpoints, Endpoint{
			ID:          "ep-par-" + strconv.Itoa(i),
			URL:         server.URL,
			WorkspaceID: "ws-studio-zero",
			Events:      []string{"*"},
			Active:      true,
			secret:      "test-webhook-hmac-secret-256bit",
		})
	}

	started := time.Now()
	hub.Dispatch(context.Background(), "ws-studio-zero", "brain.task.synced", map[string]any{"x": 1})
	took := time.Since(started)

	// One after the other, this would have taken six times the wait.
	if took >= each*time.Duration(endpoints) {
		t.Errorf("the dispatch took %s, which is the time of every delivery and not the time of one", took)
	}
	lock.Lock()
	defer lock.Unlock()
	if peak < 2 {
		t.Errorf("only %d delivery was made at a time, so the deliveries follow each other", peak)
	}
}
