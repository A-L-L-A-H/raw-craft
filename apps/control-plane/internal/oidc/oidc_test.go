package oidc

import "testing"

// The redirect of a client of the contract has to be accepted.
//
// The scheme of the workspace is registered by four of the five clients of
// the contract — the mobile client, the desktop client, the coding agent
// and the server gateway. It was refused here, so those four clients could
// never obtain a code, while the edge worker handed them one.
func TestValidateRedirectURIAcceptsTheRedirectsOfTheContract(t *testing.T) {
	for _, uri := range []string{
		"craft://callback",
		"http://localhost:5173/auth/callback",
		"http://localhost:1420/auth/callback",
		"http://localhost:3000/auth/callback",
		"http://localhost:3000/api/control-plane/auth/callback",
		"https://app.craft.bellum.workers.dev/auth/callback",
	} {
		if !validateRedirectURI(uri) {
			t.Errorf("the redirect %q of the contract is refused", uri)
		}
	}
}

// The address of a stranger is refused.
//
// The code of an authorization must not be handed to an address the
// workspace does not know, so the plain http is only allowed on the local
// machine, and the scheme of the workspace is the one the contract
// registers.
//
// The https of a stranger passes this check — the list of the contract
// is what refuses it, and that check is a separate one.
func TestValidateRedirectURIRefusesTheAddressOfAStranger(t *testing.T) {
	for _, uri := range []string{
		"http://attacker.example/steal",
		"ftp://attacker.example/steal",
		"javascript:alert(1)",
		"not-a-uri",
		"",
	} {
		if validateRedirectURI(uri) {
			t.Errorf("the address %q of a stranger is accepted", uri)
		}
	}
}
