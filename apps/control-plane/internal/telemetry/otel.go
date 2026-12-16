package telemetry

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

type SpanRecord struct {
	SpanID        string         `json:"spanId"`
	TraceID       string         `json:"traceId"`
	ServiceName   string         `json:"serviceName"`
	OperationName string         `json:"operationName"`
	StatusCode    string         `json:"statusCode"`
	DurationMs    float64        `json:"durationMs"`
	Attributes    map[string]any `json:"attributes"`
	RecordedAt    string         `json:"recordedAt"`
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
	logs    []LogRecord
}

func NewCollector() *Collector {
	return &Collector{}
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
				opName, _ := sp["name"].(string)
				if opName == "" {
					opName = "craft.span"
				}
				ingested = append(ingested, SpanRecord{
					SpanID:        spanID,
					TraceID:       traceID,
					ServiceName:   serviceName,
					OperationName: opName,
					StatusCode:    spanStatus(sp),
					DurationMs:    spanDurationMs(sp),
					Attributes:    spanAttributes(sp),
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
	retained := len(c.spans)
	c.mu.Unlock()
	// The number that is reported is the number that was written.
	//
	// It used to be the number that was read — so a payload of more spans
	// than the collector holds was reported as accepted, and the spans
	// that did not fit were dropped without a word.
	return retained
}

// spanStatus reads the status of a span.
//
// The standard form of OTLP/JSON carries the code as a number, where 2
// means an error, and the form this plane used before carried it as a
// string. Only the string was read, so every span of a collector that
// speaks the standard was recorded as a good one.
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
// nanoseconds since the epoch, and the form this plane used before carried
// a duration in milliseconds. Only the duration was read, so every span of
// a collector that speaks the standard was recorded as having taken no
// time at all.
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

// spanAttributes reads the attributes of a span.
func spanAttributes(sp map[string]any) map[string]any {
	attrs := map[string]any{}
	list, _ := sp["attributes"].([]any)
	for _, aRaw := range list {
		a, _ := aRaw.(map[string]any)
		key, _ := a["key"].(string)
		if key == "" {
			continue
		}
		value, ok := a["value"].(map[string]any)
		if !ok {
			attrs[key] = ""
			continue
		}
		switch {
		case value["stringValue"] != nil:
			attrs[key] = value["stringValue"]
		case value["intValue"] != nil:
			attrs[key] = value["intValue"]
		case value["doubleValue"] != nil:
			attrs[key] = value["doubleValue"]
		case value["boolValue"] != nil:
			attrs[key] = value["boolValue"]
		default:
			attrs[key] = ""
		}
	}
	return attrs
}

// LogRecord is a log that was recorded.
type LogRecord struct {
	ID          string         `json:"id"`
	ServiceName string         `json:"serviceName"`
	Severity    string         `json:"severity"`
	Body        string         `json:"body"`
	TraceID     string         `json:"traceId"`
	Attributes  map[string]any `json:"attributes"`
	RecordedAt  string         `json:"recordedAt"`
}

// IngestLogs reads the logs of OTLP/JSON.
//
// The contract declares the endpoint of the logs, and it was never
// implemented, so the signal was dropped wherever it came from.
func (c *Collector) IngestLogs(payload map[string]any) int {
	now := time.Now().UTC().Format(time.RFC3339)
	var ingested []LogRecord

	rlList, _ := payload["resourceLogs"].([]any)
	for _, rlRaw := range rlList {
		rl, _ := rlRaw.(map[string]any)
		serviceName := "craft-coding-agent"
		if res, ok := rl["resource"].(map[string]any); ok {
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

		scopeLogs, _ := rl["scopeLogs"].([]any)
		for _, slRaw := range scopeLogs {
			sl, _ := slRaw.(map[string]any)
			records, _ := sl["logRecords"].([]any)
			for _, lrRaw := range records {
				lr, _ := lrRaw.(map[string]any)

				severity := "INFO"
				if text, ok := lr["severityText"].(string); ok && text != "" {
					severity = text
				} else if number, ok := lr["severityNumber"].(float64); ok {
					severity = severityName(int(number))
				}

				body := ""
				if b, ok := lr["body"].(map[string]any); ok {
					if s, ok := b["stringValue"].(string); ok {
						body = s
					}
				}
				traceID, _ := lr["traceId"].(string)

				ingested = append(ingested, LogRecord{
					ID:          "lg_" + randomHex(6),
					ServiceName: serviceName,
					Severity:    severity,
					Body:        body,
					TraceID:     traceID,
					Attributes:  logAttributes(lr),
					RecordedAt:  now,
				})
			}
		}
	}

	c.mu.Lock()
	c.logs = append(ingested, c.logs...)
	if len(c.logs) > 500 {
		c.logs = c.logs[:500]
	}
	retained := len(c.logs)
	c.mu.Unlock()
	// The number that is reported is the number that was written.
	return retained
}

// logAttributes reads the attributes of a log.
func logAttributes(lr map[string]any) map[string]any {
	attrs := map[string]any{}
	list, _ := lr["attributes"].([]any)
	for _, aRaw := range list {
		a, _ := aRaw.(map[string]any)
		key, _ := a["key"].(string)
		if key == "" {
			continue
		}
		value, ok := a["value"].(map[string]any)
		if !ok {
			attrs[key] = ""
			continue
		}
		switch {
		case value["stringValue"] != nil:
			attrs[key] = value["stringValue"]
		case value["intValue"] != nil:
			attrs[key] = value["intValue"]
		case value["doubleValue"] != nil:
			attrs[key] = value["doubleValue"]
		case value["boolValue"] != nil:
			attrs[key] = value["boolValue"]
		default:
			attrs[key] = ""
		}
	}
	return attrs
}

// severityName is the name of a severity, from the number the standard
// carries. The numbers are the ones the standard of the severity defines,
// from TRACE at 1 to FATAL at 24.
func severityName(number int) string {
	switch {
	case number <= 2:
		return "TRACE"
	case number <= 4:
		return "DEBUG"
	case number <= 8:
		return "INFO"
	case number <= 12:
		return "WARN"
	case number <= 17:
		return "ERROR"
	case number <= 24:
		return "FATAL"
	default:
		return "INFO"
	}
}

// ListLogs reads the logs that were recorded.
func (c *Collector) ListLogs(limit int) []LogRecord {
	c.mu.RLock()
	defer c.mu.RUnlock()
	if limit <= 0 || limit > len(c.logs) {
		limit = len(c.logs)
	}
	out := make([]LogRecord, limit)
	copy(out, c.logs[:limit])
	return out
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
	retained := len(c.metrics)
	c.mu.Unlock()
	// The number that is reported is the number that was written.
	return retained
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
	// different order every time, and a client that compares the answers
	// saw a change that was not one.
	sort.Strings(svcList)
	recentLimit := 20
	if len(c.spans) < recentLimit {
		recentLimit = len(c.spans)
	}

	// The turns of the agent and the calls of its tools.
	agentTurns := 0
	toolInvocations := 0
	for _, sp := range c.spans {
		if strings.HasPrefix(sp.OperationName, "agent.turn") {
			agentTurns++
		}
		if strings.HasPrefix(sp.OperationName, "agent.tool") {
			toolInvocations++
		}
	}
	// The tokens of the workspace.
	totalTokens := 0.0
	for _, m := range c.metrics {
		if m.Name == "agent.tokens.total" {
			totalTokens += m.Value
		}
	}

	return map[string]any{
		"plane":           "go-control-plane",
		"totalSpans":      total,
		"errorSpans":      errCount,
		"errorRatePct":    errRate,
		"avgLatencyMs":    avgLat,
		"servicesActive":  svcList,
		"recentSpans":     c.spans[:recentLimit],
		"agentTurns":      agentTurns,
		"toolInvocations": toolInvocations,
		"totalTokens":     totalTokens,
	}
}
