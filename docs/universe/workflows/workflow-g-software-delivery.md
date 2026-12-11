# Workflow G — Software Delivery Pipeline

- **Workflow Code:** `G`
- **Initiating Event:** Approved product specification enters engineering execution cycle.
- **Participating Worlds (7):** `product-foundry` → `mission-yard` → `workshop` → `garage` → `guardian-citadel` → `cloudworks` → `observatory`
- **Shared Nexus Services:** Event System, Audit & Observability, Data Foundation, Notification Foundation

## Step-by-Step Responsibility & Data Handoff

| Step | Responsible World | Action | Data Exchanged |
| ---: | --- | --- | --- |
| 1 | **17 The Product Foundry** (`product-foundry`) | Hand off finalized technical/product specification and acceptance criteria | ProductSpec URN |
| 2 | **02 The Mission Yard** (`mission-yard`) | Schedule implementation tasks into sprint cycle and assign owners | Cycle + Tasks |
| 3 | **05 The Workshop** (`workshop`) | Write code, execute local tests, and review diffs interactively | Feature branch commits |
| 4 | **03 The Garage** (`garage`) | Run peer PR review, automated CI/CD test suite, and build versioned release artifact | PullRequest + Release artifact |
| 5 | **20 The Guardian Citadel** (`guardian-citadel`) | Verify security scan, secret hygiene, and signed release attestation gate | Compliance/security pass attestation |
| 6 | **21 The Cloudworks** (`cloudworks`) | Roll out release progressively across staging and production runtime environments | Live DeploymentEnvironment state |
| 7 | **19 The Observatory** (`observatory`) | Track DORA metrics (lead time, deploy frequency, CFR) and feature adoption curves | Delivery & product telemetry |

## Expected Outcome

Code ships continuously from product spec to verified production infrastructure with security gates and measurable outcomes.

## Failure & Human Approval Checkpoints

- CI test failure block at Garage
- Security vulnerability block at Guardian Citadel
- Automated canary rollback at Cloudworks

## Architectural Ownership Review

Included Guardian Citadel pre-deploy security attestation to prove zero-trust release hygiene without duplicating CI inside Security.
