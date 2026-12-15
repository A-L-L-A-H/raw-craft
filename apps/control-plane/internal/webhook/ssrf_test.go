package webhook

import "testing"

// An address that is written as a number is an address.
//
// "2130706433" is the loopback written in base ten, "0x7f000001" is it in
// base sixteen, and "017700000001" is it in base eight. The parser of the
// address refused all of them, so they were treated as names — and a name
// was never resolved.
func TestNumericFormsOfTheLoopbackAreRefused(t *testing.T) {
	for _, uri := range []string{
		"https://2130706433/hook",
		"https://0x7f000001/hook",
		"https://017700000001/hook",
		"https://127.1/hook",
		"https://127.0.0.1/hook",
		"https://169.254.169.254/hook",
		"https://10.0.0.1/hook",
		"https://192.168.1.1/hook",
		"https://[::1]/hook",
	} {
		if err := ValidateSafeWebhookURL(uri); err == nil {
			t.Errorf("the address %q is accepted", uri)
		}
	}
}

// The name of the local machine is refused.
func TestInternalNamesAreRefused(t *testing.T) {
	for _, uri := range []string{
		"https://localhost/hook",
		"https://foo.local/hook",
		"https://foo.internal/hook",
		"http://hooks.example/hook",
	} {
		if err := ValidateSafeWebhookURL(uri); err == nil {
			t.Errorf("the address %q is accepted", uri)
		}
	}
}
