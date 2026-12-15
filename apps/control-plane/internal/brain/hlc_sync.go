package brain

import (
	"sort"
	"sync"
)

type SyncedTask struct {
	TaskID      string   `json:"taskId"`
	Title       string   `json:"title"`
	Status      string   `json:"status"`
	Priority    string   `json:"priority"`
	Domain      string   `json:"domain"`
	WorldSlug   string   `json:"worldSlug"`
	Owner       string   `json:"owner"`
	DependsOn   []string `json:"dependsOn"`
	Tags        []string `json:"tags"`
	ContentHash string   `json:"contentHash"`
	HLC         string   `json:"hlc"`
	DeviceID    string   `json:"deviceId"`
	UpdatedAt   string   `json:"updatedAt"`
}

type SyncStore struct {
	mu    sync.RWMutex
	tasks map[string]SyncedTask
}

func NewSyncStore() *SyncStore {
	return &SyncStore{
		tasks: make(map[string]SyncedTask),
	}
}

func (s *SyncStore) Push(incoming []SyncedTask) (applied int, ignoredStale int) {
	s.mu.Lock()
	defer s.mu.Unlock()
	for _, t := range incoming {
		if t.TaskID == "" {
			continue
		}
		// A value that is not a clock cannot be compared, so it is refused
		// rather than allowed to win over a clock that is.
		if !IsHlcShape(t.HLC) {
			ignoredStale++
			continue
		}
		if existing, exists := s.tasks[t.TaskID]; exists && CompareHlc(existing.HLC, t.HLC) > 0 {
			ignoredStale++
			continue
		}
		s.tasks[t.TaskID] = t
		applied++
	}
	return applied, ignoredStale
}

func (s *SyncStore) Pull(sinceHLC string) []SyncedTask {
	s.mu.RLock()
	defer s.mu.RUnlock()
	out := make([]SyncedTask, 0, len(s.tasks))
	for _, t := range s.tasks {
		if sinceHLC == "" || CompareHlc(t.HLC, sinceHLC) > 0 {
			out = append(out, t)
		}
	}
	// The tasks are ordered by their clock.
	//
	// They used to be ordered by the text of the clock, and the text is
	// not the clock: 'Z' comes before 'a' by the text and after it by the
	// clock. So the two planes handed the tasks back in a different order,
	// and a client that applies them in that order applied them in a
	// different sequence depending on which plane answered.
	sort.Slice(out, func(i, j int) bool {
		return CompareHlc(out[i].HLC, out[j].HLC) < 0
	})
	return out
}
