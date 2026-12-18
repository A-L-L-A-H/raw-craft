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
    /// Why the ledger was refused, when it was refused.
    ///
    /// A ledger whose total is out of range is refused — and the refusal
    /// is carried in the answer, so the caller is told that the ledger
    /// was not reconciled instead of being handed a number that is
    /// wrong.
    ///
    /// The field is absent from the answer of a ledger that reconciled.
    #[serde(default, skip_serializing_if = "Option::is_none")]
    pub refused: Option<String>,
}

/// Why a ledger could not be reconciled.
///
/// The accounting is exact, so a total that does not fit is REFUSED — and
/// not silently saturated.
///
/// The totals used to be saturated, and the saturation hid the difference:
/// a debit of `i128::MAX + 10` against a credit of `i128::MAX + 8` — a
/// true difference of two cents — was reported as balanced, with a
/// variance of zero. So the verdict of the ledger depended on whether the
/// sidecar happened to be running: the TypeScript engine answered
/// "unbalanced, two cents", and the Rust engine answered "balanced".
#[derive(Debug, Clone, PartialEq, Eq)]
pub enum LedgerError {
    /// A total of the accounting does not fit in the range it holds.
    ///
    /// The three variants of it were three variants of an enum — and
    /// the lint of the workspace refused them, because they all carried
    /// the same suffix. So the kind of the total is a field now, and
    /// the enum carries one variant.
    TotalOutOfRange {
        /// Which total went out of range.
        kind: LedgerTotalKind,
        /// The entry the total went out of range on.
        entry_index: usize,
        /// The total that could not be held.
        total: String,
        /// The total of the credits, when it is the difference that does
        /// not fit.
        total_credit_cents: String,
    },
}

/// Which total of the accounting does not fit.
#[derive(Debug, Clone, Copy, PartialEq, Eq)]
pub enum LedgerTotalKind {
    /// The total of the debits.
    Debit,
    /// The total of the credits.
    Credit,
    /// The difference of the two totals.
    Variance,
}

/// The largest whole number of cents the accounting holds.
const MAX_CENTS: i128 = i128::MAX;

impl std::fmt::Display for LedgerError {
    fn fmt(&self, formatter: &mut std::fmt::Formatter<'_>) -> std::fmt::Result {
        let Self::TotalOutOfRange {
            kind,
            entry_index,
            total,
            total_credit_cents,
        } = self;
        match kind {
            LedgerTotalKind::Debit => write!(
                formatter,
                "The total of the debits is out of range at the entry {entry_index}: the total would be {total}, and the accounting holds whole numbers of cents up to {MAX_CENTS}."
            ),
            LedgerTotalKind::Credit => write!(
                formatter,
                "The total of the credits is out of range at the entry {entry_index}: the total would be {total}, and the accounting holds whole numbers of cents up to {MAX_CENTS}."
            ),
            LedgerTotalKind::Variance => write!(
                formatter,
                "The difference of the totals is out of range: the debits are {total} and the credits are {total_credit_cents}."
            ),
        }
    }
}

impl std::error::Error for LedgerError {}

/// Reconciles a ledger of double entries, and refuses one that is out of
/// range.
///
/// The totals are whole numbers of cents, and they are kept as such.
///
/// They used to be kept as decimals, and a decimal cannot hold a whole
/// number beyond ninety-six bits — so a ledger whose total was larger
/// panicked the sidecar, and the client got an empty answer.
///
/// The totals are added with a check, and a total that does not fit is
/// REFUSED — the accounting does not answer with a number it cannot
/// hold, and it says so instead of hiding the difference.
pub fn reconcile_double_entry_checked(
    entries: &[LedgerEntryInput],
) -> Result<LedgerReconciliationResult, LedgerError> {
    let mut total_debit: i128 = 0;
    let mut total_credit: i128 = 0;
    let mut canonical = String::new();

    for (idx, entry) in entries.iter().enumerate() {
        if idx > 0 {
            canonical.push('|');
        }
        total_debit =
            total_debit
                .checked_add(entry.debit_cents)
                .ok_or(LedgerError::TotalOutOfRange {
                    kind: LedgerTotalKind::Debit,
                    entry_index: idx,
                    total: format_cents(total_debit.saturating_add(entry.debit_cents)),
                    total_credit_cents: String::new(),
                })?;
        total_credit =
            total_credit
                .checked_add(entry.credit_cents)
                .ok_or(LedgerError::TotalOutOfRange {
                    kind: LedgerTotalKind::Credit,
                    entry_index: idx,
                    total: format_cents(total_credit.saturating_add(entry.credit_cents)),
                    total_credit_cents: String::new(),
                })?;
        let _ = write!(
            canonical,
            "{}:{}:{}:{}",
            entry.ref_code, entry.debit_cents, entry.credit_cents, entry.currency
        );
    }

    // The difference of the two totals is the difference of the two, and
    // it is checked as well — so a ledger whose totals are each held but
    // whose difference is not is refused too.
    let variance = total_debit
        .checked_sub(total_credit)
        .ok_or(LedgerError::TotalOutOfRange {
            kind: LedgerTotalKind::Variance,
            entry_index: 0,
            total: format_cents(total_debit),
            total_credit_cents: format_cents(total_credit),
        })?;

    let mut hasher = Sha256::new();
    hasher.update(canonical.as_bytes());
    let checksum = hex::encode(hasher.finalize());

    Ok(LedgerReconciliationResult {
        engine: "rust-compute".to_string(),
        balanced: variance == 0,
        total_debit_cents: format_cents(total_debit),
        total_credit_cents: format_cents(total_credit),
        variance_cents: format_cents(variance),
        entry_count: entries.len(),
        checksum,
        refused: None,
    })
}

