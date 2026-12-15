package gocontracts

import "testing"

// The bundle of the contracts has to be whole.
//
// The package embedded a folder that was never there, so it could not be
// built at all — while its manifest promised the contracts of the
// workspace.
func TestTheBundleIsWhole(t *testing.T) {
	sv, err := VerifyBundleIntegrity()
	if err != nil {
		t.Fatalf("the bundle is not whole: %v", err)
	}
	if sv.SchemaVersion == "" {
		t.Fatal("the bundle carries no version")
	}
	if len(sv.Files) == 0 {
		t.Fatal("the bundle carries no contracts")
	}
	t.Logf("the bundle holds %d contracts at version %s", len(sv.Files), sv.SchemaVersion)
}
