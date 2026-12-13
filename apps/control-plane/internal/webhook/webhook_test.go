package webhook

import (
	"strconv"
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