/// Reconciles a ledger of double entries.
///
/// A ledger whose total is out of range is refused — and the refusal is
/// carried in the answer, so the caller is told that the ledger was not
/// reconciled instead of being handed a number that is wrong.
///
/// The refusal is a clear error and not a wrong number — so the answer of
/// the ledger does not depend on whether the sidecar is alive.
#[must_use]
pub fn reconcile_double_entry(entries: &[LedgerEntryInput]) -> LedgerReconciliationResult {
    match reconcile_double_entry_checked(entries) {
        Ok(result) => result,
        Err(err) => LedgerReconciliationResult {
            engine: "rust-compute".to_string(),
            // A ledger that could not be reconciled is not balanced. The
            // totals are empty — because they are not known — and the
            // reason says why they are not known.
            balanced: false,
            total_debit_cents: String::new(),
            total_credit_cents: String::new(),
            variance_cents: String::new(),
            entry_count: entries.len(),
            checksum: String::new(),
            refused: Some(err.to_string()),
        },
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

    /// A total that does not fit is REFUSED — and not saturated.
    ///
    /// The totals used to be saturated, and the saturation hid the
    /// difference. A debit of `i128::MAX + 10` against a credit of
    /// `i128::MAX + 8` is a true difference of two cents — and the
    /// saturated engine reported it as balanced, with a variance of zero.
    ///
    /// So the answer of the ledger depended on whether the sidecar was
    /// alive: the TypeScript engine answered "unbalanced, two cents", and
    /// the Rust engine answered "balanced".
    #[test]
    fn a_total_that_does_not_fit_is_refused_and_not_saturated() {
        // The debit is `i128::MAX + 10` and the credit is `i128::MAX + 8`
        // — a true difference of two cents.
        //
        // An amount of an entry is a whole number of cents, so the totals
        // are made of more than one entry.
        let entries = vec![
            entry("A", "170141183460469231731687303715884105727", "0"),
            entry("B", "10", "0"),
            entry("C", "0", "170141183460469231731687303715884105727"),
            entry("D", "0", "8"),
        ];

        let result = reconcile_double_entry(&entries);

        // The ledger is NOT reported as balanced — the difference of two
        // cents is a difference.
        assert!(
            !result.balanced,
            "a ledger whose total does not fit is never reported as balanced"
        );

        // And it is refused with a reason — not answered with a wrong
        // number.
        let refused = result
            .refused
            .expect("a ledger that is out of range is refused");
        assert!(
            refused.contains("out of range"),
            "the refusal says that the total is out of range: {refused}"
        );

        // The totals are not reported as numbers, because they are not
        // known.
        assert_eq!(result.total_debit_cents, "");
        assert_eq!(result.total_credit_cents, "");
        assert_eq!(result.variance_cents, "");
    }

    /// The checked engine says the same thing as the plain one.
    #[test]
    fn the_checked_engine_refuses_a_total_that_does_not_fit() {
        let entries = vec![
            entry("A", "170141183460469231731687303715884105727", "0"),
            entry("B", "10", "0"),
            entry("C", "0", "170141183460469231731687303715884105727"),
            entry("D", "0", "8"),
        ];

        assert!(reconcile_double_entry_checked(&entries).is_err());
    }

    /// A ledger whose totals are held and whose difference is not is
    /// refused as well.
    #[test]
    fn a_difference_that_does_not_fit_is_refused() {
        // The debit is the largest whole number of cents and the credit
        // is one cent — so the difference is one cent more than the
        // accounting can hold.
        let entries = vec![entry("A", "170141183460469231731687303715884105727", "-1")];
        let result = reconcile_double_entry(&entries);

        assert!(!result.balanced, "the ledger is not balanced");
        assert!(
            result.refused.is_some(),
            "a difference that does not fit is refused: {:?}",
            result.refused
        );
        assert_eq!(result.variance_cents, "");
    }

    /// A ledger whose totals are held reconciles as it always did.
    #[test]
    fn a_ledger_at_the_edge_of_the_range_still_reconciles() {
        let entries = vec![entry(
            "A",
            "170141183460469231731687303715884105727",
            "170141183460469231731687303715884105727",
        )];
        let result = reconcile_double_entry(&entries);

        assert!(result.balanced, "a balanced ledger stays balanced");
        assert_eq!(
            result.total_debit_cents,
            "170141183460469231731687303715884105727"
        );
        assert_eq!(result.variance_cents, "0");
        assert!(result.refused.is_none(), "the ledger was reconciled");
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
