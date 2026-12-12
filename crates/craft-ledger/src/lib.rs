//! Exact-precision double-entry accounting & payroll reconciliation engine (zero floating-point drift).

#![cfg_attr(test, allow(clippy::unwrap_used, clippy::expect_used, clippy::panic))]

use rust_decimal::Decimal;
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
        Number(i128),
        Text(String),
    }

    match Amount::deserialize(deserializer)? {
        Amount::Number(value) => Ok(value),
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
    let mut total_debit = Decimal::ZERO;
    let mut total_credit = Decimal::ZERO;
    let mut canonical = String::new();

    for (idx, entry) in entries.iter().enumerate() {
        if idx > 0 {
            canonical.push('|');
        }
        total_debit += Decimal::from(entry.debit_cents);
        total_credit += Decimal::from(entry.credit_cents);
        let _ = write!(
            canonical,
            "{}:{}:{}:{}",
            entry.ref_code, entry.debit_cents, entry.credit_cents, entry.currency
        );
    }

    let variance = total_debit - total_credit;
    let mut hasher = Sha256::new();
    hasher.update(canonical.as_bytes());
    let checksum = hex::encode(hasher.finalize());

    LedgerReconciliationResult {
        engine: "rust-compute".to_string(),
        balanced: variance.is_zero(),
        total_debit_cents: format_decimal(total_debit),
        total_credit_cents: format_decimal(total_credit),
        variance_cents: format_decimal(variance),
        entry_count: entries.len(),
        checksum,
    }
}

/// Renders a decimal as a plain integer string.
///
/// The totals are exact; rendering them as a string keeps a ledger whose
/// totals exceed the 64-bit range from being truncated to zero, which used to
/// make a perfectly balanced ledger report as unbalanced.
fn format_decimal(value: Decimal) -> String {
    let rendered = value.trunc().to_string();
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
