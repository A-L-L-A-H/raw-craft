# CRAFT — Universe Vision & Honest Repository Audit

**Product:** CRAFT  
**Tagline:** MAKE WORK MOVE.  
**Long-Term Vision:** ONE WORKSPACE. HUMANS & AGENTS. ONE DELIVERY SYSTEM.  
**Core Principle:** ONE UNIVERSE. THREE CONTINENTS. TWENTY-SEVEN WORLDS. ONE OPERATING SYSTEM.

---

## 1. Why a 27-World Universe Instead of 27 Dashboards

Enterprise software normally fractures into dozens of disconnected SaaS tabs—separate CRMs, ticket boards, wikis, payroll systems, cloud consoles, and AI bots—each with its own login, navigation sidebar, and siloed data copy.

CRAFT solves that fragmentation spatially and architecturally:

- **One Spatial Universe**: Every major organizational function is an unmistakable architectural World inside one illustrated underground-industrial creative universe.
- **Three Logical Continents**:
  - **Continent I — The Core (Worlds 01–09)**: Company operations, delivery, engineering, AI agent workforce, coding, automation, AI routing, knowledge, and technical integrations.
  - **Continent II — The Business (Worlds 10–18)**: Sales/CRM, finance, HR/people, marketing, storefronts/commerce, customer service, supply chain, product discovery, and internal communication.
  - **Continent III — The Frontier (Worlds 19–27)**: Data/BI, security & governance, cloud infrastructure, physical operations, legal/contracts, marketplace/extensions, academy/learning, R&D, and external ecosystem.
- **One Shared Nexus**: Identity, Universal Search, Event Bus, Workflow Foundation, Agent Runtime, Memory Layer, Data Foundation, Audit & Observability, Billing Foundation, and Notification Foundation operate underneath all 27 Worlds so nothing is duplicated.
- **Progressive Industry Activation**: Companies do not have to enable all 27 Worlds on day one—Industry Packs (`docs/universe/industry-packs/`) activate only the required Worlds while preserving the exact same spatial map and navigation contract.

---

## 2. Honest Repository Audit (Prompt 01 + Prompt 02 Baseline)

Inspected directly against the workspace prior to authoring Prompt 02.5:

| Layer | Verified Current State | Gaps / Dependencies for Prompt 03 |
| --- | --- | --- |
| **Application Shell (Prompt 01)** | Working React 19 + TypeScript + Vite 8 + Express + native SQLite (`node:sqlite`) full-stack app serving `/` (Interactive 9-destination World Home) and `/world/$slug` for Worlds `01`–`09`, plus Command Palette, World Atlas, Quick Create, Inbox, and Health Drawer. | Routes and interactive world canvas currently represent Continent I (Worlds `01`–`09`) only. Continent II (`10`–`18`) and Continent III (`19`–`27`) are intentionally blueprint-only until Prompt 03+. |
| **Brand & Vector Asset System (Prompt 02)** | Complete standalone CRAFT brand system verified by `scripts/validate-assets.test.ts`: 165 editable SVG masters (`src/assets/`), 94 PNG exports (`public/assets/`), 2 multi-size `favicon.ico` bundles, 5 visually inspected QA preview sheets (`public/assets/previews/`), and synchronized `manifest.json`. | Standalone district SVGs (`640×640`) and destination icons currently cover **Worlds 01–09 only**. Standalone district SVGs, destination icons, and 7-layer hero scenes for **Worlds 10–27** must be produced in Prompt 03+. |
| **Shared Props & Textures (Prompt 02)** | 5 original vector characters (`rocksoul`, `muthenroshi`, `rocks-mascot`, `craft-bot`, `craft-cat`), 16 environmental props (`bridge-arch`, `vault-door`, `crate-stack`, `gear-machine`, etc.), 10 tileable textures, 8 seamless patterns, and 12 signage assets exist and are ready for reuse. | Additional continent-specific environmental props (gantry cranes, harbor pilings, neoclassical columns, cooling turbines, geodesic rigs, campus clocks) are queued in the Prompt 03 contract. |
| **Documentation & Tests** | 11 design docs under `docs/design/`, architecture overview in `docs/architecture/README.md`, and 10 passing automated unit/asset tests (`destinations.test.ts`, `db.test.ts`, `validate-assets.test.ts`). | Universe-level domain ownership, 27-world specifications, cross-world workflows, industry packs, and schematic maps are established in this Prompt 02.5 delivery. |
| **Version Control (Git)** | Workspace container is **not initialized as a Git repository** (`fatal: not a git repository`). | Reported honestly; no artificial Git commit claims are made. All existing Prompt 01 and Prompt 02 files are strictly preserved untouched. |

---

## 3. Architectural Non-Negotiables

1. **No MoonWitness / MW branding anywhere** — CRAFT is a 100% standalone product.
2. **The Nexus is NOT a 28th World** — it is a shared platform substrate modeled separately in `docs/universe/world-registry.json` and `docs/universe/nexus-architecture.md`.
3. **Portal Gate (`09`) ≠ The Network (`27`)** — technical APIs/MCP/webhooks stay in Portal Gate; partner portals, developer communities, and external forums stay in The Network.
4. **Schematic Maps ≠ Final Production Art** — the SVG/PNG atlases under `docs/design/universe/` are architectural geography schematics; Prompt 03 will produce the full illustrated living environments starting with pilots `01 The Headquarters` and `14 The Commerce Harbor`.
