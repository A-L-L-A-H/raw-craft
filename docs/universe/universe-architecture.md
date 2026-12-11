# CRAFT — Complete Universe System Architecture

Visual Blueprints:
- `docs/design/universe/universe-map.svg` (`universe-map.png`)
- `docs/design/universe/nexus-architecture.svg` (`nexus-architecture.png`)
- `docs/design/universe/world-relationships.svg` (`world-relationships.png`)

---

## 1. Macro Architecture: Three Continents Above One Nexus

CRAFT is architected as a **single unified operating system** organized into three domain Continents (27 specialized Worlds) bound together by **The Nexus** shared operating foundation:

```text
┌────────────────────────────────────────────────────────────────────────────┐
│                           THE CRAFT UNIVERSE                               │
│  ┌──────────────────────┐ ┌──────────────────────┐ ┌─────────────────────┐ │
│  │ CONTINENT I          │ │ CONTINENT II         │ │ CONTINENT III       │ │
│  │ THE CORE (01–09)     │ │ THE BUSINESS (10–18) │ │ THE FRONTIER (19–27)│ │
│  │ Company · Work · Git │ │ Sales · Finance · HR │ │ Data · Sec · Cloud  │ │
│  │ Agents · Code · Auto │ │ Mktg · Commerce · CX │ │ Plant · Legal · App │ │
│  │ AI · Knowledge · API │ │ Supply · Prod · Chat │ │ Learn · R&D · Net   │ │
│  └──────────┬───────────┘ └──────────┬───────────┘ └──────────┬──────────┘ │
│             └────────────────────────┼────────────────────────┘            │
│                                      ▼                                     │
│  ┌──────────────────────────────────────────────────────────────────────┐  │
│  │                  THE NEXUS (SHARED OPERATING LAYER)                  │  │
│  │  01 Identity Core · 02 Universal Search · 03 Event System            │  │
│  │  04 Workflow Foundation · 05 Agent Runtime · 06 Memory Layer         │  │
│  │  07 Data Foundation · 08 Audit & Observability · 09 Billing          │  │
│  │  10 Notification Foundation                                          │  │
│  └──────────────────────────────────────────────────────────────────────┘  │
└────────────────────────────────────────────────────────────────────────────┘
```

## 2. Single-Owner Entity Contract

To prevent 27 Worlds from turning into 27 conflicting databases, CRAFT enforces three data-ownership invariants:

1. **Authoritative Ownership**: Every canonical business entity (e.g., `Account`, `Invoice`, `PullRequest`, `Employee`, `Contract`, `AgentRun`) belongs to **one and only one** World (enumerated in `docs/universe/world-responsibility-matrix.md`).
2. **Canonical Nexus URNs**: Cross-world references use immutable typed URNs: `craft://<world-slug>/<entity-type>/<id>` (for example, `craft://exchange/account/acc_42` referenced inside a `Service Quarter` ticket or `Treasury` invoice).
3. **Event-Driven Synchronization**: When a World mutates an entity, it publishes a typed domain event to the **Nexus Event System**. Downstream Worlds react via subscribed projections or `Circuit Lab` workflows without writing directly into another World's tables.

## 3. Shared Runtime vs. Domain Control Planes

Several technical capabilities have BOTH a **Nexus shared runtime primitive** and a **specialized World control-plane UI**:

| Shared Nexus Primitive | Control-Plane World UI | Why Both Exist |
| --- | --- | --- |
| **Identity Core** (enforces auth & RBAC everywhere) | **20 The Guardian Citadel** (configures SSO, MFA, policies, audit) | Every World relies on unified auth middleware, while security admins manage policies in one fortified citadel. |
| **Workflow Foundation** (durable step/retry engine) | **06 The Circuit Lab** (visual workflow builder & run history) | Financial approvals and HR onboarding run on Nexus reliability while builders visually orchestrate flows in Circuit Lab. |
| **Agent Runtime** (sandboxed tool & budget execution) | **04 The Crew District** (agent directory, crews, human approvals) + **07 The Signal Tower** (models & routing) | Any World can invoke an agent tool safely while workforce governance stays in Crew District and model routing stays in Signal Tower. |
| **Memory Layer** (shared context & citation graph) | **08 The Archive** (curated wikis, SOPs, reusable skills) | Agents and search consume unified memory while humans curate authoritative knowledge in Archive. |
| **Notification Foundation** (single unified inbox) | **18 The Town Square** (channels, meetings, announcements) | Every World emits alerts into one inbox without forcing every alert to become a noisy chat channel. |

## 4. Progressive World Activation (Zero Mandatory Bloat)

Through the **Industry Pack Architecture** (`docs/universe/industry-packs/`), organizations activate only the Worlds relevant to their operating model:

- An early-stage engineering startup can start with **Continent I (The Core)** plus **17 Product Foundry** and **21 Cloudworks**, leaving unactivated Worlds visually present on the Universe Atlas as discoverable horizon territories ("Ready to Activate") without cluttering daily navigation.
- As the company scales into revenue, physical goods, or enterprise compliance, activating **11 Treasury**, **14 Commerce Harbor**, **16 Supply Yard**, or **20 Guardian Citadel** plugs directly into the existing Nexus Identity, Search, Event, and Data Foundations with zero data migration.
