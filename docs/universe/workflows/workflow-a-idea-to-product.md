# Workflow A — Idea to Product

- **Workflow Code:** `A`
- **Initiating Event:** Research hypothesis achieves validation benchmark or strategic product bet is proposed.
- **Participating Worlds (8):** `research-lab` → `product-foundry` → `mission-yard` → `workshop` → `garage` → `cloudworks` → `commerce-harbor` → `market-square`
- **Shared Nexus Services:** Event System, Data Foundation, Memory Layer, Workflow Foundation

## Step-by-Step Responsibility & Data Handoff

| Step | Responsible World | Action | Data Exchanged |
| ---: | --- | --- | --- |
| 1 | **26 The Research Lab** (`research-lab`) | Validate technical feasibility via controlled simulation & prototype artifact | PrototypeArtifact + benchmark summary |
| 2 | **17 The Product Foundry** (`product-foundry`) | Synthesize customer research, prioritize bet, and publish approved PRD & design handoff | ProductSpec + target KPIs |
| 3 | **02 The Mission Yard** (`mission-yard`) | Decompose PRD into delivery milestones, sprint cycle, and assigned engineering tasks | Project + Tasks + Cycle links |
| 4 | **05 The Workshop** (`workshop`) | Humans and coding agents implement features, run local tests, and review diffs | Commits + LocalDiff |
| 5 | **03 The Garage** (`garage`) | Review pull requests, pass CI/CD gates, and cut semantic release artifact | Release + BuildArtifact |
| 6 | **21 The Cloudworks** (`cloudworks`) | Deploy release artifact to production runtime environment (for digital products) | DeploymentEnvironment status |
| 7 | **14 The Commerce Harbor** (`commerce-harbor`) | Publish commercial SKU, pricing tier, and storefront availability | CatalogItem + PriceList |
| 8 | **13 The Market Square** (`market-square`) | Execute go-to-market launch campaign linked to the new storefront offering | Campaign + launch attribution links |

## Expected Outcome

A validated technical concept ships cleanly from lab prototype to live deployed product and purchasable commercial offering with end-to-end lineage.

## Failure & Human Approval Checkpoints

- PRD scope sign-off at Product Foundry
- PR & CI quality gate at Garage
- Pricing & catalog approval before Commerce Harbor publication

## Architectural Ownership Review

Refined from the prompt baseline by explicitly inserting Cloudworks (production deployment) and Market Square (GTM launch) so software release and commercialization ownership stay crisp.
