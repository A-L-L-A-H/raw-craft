package brain

import (
	"fmt"
	"testing"
)

// TestAClockIsComparedByItsParts
//
// The clock was compared as text, so a value that is not a clock at all
// won over a clock that was, and the task it belonged to was overwritten.
func TestAClockIsComparedByItsParts(t *testing.T) {
	older := "1700000000000#0001@devA"
	newer := "1700000000001#0001@devA"

	if CompareHlc(newer, older) <= 0 {
		t.Error("the newer clock must win over the older one")
	}
	if CompareHlc(older, newer) >= 0 {
		t.Error("the older clock must lose against the newer one")
	}

	// The counter decides when the moment is the same.
	sameMomentLowCounter := "1700000000000#0001@devA"
	sameMomentHighCounter := "1700000000000#0002@devA"
	if CompareHlc(sameMomentHighCounter, sameMomentLowCounter) <= 0 {
		t.Error("the higher counter must win when the moment is the same")
	}

	// The device decides when the moment and the counter are the same.
	if CompareHlc("1700000000000#0001@devB", "1700000000000#0001@devA") <= 0 {
		t.Error("the device must break the tie")
	}
}

// TestAValueThatIsNotAClockIsRefused
func TestAValueThatIsNotAClockIsRefused(t *testing.T) {
	for _, raw := range []string{"", "zzz", "not-a-clock", "170#1@a", "1700000000000#1@a"} {
		if IsHlcShape(raw) {
			t.Errorf("%q must not be taken for a clock", raw)
		}
	}

	if !IsHlcShape("1700000000000#0001@devA") {
		t.Error("a well formed clock must be taken for one")
	}
}

// TestAMalformedClockDoesNotOverwriteAGoodOne
func TestAMalformedClockDoesNotOverwriteAGoodOne(t *testing.T) {
	store := NewSyncStore()

	applied, ignored := store.Push([]SyncedTask{
		{TaskID: "TASK-1", Title: "The good one", HLC: "1700000000000#0001@devA"},
	})
	if applied != 1 {
		t.Fatalf("the good task was not applied: %d", applied)
	}

	// A value that is not a clock cannot be newer.
	applied, ignored = store.Push([]SyncedTask{
		{TaskID: "TASK-1", Title: "The malformed one", HLC: "zzz"},
	})
	if applied != 0 {
		t.Error("a malformed clock must not overwrite a good one")
	}
	if ignored != 1 {
		t.Errorf("the malformed clock was counted as %d ignored, expected 1", ignored)
	}

	pulled := store.Pull("")
	if len(pulled) != 1 {
		t.Fatalf("the store holds %d tasks, expected 1", len(pulled))
	}
	if pulled[0].Title != "The good one" {
		t.Errorf("the store holds %q, expected the good task", pulled[0].Title)
	}
}

// TestAnOlderClockIsIgnored
func TestAnOlderClockIsIgnored(t *testing.T) {
	store := NewSyncStore()

	store.Push([]SyncedTask{
		{TaskID: "TASK-1", Title: "The newer one", HLC: "1700000000005#0001@devA"},
	})
	applied, ignored := store.Push([]SyncedTask{
		{TaskID: "TASK-1", Title: "The older one", HLC: "1700000000001#0001@devA"},
	})

	if applied != 0 {
		t.Error("an older clock must not be applied")
	}
	if ignored != 1 {
		t.Errorf("the older clock was counted as %d ignored, expected 1", ignored)
	}
}

// A clock that is ahead of the drift the protocol allows is refused.
//
// The protocol declares the drift, and nothing read it — so a device
// whose clock was an hour ahead was taken at its word, and its change
// won against every change of every other device. And it kept winning:
// the change of the other device was older than the change of the device
// that was ahead, so it was dropped as stale. So one device with a
// wrong clock silenced every other device of the workspace.
func TestAClockThatIsAheadOfTheDriftIsRefused(t *testing.T) {
	store := NewSyncStore()

	// A device whose clock is an hour ahead.
	ahead := fmt.Sprintf("%d#0001@devA", NowMs()+3600*1000)
	applied, ignored := store.Push([]SyncedTask{
		{TaskID: "TASK-1", Title: "From the future", HLC: ahead},
	})

	if applied != 0 {
		t.Error("a clock that is too far ahead must not be applied")
	}
	if ignored != 1 {
		t.Errorf("the clock was counted as %d ignored, expected 1", ignored)
	}
}

// A clock that is behind is not refused.
//
// A device that was offline for a while has a clock that is older, and
// its change is the one the server was waiting for.
func TestAClockThatIsBehindIsNotRefused(t *testing.T) {
	store := NewSyncStore()

	behind := fmt.Sprintf("%d#0001@devA", NowMs()-3600*1000)
	applied, ignored := store.Push([]SyncedTask{
		{TaskID: "TASK-1", Title: "From the past", HLC: behind},
	})

	if applied != 1 {
		t.Errorf("a clock that is behind must be applied, got %d applied and %d ignored", applied, ignored)
	}
	if ignored != 0 {
		t.Errorf("a clock that is behind was counted as %d ignored", ignored)
	}
}
