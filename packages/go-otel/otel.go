package gootel

import (
	"crypto/rand"
	"encoding/hex"
	"math"
	"strings"
	"sync"
	"time"
)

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
				dur, _ := sp["durationMs"].(float64)
				statusCode := "OK"
				if st, ok := sp["status"].(map[string]any); ok {
					if code, ok := st["code"].(string); ok && code == "ERROR" {
						statusCode = "ERROR"
					}
				}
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
