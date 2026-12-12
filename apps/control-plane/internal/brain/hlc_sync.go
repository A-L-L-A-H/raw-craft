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
		if existing, exists := s.tasks[t.TaskID]; exists && existing.HLC > t.HLC {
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
		if sinceHLC == "" || t.HLC > sinceHLC {
			out = append(out, t)
		}
	}
	sort.Slice(out, func(i, j int) bool {
		return out[i].HLC > out[j].HLC
	})
	return out
}
