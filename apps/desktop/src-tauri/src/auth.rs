//! The authorization code flow with PKCE S256, and the token it leaves behind.
//!
//! The desktop talks to the control plane over the loopback, and the
//! control plane asks who the caller is before it answers anything of
//! the workspace. So the desktop signs in for itself — it asks the
//! server for a code it can redeem itself, and it holds the token that
//! the code was exchanged for.
//!
//! It used to send nothing at all — so every route of the workspace it
//! asked for was refused, and the panel of the desktop showed the
//! refusal of every request it made.

use base64::engine::general_purpose::URL_SAFE_NO_PAD;
use base64::Engine as _;
use rand::RngCore;
use serde::{Deserialize, Serialize};
use sha2::{Digest, Sha256};

/// The token the desktop holds after it has signed in.
///
/// The names are the ones the server answers with — the server answers
/// with `access_token`, `token_type` and `expires_in`.
#[derive(Debug, Clone, Serialize, Deserialize)]
#[serde(rename_all = "snake_case")]
pub struct CraftAccessToken {
    pub access_token: String,
    pub token_type: String,
    pub expires_in: u64,
    #[serde(default)]
    pub scope: String,
}

/// The authorization code the server issued.
///
/// The server answers with `expiresIn` for this one — the names of the
/// answer are not the same for every field of it.
#[derive(Debug, Clone, Serialize, Deserialize)]
#[serde(rename_all = "camelCase")]
pub struct CraftAuthorizationCode {
    pub code: String,
    #[serde(default)]
    pub expires_in: u64,
}

/// The verifier and the challenge it produces.
///
/// The verifier is a secret the client keeps and the challenge is what it
/// shows the server, so the server can check the code was issued to
/// somebody who holds the verifier.
#[derive(Debug, Clone)]
pub struct PkcePair {
    pub verifier: String,
    pub challenge: String,
}

impl PkcePair {
    /// Creates a verifier and the challenge that goes with it.
    ///
    /// The verifier is 32 random bytes, which is well above the length the
    /// server insists on, and the challenge is the SHA-256 of it in the
    /// base64url form the specification asks for.
    #[must_use]
    pub fn generate() -> Self {
        let mut bytes = [0_u8; 32];
        rand::thread_rng().fill_bytes(&mut bytes);
        let verifier = URL_SAFE_NO_PAD.encode(bytes);
        let challenge = Self::challenge_for(&verifier);
        Self {
            verifier,
            challenge,
        }
    }

    /// The challenge of a verifier.
    #[must_use]
    pub fn challenge_for(verifier: &str) -> String {
        let digest = Sha256::digest(verifier.as_bytes());
        URL_SAFE_NO_PAD.encode(digest)
    }
}

#[cfg(test)]
mod tests {
    #![allow(clippy::unwrap_used, clippy::expect_used, clippy::panic)]

    use super::*;

    /// The answer of the server can be read.
    ///
    /// The server answers with `access_token`, `token_type` and
    /// `expires_in` — the names of the answer of the standard of OAuth.
    /// They used to be read as the camel case of them, so the answer of
    /// the server could never be read and the sign-in was a code that
    /// could never succeed.
    #[test]
    fn the_answer_of_the_server_can_be_read() {
        let answer = r#"{"access_token":"at_abc","token_type":"Bearer","expires_in":3600}"#;
        let token: CraftAccessToken = serde_json::from_str(answer).expect("the answer is read");
        assert_eq!(token.access_token, "at_abc");
        assert_eq!(token.token_type, "Bearer");
        assert_eq!(token.expires_in, 3600);
    }

    /// The code of the server can be read.
    #[test]
    fn the_code_of_the_server_can_be_read() {
        let answer = r#"{"code":"craft_ac_abc","expiresIn":60}"#;
        let code: CraftAuthorizationCode =
            serde_json::from_str(answer).expect("the answer is read");
        assert_eq!(code.code, "craft_ac_abc");
        assert_eq!(code.expires_in, 60);
    }

    #[test]
    fn the_challenge_of_a_verifier_is_the_sha256_of_it() {
        let verifier = "craft-pkce-verifier-99bellum-d1-test";
        let expected = {
            use sha2::Digest as _;
            let digest = Sha256::digest(verifier.as_bytes());
            URL_SAFE_NO_PAD.encode(digest)
        };
        assert_eq!(PkcePair::challenge_for(verifier), expected);
    }

    #[test]
    fn a_generated_verifier_is_long_enough_for_the_server() {
        let pair = PkcePair::generate();
        assert!(
            pair.verifier.len() >= 32,
            "the verifier has to satisfy the length the server insists on"
        );
        assert_eq!(pair.challenge, PkcePair::challenge_for(&pair.verifier));
        assert!(
            !pair.challenge.contains('+')
                && !pair.challenge.contains('/')
                && !pair.challenge.contains('='),
            "the challenge is in the base64url form"
        );
    }

    #[test]
    fn two_generated_pairs_are_different() {
        let a = PkcePair::generate();
        let b = PkcePair::generate();
        assert_ne!(a.verifier, b.verifier);
        assert_ne!(a.challenge, b.challenge);
    }
}
