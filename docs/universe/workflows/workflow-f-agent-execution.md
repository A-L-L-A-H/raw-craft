# Workflow F — Autonomous & Supervised Agent Execution

- **Workflow Code:** `F`
- **Initiating Event:** Human delegates task, schedule fires, or Nexus event triggers an AI agent workflow.
- **Participating Worlds (7):** `mission-yard` → `crew-district` → `archive` → `signal-tower` → `circuit-lab` → `portal-gate` → `observatory`
- **Shared Nexus Services:** Agent Runtime, Memory Layer, Workflow Foundation, Audit & Observability, Billing Foundation

## Step-by-Step Responsibility & Data Handoff

| Step | Responsible World | Action | Data Exchanged |
| ---: | --- | --- | --- |
| 1 | **04 The Crew District** (`crew-district`) | Receive assignment or schedule trigger, verify agent permissions & budget cap, and start AgentRun | AgentRun + scoped tool policy |
| 2 | **08 The Archive** (`archive`) | Retrieve authoritative agent skills, SOP constraints, and workspace memory via Nexus Memory | SkillDefinition + MemoryRecord context |
| 3 | **07 The Signal Tower** (`signal-tower`) | Route inference calls to optimal AI model with automatic fallback and token metering | Model inference response + TokenLedger entry |
| 4 | **06 The Circuit Lab** (`circuit-lab`) | Execute multi-step orchestration branches and pause at human approval checkpoints if required | WorkflowExecution step state |
| 5 | **09 The Portal Gate** (`portal-gate`) | Invoke authorized external MCP tools or webhooks when external side effects are needed | Signed MCP/API call result |
| 6 | **02 The Mission Yard** (`mission-yard`) | Post completed deliverables, artifacts, and status transition back onto the assigned task | Task update + Deliverable link |
| 7 | **19 The Observatory** (`observatory`) | Aggregate agent run success rate, cost per task, and human approval turnaround time | Agent efficiency telemetry |

## Expected Outcome

AI agents operate transparently inside explicit budgets, skills, and human approval gates with full auditability.

## Failure & Human Approval Checkpoints

- Token budget exceeded halt at Signal Tower / Crew District
- High-risk action human approval gate at Crew District
- Provider outage automatic fallback at Signal Tower

## Architectural Ownership Review

Added Portal Gate for external MCP tool invocation so external side effects never bypass technical integration governance.
