// The order of the clocks of the changes, asked of the Go plane.
//
// The two planes have to order the changes of the workspace the same
// way — so a device that pushes a change and a server that pulls them
// agree on which came first.
//
// The gate of the order read the source of both sides and looked for
// the comparison. So it passed as long as the comparison was written
// down — and an order that was wrong passed it too.
//
// So this program answers with the order of the clocks it was given,
// and the gate compares the answer with the order of the other plane.
package main

import (
	"encoding/json"
	"fmt"
	"os"

	"github.com/craft-universe/craft-control-plane/internal/brain"
)

type input struct {
	Clocks []string `json:"clocks"`
}

func main() {
	var in input
	if err := json.NewDecoder(os.Stdin).Decode(&in); err != nil {
		fmt.Fprintf(os.Stderr, "the clocks could not be read: %v\n", err)
		os.Exit(1)
	}

	// The order of the clocks, the way the plane orders the changes.
	ordered := append([]string(nil), in.Clocks...)
	for i := 1; i < len(ordered); i++ {
		for j := i; j > 0 && brain.CompareHlc(ordered[j], ordered[j-1]) < 0; j-- {
			ordered[j], ordered[j-1] = ordered[j-1], ordered[j]
		}
	}

	// And the comparison of each pair with the first — so the gate can
	// see the sign of every comparison, and not only the order.
	signs := make([]int, 0, len(in.Clocks))
	for i := 0; i < len(in.Clocks); i++ {
		for j := 0; j < len(in.Clocks); j++ {
			signs = append(signs, brain.CompareHlc(in.Clocks[i], in.Clocks[j]))
		}
	}

	out := map[string]any{"ordered": ordered, "signs": signs}
	if err := json.NewEncoder(os.Stdout).Encode(out); err != nil {
		fmt.Fprintf(os.Stderr, "the order could not be written: %v\n", err)
		os.Exit(1)
	}
}
