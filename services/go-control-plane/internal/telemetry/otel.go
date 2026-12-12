package telemetry

import gootel "github.com/craft-universe/craft/packages/go-otel"

type SpanRecord = gootel.SpanRecord
type MetricRecord = gootel.MetricRecord
type Collector = gootel.Collector

func NewCollector() *Collector {
	return gootel.NewCollector()
}

func ParseTraceparent(header string) (string, string, bool) {
	return gootel.ParseTraceparent(header)
}
