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

// MaxSyncedTasks is how many tasks the store holds.
//
// The store is in memory, and it grows with every task that is pushed
// to it — so a service that pushed two hundred thousand tasks filled the
// memory of the control plane, and a pull handed all of them back in
// one answer.
//
// So the store holds a bounded number of tasks, and the oldest are
// removed when there are more. The oldest are the ones with the
// smallest clock — and a device that asks for them again gets them from
// the device that has them.
const MaxSyncedTasks = 10000

type SyncStore struct {
	mu    sync.RWMutex
	tasks map[string]SyncedTask
}

func NewSyncStore() *SyncStore {
	return &SyncStore{
		tasks: make(map[string]SyncedTask),
	}
}

// evict removes the oldest tasks when there are more than the store holds.
//
// The oldest are the ones with the smallest clock — so the tasks that
// are removed are the ones a device that is behind would ask for first,
// and the ones a device that is up to date would not.
//
// Enough are removed to bring the store well under its bound — so a
// push of a great many tasks does not sort them all every time.
func (s *SyncStore) evict() {
	if len(s.tasks) <= MaxSyncedTasks {
		return
	}
	ordered := make([]SyncedTask, 0, len(s.tasks))
	for _, t := range s.tasks {
		ordered = append(ordered, t)
	}
	sort.Slice(ordered, func(i, j int) bool {
		return CompareHlc(ordered[i].HLC, ordered[j].HLC) < 0
	})
	excess := len(s.tasks) - MaxSyncedTasks*9/10
	for _, t := range ordered[:excess] {
		delete(s.tasks, t.TaskID)
	}
}

func (s *SyncStore) Push(incoming []SyncedTask) (applied int, ignoredStale int) {
	s.mu.Lock()
	defer s.mu.Unlock()
	now := NowMs()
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
		// The clock has to be within the drift the protocol allows.
		//
		// The protocol declares the drift, and nothing read it — so a
		// device whose clock was an hour ahead was taken at its word, and
		// its change won against every change of every other device. And
		// it kept winning: the change of the other device was older than
		// the change of the device that was ahead, so it was dropped as
		// stale. So one device with a wrong clock silenced every other
		// device of the workspace.
		if !ClockWithinDrift(t.HLC, now) {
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
	// The store holds a bounded number of tasks — so a push that brings
	// more than it holds does not fill the memory of the plane.
	//
	// The removal is done when the store is over its bound and not on
	// every push — so a push of many tasks does not sort them all every
	// time.
	if len(s.tasks) > MaxSyncedTasks {
		s.evict()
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
