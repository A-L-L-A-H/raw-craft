//! Exact-precision double-entry accounting & payroll reconciliation engine (zero floating-point drift).

#![cfg_attr(test, allow(clippy::unwrap_used, clippy::expect_used, clippy::panic))]

use serde::{Deserialize, Serialize};
use sha2::{Digest, Sha256};
use std::fmt::Write as _;

#[derive(Debug, Clone, Serialize, Deserialize)]
#[serde(rename_all = "camelCase")]
pub struct LedgerEntryInput {
    pub ref_code: String,
    /// The amount in cents. A 128-bit integer keeps a single entry beyond the
    /// 64-bit range representable, and the totals are reported as exact
    /// decimal strings.
    #[serde(deserialize_with = "deserialize_amount")]
    pub debit_cents: i128,
    #[serde(deserialize_with = "deserialize_amount")]
    pub credit_cents: i128,
    pub currency: String,
}

/// Accepts an amount that arrives either as a JSON number or as a decimal
/// string, so a caller can send an exact amount without it passing through a
/// float.
fn deserialize_amount<'de, D>(deserializer: D) -> Result<i128, D::Error>
where
    D: serde::Deserializer<'de>,
{
    use serde::de::Error as _;

    #[derive(Deserialize)]
    #[serde(untagged)]
    enum Amount {
        /// A number of the JSON.
        ///
        /// It used to be read as an `i128` directly, and a number of the
        /// JSON is a float as far as serde is concerned — so every amount
        /// that was sent as a number was refused with a 422, and the
        /// bridge fell back to the TypeScript engine without saying so.
        Number(serde_json::Number),
        Text(String),
    }

    match Amount::deserialize(deserializer)? {
        Amount::Number(value) => {
            if let Some(integer) = value.as_i64() {
                return Ok(i128::from(integer));
            }
            if let Some(integer) = value.as_u64() {
                return Ok(i128::from(integer));
            }
            // A number that is not a whole number is not an amount.
            let text = value.to_string();
            Err(D::Error::custom(format!(
                "invalid amount '{text}': an amount is a whole number of cents"
            )))
        }
        Amount::Text(text) => text
            .trim()
            .parse::<i128>()
            .map_err(|err| D::Error::custom(format!("invalid amount '{text}': {err}"))),
    }
}

impl LedgerEntryInput {
    /// Builds an entry from a decimal string, so a caller that received the
    /// amount as JSON text does not have to round-trip it through a float.
    #[must_use]
    pub fn from_amounts(
        ref_code: impl Into<String>,
        debit_cents: i128,
        credit_cents: i128,
        currency: impl Into<String>,
    ) -> Self {
        Self {
            ref_code: ref_code.into(),
            debit_cents,
            credit_cents,
            currency: currency.into(),
        }
    }
}

#[derive(Debug, Clone, Serialize, Deserialize)]
#[serde(rename_all = "camelCase")]
pub struct LedgerReconciliationResult {
    pub engine: String,
    pub balanced: bool,
    /// The exact totals, rendered as decimal strings so a ledger beyond the
    /// 64-bit range is reported faithfully instead of silently truncated.
    pub total_debit_cents: String,
    pub total_credit_cents: String,
    pub variance_cents: String,
    pub entry_count: usize,
    pub checksum: String,
}

#[must_use]
pub fn reconcile_double_entry(entries: &[LedgerEntryInput]) -> LedgerReconciliationResult {
    // The totals are whole numbers of cents, and they are kept as such.
    //
    // They used to be kept as decimals, and a decimal cannot hold a whole
    // number beyond ninety-six bits — so a ledger whose total was larger
    // panicked the sidecar, and the client got an empty answer.
    let mut total_debit: i128 = 0;
    let mut total_credit: i128 = 0;
    let mut canonical = String::new();

    for (idx, entry) in entries.iter().enumerate() {
        if idx > 0 {
            canonical.push('|');
        }
        total_debit = total_debit.saturating_add(entry.debit_cents);
        total_credit = total_credit.saturating_add(entry.credit_cents);
        let _ = write!(
            canonical,
            "{}:{}:{}:{}",
            entry.ref_code, entry.debit_cents, entry.credit_cents, entry.currency
        );
    }

    let variance = total_debit.saturating_sub(total_credit);
    let mut hasher = Sha256::new();
    hasher.update(canonical.as_bytes());
    let checksum = hex::encode(hasher.finalize());

    LedgerReconciliationResult {
        engine: "rust-compute".to_string(),
        balanced: variance == 0,
        total_debit_cents: format_cents(total_debit),
        total_credit_cents: format_cents(total_credit),
        variance_cents: format_cents(variance),
        entry_count: entries.len(),
        checksum,
    }
}

/// Renders a whole number of cents as a plain integer string.
///
/// The totals are exact; rendering them as a string keeps a ledger whose
/// totals exceed the 64-bit range from being truncated to zero, which used to
/// make a perfectly balanced ledger report as unbalanced.
fn format_cents(value: i128) -> String {
    let rendered = value.to_string();
    if rendered == "-0" {
        "0".to_string()
    } else {
        rendered
    }
}

