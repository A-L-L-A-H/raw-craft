# Workflow B — Lead to Revenue

- **Workflow Code:** `B`
- **Initiating Event:** Prospective buyer interacts with campaign or submits inbound inquiry.
- **Participating Worlds (6):** `market-square` → `exchange` → `legal-hall` → `commerce-harbor` → `treasury` → `observatory`
- **Shared Nexus Services:** Event System, Billing Foundation, Data Foundation, Workflow Foundation

## Step-by-Step Responsibility & Data Handoff

| Step | Responsible World | Action | Data Exchanged |
| ---: | --- | --- | --- |
| 1 | **13 The Market Square** (`market-square`) | Capture inbound lead with multi-touch campaign attribution | LeadForm submission + AttributionTouchpoint |
| 2 | **10 The Exchange** (`exchange`) | Qualify lead, manage opportunity pipeline, and issue commercial quotation | Account + Opportunity + Quotation |
| 3 | **23 The Legal Hall** (`legal-hall`) | Review non-standard clauses and execute binding MSA/order form via e-signature | Executed Contract URN |
| 4 | **14 The Commerce Harbor** (`commerce-harbor`) | Activate subscription entitlements or storefront order fulfillment | CustomerOrder + Subscription |
| 5 | **11 The Treasury** (`treasury`) | Generate invoice, settle payment, and post double-entry revenue journal | Invoice + Payment + JournalEntry |
| 6 | **19 The Observatory** (`observatory`) | Update ARR, CAC, pipeline conversion, and campaign ROI metrics | Governed revenue metrics |

## Expected Outcome

Demand converts seamlessly into signed contract, provisioned entitlements, booked cash, and accurate revenue intelligence.

## Failure & Human Approval Checkpoints

- Discount deal-desk approval at Exchange
- Legal redline approval at Legal Hall
- Payment failure dunning trigger via Circuit Lab

## Architectural Ownership Review

Inserted Legal Hall between Exchange and Commerce Harbor/Treasury for enterprise agreements so contract execution stays exclusively in Legal Hall.
