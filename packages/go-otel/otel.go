package gootel

import (
	"crypto/rand"
	"encoding/hex"
	"math"
	"sort"
	"strconv"
	"strings"
	"sync"
	"time"
)

// spanStatus reads the state of a span.
//
// The standard form of OTLP/JSON carries the state as a number, and the
// number of an error is two. The form this package used to read carried
// it as a text, so the number was not read at all — and every span of an
// error was recorded as a success.
func spanStatus(sp map[string]any) string {
	st, ok := sp["status"].(map[string]any)
	if !ok {
		return "OK"
	}
	switch code := st["code"].(type) {
	case float64:
		if code == 2 {
			return "ERROR"
		}
	case string:
		if code == "ERROR" || code == "STATUS_CODE_ERROR" {
			return "ERROR"
		}
	}
	return "OK"
}

// spanDurationMs reads how long a span took.
//
// The standard form of OTLP/JSON carries the start and the end as
// nanoseconds, and the end is not always there — so the length is read
// from the two of them when there is no length of its own.
func spanDurationMs(sp map[string]any) float64 {
	if dur, ok := sp["durationMs"].(float64); ok && dur != 0 {
		return math.Round(dur*100) / 100
	}
	start, hasStart := unixNano(sp["startTimeUnixNano"])
	end, hasEnd := unixNano(sp["endTimeUnixNano"])
	if hasStart && hasEnd && end >= start {
		return math.Round((float64(end-start)/1e6)*100) / 100
	}
	return 0
}

// unixNano reads a number of nanoseconds, which the standard carries as a
// string because it does not fit in a number of 64 bits.
func unixNano(raw any) (uint64, bool) {
	switch value := raw.(type) {
	case float64:
		if value < 0 {
			return 0, false
		}
		return uint64(value), true
	case string:
		parsed, err := strconv.ParseUint(strings.TrimSpace(value), 10, 64)
		if err != nil {
			return 0, false
		}
		return parsed, true
	case uint64:
		return value, true
	case int64:
		// The standard carries the nanoseconds as a string, but a
		// decoder that reads them as a number hands them over as this.
		//
		// The shape was not read, so the length of the span fell back to
		// zero — and every span of the summary was reported with no
		// length at all.
		if value < 0 {
			return 0, false
		}
		return uint64(value), true
	case int:
		if value < 0 {
			return 0, false
		}
		return uint64(value), true
	default:
		return 0, false
	}
}

type SpanRecord struct {
	SpanID        string  `json:"spanId"`
	TraceID       string  `json:"traceId"`
	ParentSpanID  string  `json:"parentSpanId,omitempty"`
	ServiceName   string  `json:"serviceName"`
	OperationName string  `json:"operationName"`
	StatusCode    string  `json:"statusCode"`
	DurationMs    float64 `json:"durationMs"`
	RecordedAt    string  `json:"recordedAt"`
}

type MetricRecord struct {
	Name        string  `json:"name"`
	ServiceName string  `json:"serviceName"`
	Value       float64 `json:"value"`
	Unit        string  `json:"unit"`
	RecordedAt  string  `json:"recordedAt"`
}

type Collector struct {
	mu      sync.RWMutex
	spans   []SpanRecord
	metrics []MetricRecord
}

func NewCollector() *Collector {
	return &Collector{}
}

// ParseTraceparent extracts traceID and parentSpanID from W3C traceparent header.
func ParseTraceparent(header string) (traceID string, parentSpanID string, ok bool) {
	parts := strings.Split(strings.TrimSpace(header), "-")
	if len(parts) != 4 || len(parts[1]) != 32 || len(parts[2]) != 16 {
		return "", "", false
	}
	return parts[1], parts[2], true
}

func randomHex(n int) string {
	b := make([]byte, n)
	_, _ = rand.Read(b)
	return hex.EncodeToString(b)
}

