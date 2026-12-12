//! Exact-precision double-entry accounting & payroll reconciliation engine (zero floating-point drift).

use rust_decimal::Decimal;
use serde::{Deserialize, Serialize};
use sha2::{Digest, Sha256};
use std::fmt::Write as _;

#[derive(Debug, Clone, Serialize, Deserialize)]
#[serde(rename_all = "camelCase")]
pub struct LedgerEntryInput {
    pub ref_code: String,
    pub debit_cents: i64,
    pub credit_cents: i64,
    pub currency: String,
}

#[derive(Debug, Clone, Serialize, Deserialize)]
#[serde(rename_all = "camelCase")]
pub struct LedgerReconciliationResult {
    pub engine: String,
    pub balanced: bool,
    pub total_debit_cents: i64,
    pub total_credit_cents: i64,
    pub variance_cents: i64,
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

    let debit_i64 = total_debit.to_string().parse::<i64>().unwrap_or(0);
    let credit_i64 = total_credit.to_string().parse::<i64>().unwrap_or(0);
    let variance_i64 = variance.to_string().parse::<i64>().unwrap_or(0);

    LedgerReconciliationResult {
        engine: "rust-compute".to_string(),
        balanced: variance.is_zero(),
        total_debit_cents: debit_i64,
        total_credit_cents: credit_i64,
        variance_cents: variance_i64,
        entry_count: entries.len(),
        checksum,
    }
}
