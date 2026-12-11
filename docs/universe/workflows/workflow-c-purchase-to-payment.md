# Workflow C — Purchase to Payment

- **Workflow Code:** `C`
- **Initiating Event:** Inventory hits reorder point or department submits procurement requisition.
- **Participating Worlds (5):** `supply-yard` → `headquarters` → `legal-hall` → `treasury` → `observatory`
- **Shared Nexus Services:** Workflow Foundation, Event System, Audit & Observability, Data Foundation

## Step-by-Step Responsibility & Data Handoff

| Step | Responsible World | Action | Data Exchanged |
| ---: | --- | --- | --- |
| 1 | **16 The Supply Yard** (`supply-yard`) | Select approved vendor and draft purchase order against reorder need | PurchaseOrder draft |
| 2 | **01 The Headquarters** (`headquarters`) | Validate spend against department operating budget envelope and approve threshold exceptions | BudgetEnvelope authorization |
| 3 | **23 The Legal Hall** (`legal-hall`) | Verify active vendor MSA / procurement terms (when onboarding a new supplier) | Vendor Contract verification |
| 4 | **16 The Supply Yard** (`supply-yard`) | Receive physical shipment, inspect goods, and record warehouse stock intake | StockMovement + GoodsReceipt |
| 5 | **11 The Treasury** (`treasury`) | Perform 3-way PO/receipt/invoice match, post AP journal, and disburse vendor payout | VendorBill + Payment + JournalEntry |
| 6 | **19 The Observatory** (`observatory`) | Refresh vendor lead-time, spend variance, and cash outflow forecasts | Procurement & cash KPIs |

## Expected Outcome

Procurement stays within approved budgets, goods are verified on dock, and vendor bills are paid with full 3-way auditability.

## Failure & Human Approval Checkpoints

- Over-budget hold at Headquarters
- Damaged goods discrepancy at Supply Yard
- 3-way invoice mismatch hold at Treasury

## Architectural Ownership Review

Ordered Headquarters budget check BEFORE final PO release and Treasury payout AFTER physical receipt so financial governance works realistically.