func (c *Collector) IngestTraces(payload map[string]any) int {
	now := time.Now().UTC().Format(time.RFC3339)
	var ingested []SpanRecord

	rsList, _ := payload["resourceSpans"].([]any)
	for _, rsRaw := range rsList {
		rs, _ := rsRaw.(map[string]any)
		serviceName := "craft-service"
		if res, ok := rs["resource"].(map[string]any); ok {
			if attrs, ok := res["attributes"].([]any); ok {
				for _, aRaw := range attrs {
					a, _ := aRaw.(map[string]any)
					if a["key"] == "service.name" {
						if v, ok := a["value"].(map[string]any); ok {
							if s, ok := v["stringValue"].(string); ok && s != "" {
								serviceName = s
							}
						}
					}
				}
			}
		}

		scopeSpans, _ := rs["scopeSpans"].([]any)
		for _, ssRaw := range scopeSpans {
			ss, _ := ssRaw.(map[string]any)
			spans, _ := ss["spans"].([]any)
			for _, spRaw := range spans {
				sp, _ := spRaw.(map[string]any)
				spanID, _ := sp["spanId"].(string)
				if spanID == "" {
					spanID = randomHex(8)
				}
				traceID, _ := sp["traceId"].(string)
				if traceID == "" {
					traceID = randomHex(16)
				}
				parentSpanID, _ := sp["parentSpanId"].(string)
				opName, _ := sp["name"].(string)
				if opName == "" {
					opName = "craft.span"
				}
				dur := spanDurationMs(sp)
				statusCode := spanStatus(sp)
				ingested = append(ingested, SpanRecord{
					SpanID:        spanID,
					TraceID:       traceID,
					ParentSpanID:  parentSpanID,
					ServiceName:   serviceName,
					OperationName: opName,
					StatusCode:    statusCode,
					DurationMs:    dur,
					RecordedAt:    now,
				})
			}
		}
	}

	c.mu.Lock()
	c.spans = append(ingested, c.spans...)
	if len(c.spans) > 500 {
		c.spans = c.spans[:500]
	}
	c.mu.Unlock()
	return len(ingested)
}

func (c *Collector) IngestMetrics(items []MetricRecord) int {
	now := time.Now().UTC().Format(time.RFC3339)
	for i := range items {
		if items[i].RecordedAt == "" {
			items[i].RecordedAt = now
		}
		if items[i].ServiceName == "" {
			items[i].ServiceName = "craft-coding-agent"
		}
	}
	c.mu.Lock()
	c.metrics = append(items, c.metrics...)
	if len(c.metrics) > 500 {
		c.metrics = c.metrics[:500]
	}
	c.mu.Unlock()
	return len(items)
}

func (c *Collector) Summary() map[string]any {
	c.mu.RLock()
	defer c.mu.RUnlock()

	total := len(c.spans)
	errCount := 0
	var durSum float64
	services := make(map[string]struct{})
	for _, sp := range c.spans {
		if sp.StatusCode == "ERROR" {
			errCount++
		}
		durSum += sp.DurationMs
		services[sp.ServiceName] = struct{}{}
	}
	avgLat := 0.0
	errRate := 0.0
	if total > 0 {
		avgLat = math.Round((durSum/float64(total))*100) / 100
		errRate = math.Round((float64(errCount)/float64(total))*10000) / 100
	}

	svcList := make([]string, 0, len(services))
	for s := range services {
		svcList = append(svcList, s)
	}
	// The names are ordered.
	//
	// The map of the services is not ordered, and the list was made of
	// its keys as they came — so the same workspace answered with a
	// different order every time. The copy of this summary that the
	// control plane holds was fixed long ago; this one was not, and the
	// services that import this package inherited the change of it.
	sort.Strings(svcList)
	recentLimit := 20
	if len(c.spans) < recentLimit {
		recentLimit = len(c.spans)
	}

	return map[string]any{
		"plane":          "go-control-plane",
		"totalSpans":     total,
		"errorSpans":     errCount,
		"errorRatePct":   errRate,
		"avgLatencyMs":   avgLat,
		"servicesActive": svcList,
		"recentSpans":    c.spans[:recentLimit],
	}
}
