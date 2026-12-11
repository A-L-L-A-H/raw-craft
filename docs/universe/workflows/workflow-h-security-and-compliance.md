# Workflow H — Security, Privacy & Compliance Governance

- **Workflow Code:** `H`
- **Initiating Event:** Scheduled compliance audit, privacy deletion request (GDPR/CCPA), or anomaly alert.
- **Participating Worlds (6):** `guardian-citadel` → `legal-hall` → `cloudworks` → `people-commons` → `portal-gate` → `observatory`
- **Shared Nexus Services:** Identity Core, Audit & Observability, Workflow Foundation, Event System

## Step-by-Step Responsibility & Data Handoff

| Step | Responsible World | Action | Data Exchanged |
| ---: | --- | --- | --- |
| 1 | **23 The Legal Hall** (`legal-hall`) | Define contractual/regulatory obligations (DPAs, retention periods, statutory notices) | LegalObligation + policy mapping |
| 2 | **20 The Guardian Citadel** (`guardian-citadel`) | Translate obligations into enforceable RBAC policies, MFA rules, and compliance controls | SecurityPolicy + ComplianceControl |
| 3 | **21 The Cloudworks** (`cloudworks`) | Enforce network isolation, encryption-at-rest, and automated infrastructure evidence snapshots | Infrastructure posture attestation |
| 4 | **09 The Portal Gate** (`portal-gate`) | Audit active OAuth scopes, webhook signing keys, and third-party connector access | Connector security audit log |
| 5 | **12 The People Commons** (`people-commons`) | Trigger instant access revocation upon employee offboarding via Nexus Identity Core | Offboarding identity deactivation |
| 6 | **19 The Observatory** (`observatory`) | Publish real-time risk scorecards and auditor-ready compliance evidence packets | Risk & compliance dashboard |

## Expected Outcome

Continuous audit readiness and immediate access enforcement across all 27 Worlds without manual spreadsheet chasing.

## Failure & Human Approval Checkpoints

- Failed control escalation to Guardian Citadel & Headquarters
- Unverified connector quarantine at Portal Gate
- Legal counsel review at Legal Hall

## Architectural Ownership Review

Cleanly divides Legal Hall (what the law/contract requires) from Guardian Citadel (how technical controls enforce and prove it).
