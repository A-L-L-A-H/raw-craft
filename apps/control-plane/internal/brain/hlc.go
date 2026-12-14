package brain

import (
	"regexp"
	"strconv"
	"strings"
)

// The shape of a hybrid logical clock.
//
// It is `milliseconds#counter@device`, the shape the sync protocol of the
// workspace declares. A value that does not have that shape is not a clock
// and is refused.
var hlcPattern = regexp.MustCompile(`^(\d{13})#(\d{4})@([a-zA-Z0-9_-]{1,32})$`)

// A parsed hybrid logical clock.
type ParsedHlc struct {
	PhysicalMs int64
	Counter    int64
	DeviceID   string
}

// ParseHlc reads a clock, or says that it is not one.
func ParseHlc(raw string) (ParsedHlc, bool) {
	match := hlcPattern.FindStringSubmatch(strings.TrimSpace(raw))
	if match == nil {
		return ParsedHlc{}, false
	}
	ms, err := strconv.ParseInt(match[1], 10, 64)
	if err != nil {
		return ParsedHlc{}, false
	}
	counter, err := strconv.ParseInt(match[2], 10, 64)
	if err != nil {
		return ParsedHlc{}, false
	}
	return ParsedHlc{PhysicalMs: ms, Counter: counter, DeviceID: match[3]}, true
}

// CompareHlc compares two clocks.
//
// The comparison is about the parts of the clock, not about its text. It
// used to compare the text, so a value that is not a clock at all won over
// a clock that was, and the task it belonged to was overwritten.
//
// The order is the one the TypeScript side uses: the moment first, then
// the counter, then the device that produced it.
func CompareHlc(a string, b string) int {
	pa, okA := ParseHlc(a)
	pb, okB := ParseHlc(b)

	switch {
	case !okA && !okB:
		return strings.Compare(a, b)
	case !okA:
		return -1
	case !okB:
		return 1
	}

	if pa.PhysicalMs != pb.PhysicalMs {
		if pa.PhysicalMs < pb.PhysicalMs {
			return -1
		}
		return 1
	}
	if pa.Counter != pb.Counter {
		if pa.Counter < pb.Counter {
			return -1
		}
		return 1
	}
	return strings.Compare(pa.DeviceID, pb.DeviceID)
}

// IsHlcShape reports whether a value has the shape of a clock.
//
// A value that does not is refused rather than compared, so a malformed
// clock cannot win over a good one.
func IsHlcShape(raw string) bool {
	_, ok := ParseHlc(raw)
	return ok
}
