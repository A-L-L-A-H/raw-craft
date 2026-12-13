package telemetry

import (
	"testing"
)

// TestASpanOfTheStandardFormIsRead
//
// The standard form of OTLP/JSON carries the code of the status as a
// number, where 2 means an error, and the start and the end of the span
// as nanoseconds since the epoch. The collector read only the form this
// plane used before, so every span of a collector that speaks the
// standard was recorded as a good one that took no time at all.
func TestASpanOfTheStandardFormIsRead(t *testing.T) {
	collector := NewCollector()

	ingested := collector.IngestTraces(map[string]any{
		"resourceSpans": []any{
			map[string]any{
				"resource": map[string]any{
					"attributes": []any{
						map[string]any{
							"key": "service.name",
							"value": map[string]any{
								"stringValue": "craft-standard",
							},
						},
					},
				},
				"scopeSpans": []any{
					map[string]any{
						"spans": []any{
							map[string]any{
								"spanId":            "span-1",
								"traceId":           "trace-1",
								"name":              "agent.turn",
								"startTimeUnixNano": "1700000000000000000",
								"endTimeUnixNano":   "1700000000250000000",
								"status": map[string]any{
									"code": float64(2),
								},
								"attributes": []any{
									map[string]any{
										"key": "tool.name",
										"value": map[string]any{
											"stringValue": "apply_patch",
										},
									},
								},
							},
						},
					},
				},
			},
		},
	})

	if ingested != 1 {
		t.Fatalf("the collector took %d spans, expected 1", ingested)
	}

	spans := collector.spans
	if len(spans) != 1 {
		t.Fatalf("the collector holds %d spans, expected 1", len(spans))
	}

	span := spans[0]

	if span.StatusCode != "ERROR" {
		t.Errorf("the status was read as %q, expected ERROR", span.StatusCode)
	}
	if span.DurationMs != 250 {
		t.Errorf("the duration was read as %v milliseconds, expected 250", span.DurationMs)
	}
	if span.ServiceName != "craft-standard" {
		t.Errorf("the service was read as %q, expected craft-standard", span.ServiceName)
	}
	if span.OperationName != "agent.turn" {
		t.Errorf("the operation was read as %q, expected agent.turn", span.OperationName)
	}
	if span.Attributes["tool.name"] != "apply_patch" {
		t.Errorf("the attributes were read as %v, expected the tool name", span.Attributes)
	}
}

// TestTheFormThisPlaneUsedBeforeIsStillRead
func TestTheFormThisPlaneUsedBeforeIsStillRead(t *testing.T) {
	collector := NewCollector()

	collector.IngestTraces(map[string]any{
		"resourceSpans": []any{
			map[string]any{
				"scopeSpans": []any{
					map[string]any{
						"spans": []any{
							map[string]any{
								"spanId":     "span-2",
								"traceId":    "trace-2",
								"name":       "agent.turn",
								"durationMs": float64(12.5),
								"status": map[string]any{
									"code": "ERROR",
								},
							},
						},
					},
				},
			},
		},
	})

	span := collector.spans[0]
	if span.StatusCode != "ERROR" {
		t.Errorf("the status was read as %q, expected ERROR", span.StatusCode)
	}
	if span.DurationMs != 12.5 {
		t.Errorf("the duration was read as %v milliseconds, expected 12.5", span.DurationMs)
	}
}

// TestBothPlanesReadTheSameSpanTheSameWay
//
// The edge worker reads the standard form as well, so a collector that
// speaks the standard is understood by both planes.
func TestBothPlanesReadTheSameSpanTheSameWay(t *testing.T) {
	collector := NewCollector()

	collector.IngestTraces(map[string]any{
		"resourceSpans": []any{
			map[string]any{
				"scopeSpans": []any{
					map[string]any{
						"spans": []any{
							map[string]any{
								"name":              "agent.turn",
								"startTimeUnixNano": float64(1700000000000000000),
								"endTimeUnixNano":   float64(1700000000250000000),
								"status":            map[string]any{"code": float64(2)},
							},
						},
					},
				},
			},
		},
	})

	span := collector.spans[0]
	if span.DurationMs != 250 {
		t.Errorf("the duration was read as %v milliseconds, expected 250", span.DurationMs)
	}
	if span.StatusCode != "ERROR" {
		t.Errorf("the status was read as %q, expected ERROR", span.StatusCode)
	}
}

// TestASummaryCountsTheSpansThatFailed
func TestASummaryCountsTheSpansThatFailed(t *testing.T) {
	collector := NewCollector()

	collector.IngestTraces(map[string]any{
		"resourceSpans": []any{
			map[string]any{
				"scopeSpans": []any{
					map[string]any{
						"spans": []any{
							map[string]any{
								"name":              "a",
								"startTimeUnixNano": "1700000000000000000",
								"endTimeUnixNano":   "1700000000100000000",
							},
							map[string]any{
								"name":              "b",
								"startTimeUnixNano": "1700000000000000000",
								"endTimeUnixNano":   "1700000000300000000",
								"status":            map[string]any{"code": float64(2)},
							},
						},
					},
				},
			},
		},
	})

	summary := collector.Summary()
	if summary["totalSpans"] != 2 {
		t.Errorf("the summary counted %v spans, expected 2", summary["totalSpans"])
	}
	if summary["errorSpans"] != 1 {
		t.Errorf("the summary counted %v failed spans, expected 1", summary["errorSpans"])
	}
	if summary["avgLatencyMs"] != float64(200) {
		t.Errorf("the summary averaged %v milliseconds, expected 200", summary["avgLatencyMs"])
	}
}