#[cfg(test)]
mod tests {
    use super::*;
    use craft_contracts::load_engine_parity_vectors;
    use std::str::FromStr;

    /// An amount that is sent as a number is an amount.
    ///
    /// A number of the JSON is a float as far as serde is concerned, so
    /// every amount that was sent as a number was refused with a 422 — and
    /// the bridge fell back to the TypeScript engine without saying so.
    #[test]
    fn accepts_an_amount_that_is_sent_as_a_number() {
        let entries: Vec<LedgerEntryInput> = serde_json::from_str(
            r#"[
                {"refCode":"A","debitCents":1200,"creditCents":0,"currency":"USD"},
                {"refCode":"B","debitCents":0,"creditCents":1200,"currency":"USD"}
            ]"#,
        )
        .expect("the entries are read");

        let result = reconcile_double_entry(&entries);
        assert!(result.balanced, "the ledger is balanced");
        assert_eq!(result.total_debit_cents, "1200");
        assert_eq!(result.total_credit_cents, "1200");
        assert_eq!(result.variance_cents, "0");
    }

    /// A total beyond the range of a decimal is still a total.
    ///
    /// The totals used to be kept as decimals, and a decimal cannot hold a
    /// whole number beyond ninety-six bits — so a ledger whose total was
    /// larger panicked the sidecar, and the client got an empty answer.
    #[test]
    fn a_total_beyond_the_range_of_a_decimal_is_still_a_total() {
        let huge = "79228162514264337593543950335";
        let entries: Vec<LedgerEntryInput> = serde_json::from_str(&format!(
            r#"[{{"refCode":"A","debitCents":"{huge}","creditCents":"0","currency":"USD"}}]"#
        ))
        .expect("the entries are read");

        let result = reconcile_double_entry(&entries);
        assert_eq!(result.total_debit_cents, huge);
        assert_eq!(result.variance_cents, huge);
        assert!(!result.balanced, "the ledger is not balanced");
    }

    /// A difference of one cent is a difference of one cent.
    #[test]
    fn a_difference_of_one_cent_is_a_difference() {
        let entries: Vec<LedgerEntryInput> = serde_json::from_str(
            r#"[
                {"refCode":"A","debitCents":"9007199254740993","creditCents":"0","currency":"USD"},
                {"refCode":"B","debitCents":"0","creditCents":"9007199254740992","currency":"USD"}
            ]"#,
        )
        .expect("the entries are read");

        let result = reconcile_double_entry(&entries);
        assert!(!result.balanced, "the ledger is not balanced");
        assert_eq!(result.variance_cents, "1", "the difference is one cent");
    }

    fn entry(ref_code: &str, debit: &str, credit: &str) -> LedgerEntryInput {
        LedgerEntryInput {
            ref_code: ref_code.to_string(),
            debit_cents: i128::from_str(debit).expect("debit must parse"),
            credit_cents: i128::from_str(credit).expect("credit must parse"),
            currency: "USD".to_string(),
        }
    }

    /// The Rust engine and the TypeScript engine must reach the same totals.
    /// The vectors in contracts/engine-parity-vectors.json are shared by both.
    #[test]
    fn matches_the_shared_parity_vectors() {
        let vectors = load_engine_parity_vectors().expect("parity vectors must parse");
        assert!(
            !vectors.ledger.cases.is_empty(),
            "the parity vectors must not be empty"
        );

        for vector in &vectors.ledger.cases {
            let entries: Vec<LedgerEntryInput> = vector
                .entries
                .iter()
                .map(|e| entry(&e.ref_code, &e.debit_cents, &e.credit_cents))
                .collect();
            let result = reconcile_double_entry(&entries);

            assert_eq!(
                result.balanced, vector.balanced,
                "ledger vector '{}' disagreed on the balanced verdict",
                vector.name
            );
            assert_eq!(
                result.total_debit_cents, vector.total_debit_cents,
                "ledger vector '{}' disagreed on the debit total",
                vector.name
            );
            assert_eq!(
                result.total_credit_cents, vector.total_credit_cents,
                "ledger vector '{}' disagreed on the credit total",
                vector.name
            );
            assert_eq!(
                result.variance_cents, vector.variance_cents,
                "ledger vector '{}' disagreed on the variance",
                vector.name
            );
            assert_eq!(
                result.entry_count, vector.entry_count,
                "ledger vector '{}' disagreed on the entry count",
                vector.name
            );
        }
    }

    #[test]
    fn a_balanced_ledger_beyond_the_64_bit_range_stays_balanced() {
        let entries = vec![
            entry("A", "9000000000000000000", "0"),
            entry("B", "9000000000000000000", "0"),
            entry("C", "0", "18000000000000000000"),
        ];
        let result = reconcile_double_entry(&entries);
        assert!(result.balanced, "a balanced ledger must report as balanced");
        assert_eq!(result.total_debit_cents, "18000000000000000000");
        assert_eq!(result.total_credit_cents, "18000000000000000000");
        assert_eq!(result.variance_cents, "0");
    }
}
