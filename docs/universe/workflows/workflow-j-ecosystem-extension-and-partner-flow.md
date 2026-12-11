# Workflow J — External Partner & Extension Ecosystem

- **Workflow Code:** `J`
- **Initiating Event:** External developer publishes a new Agent Pack or connector via The Network.
- **Participating Worlds (6):** `network` → `bazaar` → `guardian-citadel` → `legal-hall` → `portal-gate` → `crew-district`
- **Shared Nexus Services:** Identity Core, Billing Foundation, Audit & Observability, Event System

## Step-by-Step Responsibility & Data Handoff

| Step | Responsible World | Action | Data Exchanged |
| ---: | --- | --- | --- |
| 1 | **27 The Network** (`network`) | External developer registers app via Developer Portal and submits package | DeveloperApp + package bundle |
| 2 | **23 The Legal Hall** (`legal-hall`) | Verify partner developer agreement and OSS/commercial licensing terms | Executed Partner License |
| 3 | **20 The Guardian Citadel** (`guardian-citadel`) | Run automated static security vetting and permission scope verification | Verified security badge |
| 4 | **24 The Bazaar** (`bazaar`) | Publish verified extension, Agent Pack, or connector listing to the Marketplace | MarketplaceListing |
| 5 | **09 The Portal Gate** (`portal-gate`) | Install & authorize technical webhook/MCP connector credentials for customer workspace | Active IntegrationConnector |
| 6 | **04 The Crew District** (`crew-district`) | Activate installed Agent Pack into a governed operator crew | Installed AgentProfile |

## Expected Outcome

Demonstrates the crisp three-way boundary between The Network (external developers), The Bazaar (marketplace catalog), and The Portal Gate (technical connector runtime).

## Failure & Human Approval Checkpoints

- Security sandbox rejection at Guardian Citadel
- Workspace admin scope consent at Portal Gate

## Architectural Ownership Review

Added Workflow J specifically to prove how Network, Bazaar, and Portal Gate collaborate cleanly without overlapping domains.
