# Workflow D — Hire to Productivity

- **Workflow Code:** `D`
- **Initiating Event:** Headquarters approves new headcount slot and People Commons opens job requisition.
- **Participating Worlds (7):** `headquarters` → `people-commons` → `guardian-citadel` → `academy` → `mission-yard` → `crew-district` → `town-square`
- **Shared Nexus Services:** Identity Core, Workflow Foundation, Notification Foundation, Event System

## Step-by-Step Responsibility & Data Handoff

| Step | Responsible World | Action | Data Exchanged |
| ---: | --- | --- | --- |
| 1 | **01 The Headquarters** (`headquarters`) | Approve team headcount slot and org unit assignment | Team charter + approved headcount |
| 2 | **12 The People Commons** (`people-commons`) | Recruit candidate, execute offer/onboarding plan, and add employee to HRIS & payroll | Employee + OnboardingPlan |
| 3 | **20 The Guardian Citadel** (`guardian-citadel`) | Provision SSO, MFA, and least-privilege RBAC roles via Nexus Identity Core | AccessRole assignments |
| 4 | **25 The Academy** (`academy`) | Enroll new hire in role-specific onboarding courses and certify readiness | Enrollment + Certification |
| 5 | **02 The Mission Yard** (`mission-yard`) | Assign starter delivery tasks and link operator into active sprint cycle | Assigned starter Tasks |
| 6 | **04 The Crew District** (`crew-district`) | Bind paired AI assistant crew permissions to the new operator | Operator-Crew pairing |
| 7 | **18 The Town Square** (`town-square`) | Publish team welcome announcement and add member to relevant channels | Announcement + Channel memberships |

## Expected Outcome

New hires transition cleanly from approved headcount to secure access, certified training, assigned work, paired AI crew, and team integration.

## Failure & Human Approval Checkpoints

- Offer & comp band sign-off at People Commons
- Mandatory security/MFA completion at Guardian Citadel
- Onboarding certification gate at Academy

## Architectural Ownership Review

Added Guardian Citadel access provisioning explicitly so IAM security is never bypassed during HR onboarding.
