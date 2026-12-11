# CRAFT — Domain Boundary & Responsibility Ownership Matrix

> Twenty-seven Worlds must never become twenty-seven overlapping feature collections. Every business entity in CRAFT has exactly **one authoritative owning World**; sibling Worlds reference that entity via canonical Nexus URNs (`craft://<world>/<entity>/<id>`).

## Summary Ownership Matrix (All 27 Worlds)

| World | Domain | Owned Entities | Core Operations | Key Nexus Services | Primary Exclusion |
| --- | --- | --- | --- | --- | --- |
| **01 The Headquarters** | Company OS | `Organization`, `BusinessUnit`, `Team`, `StrategicGoal`, `BudgetEnvelope` | Structure org units; Assign team charters; Set strategic objectives | Identity Core, Event System, Universal Search | Does NOT manage individual payroll, recruitment, or HR leave records (owned by The People Commons) |
| **02 The Mission Yard** | Work OS | `Project`, `Task`, `Issue`, `Cycle`, `Milestone` | Create & prioritize tasks; Run delivery cycles; Track milestone burnup | Universal Search, Event System, Workflow Foundation | Does NOT host source code repositories or CI builds (owned by The Garage) |
| **03 The Garage** | Engineering OS | `Repository`, `Branch`, `PullRequest`, `PipelineRun`, `BuildArtifact` | Review & merge PRs; Execute CI/CD pipelines; Promote release artifacts | Identity Core, Event System, Workflow Foundation | Does NOT host interactive code editors or live terminal workspaces (owned by The Workshop) |
| **04 The Crew District** | Agent OS | `AgentProfile`, `AgentCrew`, `AgentAssignment`, `AgentRun`, `ApprovalRequest` | Register & configure agents; Organize agent crews; Approve sensitive actions | Agent Runtime, Memory Layer, Identity Core | Does NOT manage human employee payroll, leave, or HR records (owned by The People Commons) |
| **05 The Workshop** | Coding Studio | `CodingWorkspace`, `EditorSession`, `TerminalSession`, `LocalDiff`, `DevSnapshot` | Edit source files; Run terminal commands; Inspect local diffs | Agent Runtime, Memory Layer, Universal Search | Does NOT act as the permanent Git host or production CI/CD server (owned by The Garage) |
| **06 The Circuit Lab** | Automation OS | `WorkflowDefinition`, `TriggerRule`, `ActionNode`, `WorkflowExecution`, `RetryJob` | Author visual workflows; Bind Nexus events to triggers; Dry-run automations | Workflow Foundation, Event System, Agent Runtime | Does NOT replace the low-level Nexus Event Bus (Circuit Lab is the authoring & orchestration UI/domain on top of Nexus) |
| **07 The Signal Tower** | AI Hub | `AIProvider`, `ModelEndpoint`, `RoutingPolicy`, `FallbackChain`, `InferenceQuota` | Configure model providers; Define routing & fallback rules; Enforce AI spend caps | Agent Runtime, Audit & Observability, Billing Foundation | Does NOT manage AI agent personas, schedules, or org charts (owned by The Crew District) |
| **08 The Archive** | Knowledge OS | `Document`, `WikiSpace`, `StandardOperatingProcedure`, `SkillDefinition`, `KnowledgeCollection` | Author & review docs; Publish SOPs; Version agent skills | Memory Layer, Universal Search, Identity Core | Does NOT run formal courses, quizzes, LMS enrollments, or certifications (owned by The Academy) |
| **09 The Portal Gate** | Integration OS | `IntegrationConnector`, `MCPServer`, `WebhookEndpoint`, `WebhookDelivery`, `WorkspaceSetting` | Connect external SaaS/APIs; Register MCP servers; Manage webhook subscriptions | Identity Core, Event System, Audit & Observability | Does NOT manage partner portals, customer forums, or external community relationships (owned by The Network — World 27) |
| **10 The Exchange** | CRM & Sales OS | `Lead`, `Account`, `Contact`, `Opportunity`, `Quotation` | Qualify inbound leads; Advance pipeline deals; Issue commercial quotes | Identity Core, Universal Search, Event System | Does NOT operate automated brand campaigns, ad spend, or SEO content (owned by The Market Square) |
| **11 The Treasury** | Finance OS | `LedgerAccount`, `JournalEntry`, `Invoice`, `VendorBill`, `Payment` | Post ledger journals; Issue & collect invoices; Approve & pay vendor bills | Billing Foundation, Identity Core, Audit & Observability | Does NOT manage employee salaries/comp reviews or HR benefits administration (owned by The People Commons; Treasury executes disbursements) |
| **12 The People Commons** | HR & Workforce OS | `Employee`, `Candidate`, `JobRequisition`, `OnboardingPlan`, `PayrollBatch` | Recruit & hire candidates; Launch employee onboarding; Run payroll calculations | Identity Core, Workflow Foundation, Event System | Does NOT manage AI agent rosters, prompt configs, or autonomous run approvals (owned by The Crew District) |
| **13 The Market Square** | Marketing & Growth OS | `Campaign`, `MarketingAsset`, `ContentCalendarItem`, `EmailBroadcast`, `MarketingEvent` | Launch omnichannel campaigns; Publish brand & social content; Capture & score inbound leads | Event System, Workflow Foundation, Universal Search | Does NOT manage individual B2B deal negotiations, quotes, or CRM account pipelines (owned by The Exchange) |
| **14 The Commerce Harbor** | Commerce OS | `CatalogItem`, `SKU`, `PriceList`, `Storefront`, `Cart` | Publish catalog SKUs & pricing; Process web & POS checkouts; Manage subscriptions & upgrades | Billing Foundation, Event System, Universal Search | Does NOT manage physical warehouse bins, vendor purchase orders, or freight carriers (owned by The Supply Yard) |
| **15 The Service Quarter** | Customer Service OS | `SupportTicket`, `SLAPolicy`, `CustomerHealthScore`, `SuccessPlaybook`, `CustomerOnboarding` | Triage & resolve tickets; Monitor SLA breach countdowns; Track customer health | Notification Foundation, Event System, Agent Runtime | Does NOT manage internal team chat or company announcements (owned by The Town Square) |
| **16 The Supply Yard** | Supply Chain OS | `Vendor`, `PurchaseOrder`, `Warehouse`, `InventoryItem`, `StockMovement` | Issue purchase orders; Receive incoming stock; Transfer warehouse inventory | Event System, Workflow Foundation, Universal Search | Does NOT operate manufacturing factory floors, work orders, or CNC/IoT machinery (owned by The Operations Plant) |
| **17 The Product Foundry** | Product OS | `ProductInitiative`, `UserResearchNote`, `FeedbackCluster`, `ProductSpec`, `PrioritizationScore` | Synthesize user research; Cluster customer feedback; Prioritize product bets | Memory Layer, Universal Search, Event System | Does NOT manage day-to-day engineering sprint tasks, bug queues, or velocity cycles (owned by The Mission Yard) |
| **18 The Town Square** | Communication OS | `Channel`, `MessageThread`, `Announcement`, `MeetingSession`, `DecisionRecord` | Post in team channels; Broadcast company announcements; Host & summarize meetings | Notification Foundation, Identity Core, Event System | Does NOT manage external customer support tickets or SLAs (owned by The Service Quarter) |
| **19 The Observatory** | Data & Intelligence OS | `Dataset`, `MetricDefinition`, `AnalyticsReport`, `DataLineageEdge`, `ForecastModel` | Define canonical metrics; Query cross-world datasets; Publish analytical reports | Data Foundation, Audit & Observability, Universal Search | Does NOT modify source-of-truth transactional records (read/aggregate analytics only) |
| **20 The Guardian Citadel** | Security & Governance OS | `SecurityPolicy`, `AccessRole`, `SSOProvider`, `ComplianceControl`, `RiskRegisterItem` | Configure SSO & MFA rules; Audit cross-world permissions; Investigate security alerts | Identity Core, Audit & Observability, Event System | Does NOT draft or negotiate commercial contracts or IP filings (owned by The Legal Hall) |
| **21 The Cloudworks** | Cloud & Infrastructure OS | `CloudCluster`, `DeploymentEnvironment`, `RuntimeService`, `StorageVolume`, `NetworkRoute` | Provision environments; Deploy release artifacts; Scale runtime services | Audit & Observability, Event System, Billing Foundation | Does NOT manage Git source control, PR code reviews, or unit-test CI authoring (owned by The Garage) |
| **22 The Operations Plant** | Physical Operations OS | `ProductionOrder`, `BillOfMaterials`, `PhysicalAsset`, `MaintenanceTicket`, `QualityInspection` | Schedule production runs; Execute shop-floor work orders; Log quality inspections | Event System, Workflow Foundation, Data Foundation | Does NOT manage supplier purchase orders, retail warehousing, or eCommerce parcel shipping (owned by The Supply Yard) |
| **23 The Legal Hall** | Legal & Contract OS | `Contract`, `ClauseTemplate`, `SignatureEnvelope`, `CorporateFiling`, `IPAsset` | Draft & redline contracts; Dispatch e-signature envelopes; Track renewal/obligation deadlines | Identity Core, Audit & Observability, Workflow Foundation | Does NOT store informal engineering wikis, product notes, or team SOPs (owned by The Archive) |
| **24 The Bazaar** | Marketplace & Extensions OS | `MarketplaceListing`, `PluginPackage`, `AgentPack`, `WorkflowPack`, `TemplateKit` | Browse & search extensions; Install packs into target worlds; Manage extension versions & updates | Identity Core, Billing Foundation, Universal Search | Does NOT operate the company’s own customer-facing retail eCommerce store (owned by The Commerce Harbor) |
| **25 The Academy** | Learning & Enablement OS | `Course`, `LessonModule`, `LearningPath`, `Enrollment`, `Assessment` | Build & publish courses; Assign onboarding learning paths; Grade assessments & issue certificates | Identity Core, Memory Layer, Event System | Does NOT serve as the live reference wiki, SOP store, or agent skill repository (owned by The Archive) |
| **26 The Research Lab** | Research & Development OS | `ResearchProject`, `Hypothesis`, `ExperimentRun`, `SimulationJob`, `PrototypeArtifact` | Log R&D hypotheses; Execute technical simulations; Record experiment benchmarks | Memory Layer, Agent Runtime, Data Foundation | Does NOT manage commercial customer product roadmaps or marketing launches (owned by The Product Foundry & Market Square) |
| **27 The Network** | External Ecosystem OS | `PartnerOrganization`, `DeveloperApp`, `CommunityForum`, `CommunityPost`, `EcosystemEvent` | Onboard ecosystem partners; Publish developer portal & API docs; Moderate community discussions | Identity Core, Event System, Universal Search | Does NOT manage internal system-to-system OAuth connectors, MCP servers, or internal workspace admin settings (owned by The Portal Gate — World 09) |

## Critical Domain Disambiguation Rules

1. **01 Headquarters vs 12 People Commons vs 11 Treasury**: Headquarters owns org units, strategic goals, and spending ceilings; People Commons owns human employees, hiring, payroll calculations, and leave; Treasury owns the double-entry ledger, invoicing, bills, and cash payouts.
2. **02 Mission Yard vs 17 Product Foundry vs 26 Research Lab**: Research Lab validates unproven deep-tech prototypes; Product Foundry owns discovery, prioritization, and PRDs; Mission Yard owns execution roadmaps, sprint cycles, tasks, and issue delivery.
3. **03 Garage vs 05 Workshop vs 21 Cloudworks**: Workshop is the interactive code editor & terminal; Garage owns authoritative Git repos, PRs, CI/CD, and versioned releases; Cloudworks owns live hosting environments, servers, storage, and networks.
4. **04 Crew District vs 07 Signal Tower vs 06 Circuit Lab**: Crew District owns AI agent personas, crews, approvals, and runs; Signal Tower owns AI providers, models, routing, fallback, and token quotas; Circuit Lab owns visual business workflow definitions (running on Nexus Workflow Foundation).
5. **08 Archive vs 25 Academy vs 23 Legal Hall**: Archive owns reference wikis, SOPs, and reusable agent skills; Academy owns structured courses, cohorts, assessments, and certifications; Legal Hall owns legally binding executed contracts, e-signatures, and IP records.
6. **09 Portal Gate vs 24 Bazaar vs 27 Network**: Portal Gate owns technical integrations (APIs, MCP servers, webhooks, workspace admin); Bazaar owns the installable marketplace of plugins, themes, Agent Packs, and Workflow Packs; Network owns external human/organizational ecosystems (partner portals, developer portal, customer community forums).
7. **14 Commerce Harbor vs 16 Supply Yard vs 22 Operations Plant**: Commerce Harbor owns customer-facing storefronts, carts, POS, and orders; Supply Yard owns vendor purchasing, warehousing, inventory bins, and freight shipping; Operations Plant owns physical manufacturing floors, machinery maintenance, facilities, fleet, and IoT.

---

## Full Per-World Boundary Audit

### 01 The Headquarters (Company OS)
- **Primary Responsibility:** Serve as the sovereign organizational center where company structure, executive priorities, team topologies, and top-level operating budgets are defined.
- **Owned Entities:** `Organization`, `BusinessUnit`, `Team`, `StrategicGoal`, `BudgetEnvelope`, `CompanyPolicy`
- **Inbound:** The Observatory (executive metrics) · The Treasury (budget actuals) · The People Commons (staffing updates) · The Mission Yard (milestone progress)
- **Outbound:** The Mission Yard (strategic goals) · The People Commons (approved headcount) · The Treasury (budget targets) · The Crew District (agent budget caps)
- **Explicit Exclusions:** Does NOT manage individual payroll, recruitment, or HR leave records (owned by The People Commons) | Does NOT book accounting journals or pay invoices (owned by The Treasury) | Does NOT manage sprint tasks or issue boards (owned by The Mission Yard)
- **Overlap Mitigation:** Risk of overlapping with People Commons (teams vs HRIS) and Treasury (budget envelopes vs ledger). Mitigated by scoping Headquarters strictly to structural units, strategic targets, and spending ceilings.

### 02 The Mission Yard (Work OS)
- **Primary Responsibility:** Execute and coordinate cross-functional delivery work by turning goals and product specs into tracked projects, tasks, issues, and cycles.
- **Owned Entities:** `Project`, `Task`, `Issue`, `Cycle`, `Milestone`, `DeliveryCalendarEvent`
- **Inbound:** The Headquarters (strategic goals) · The Product Foundry (approved specs) · The Service Quarter (escalated bug tickets) · The Crew District (agent work completions)
- **Outbound:** The Workshop (coding task sessions) · The Garage (release milestones) · The Crew District (delegated agent tasks) · The Observatory (delivery velocity metrics)
- **Explicit Exclusions:** Does NOT host source code repositories or CI builds (owned by The Garage) | Does NOT own early customer discovery or product strategy research (owned by The Product Foundry) | Does NOT manage customer support SLA queues (owned by The Service Quarter)
- **Overlap Mitigation:** Risk of colliding with Product Foundry on roadmaps. Mitigated by letting Product Foundry own discovery, prioritization, and specs while Mission Yard owns execution roadmaps, cycles, tasks, and delivery tracking.

### 03 The Garage (Engineering OS)
- **Primary Responsibility:** Own source control, automated verification pipelines, build artifacts, and software release engineering.
- **Owned Entities:** `Repository`, `Branch`, `PullRequest`, `PipelineRun`, `BuildArtifact`, `Release`
- **Inbound:** The Workshop (pushed commits & branches) · The Mission Yard (linked issues) · The Crew District (agent-authored PRs)
- **Outbound:** The Cloudworks (release artifacts to deploy) · The Mission Yard (PR/build status updates) · The Observatory (DORA engineering metrics)
- **Explicit Exclusions:** Does NOT host interactive code editors or live terminal workspaces (owned by The Workshop) | Does NOT provision cloud servers, Kubernetes clusters, or DNS hosting (owned by The Cloudworks) | Does NOT manage physical factory manufacturing orders (owned by The Operations Plant)
- **Overlap Mitigation:** Risk of blurring with Workshop (coding vs repo/CI) and Cloudworks (release artifact vs production runtime). Boundary: Workshop writes code, Garage versions/tests/packages releases, Cloudworks runs production infrastructure.

### 04 The Crew District (Agent OS)
- **Primary Responsibility:** Manage the AI agent workforce—its directory, team structure, permissions, run lifecycle, human approvals, schedules, and spending guardrails.
- **Owned Entities:** `AgentProfile`, `AgentCrew`, `AgentAssignment`, `AgentRun`, `ApprovalRequest`, `AgentSchedule`
- **Inbound:** The Mission Yard (delegated tasks) · The Headquarters (agent budget envelopes) · The Archive (agent skills & memory) · The Bazaar (installed agent packs)
- **Outbound:** The Signal Tower (inference requests) · The Workshop (coding agent sessions) · The Circuit Lab (triggered workflow runs) · The Observatory (agent telemetry)
- **Explicit Exclusions:** Does NOT manage human employee payroll, leave, or HR records (owned by The People Commons) | Does NOT configure upstream LLM vendor keys or fallback routing rules (owned by The Signal Tower) | Does NOT design visual multi-step automation graphs (owned by The Circuit Lab)
- **Overlap Mitigation:** Risk of colliding with Signal Tower (agents vs models) and People Commons (AI workforce vs human HR). Boundary: Crew District strictly governs AI worker personas, crews, runs, and approvals.

### 05 The Workshop (Coding Studio)
- **Primary Responsibility:** Provide the focused interactive workspace where humans and coding agents write, debug, test, and review code in real time.
- **Owned Entities:** `CodingWorkspace`, `EditorSession`, `TerminalSession`, `LocalDiff`, `DevSnapshot`
- **Inbound:** The Mission Yard (assigned coding tasks) · The Crew District (agent coding sessions) · The Garage (checked-out branches)
- **Outbound:** The Garage (pushed commits & PRs) · The Archive (generated technical docs) · The Signal Tower (code-gen inference)
- **Explicit Exclusions:** Does NOT act as the permanent Git host or production CI/CD server (owned by The Garage) | Does NOT manage cloud hosting clusters (owned by The Cloudworks) | Does NOT manage product discovery interviews or roadmaps (owned by The Product Foundry)
- **Overlap Mitigation:** Clear separation from Garage: Workshop is the active workbench (editor, terminal, ephemeral session); Garage is the authoritative repository, PR review gate, and CI/CD factory.

### 06 The Circuit Lab (Automation OS)
- **Primary Responsibility:** Design, test, govern, and monitor event-driven multi-world automations and orchestration flows.
- **Owned Entities:** `WorkflowDefinition`, `TriggerRule`, `ActionNode`, `WorkflowExecution`, `RetryJob`
- **Inbound:** The Portal Gate (incoming webhooks) · The Crew District (agent-triggered flows) · The Signal Tower (AI classification nodes) · All 27 Worlds (domain events via Nexus)
- **Outbound:** All 27 Worlds (automated state actions via Nexus) · The Observatory (automation efficiency metrics) · The Guardian Citadel (policy violation alerts)
- **Explicit Exclusions:** Does NOT replace the low-level Nexus Event Bus (Circuit Lab is the authoring & orchestration UI/domain on top of Nexus) | Does NOT store external OAuth credentials or third-party API connectors (owned by The Portal Gate) | Does NOT run Git CI/CD unit-test builds (owned by The Garage)
- **Overlap Mitigation:** Risk of overlapping with Nexus Workflow Foundation and Portal Gate. Boundary: Nexus supplies shared runtime contracts/event transport, Portal Gate manages external connector auth, Circuit Lab owns business workflow definitions and execution visibility.

### 07 The Signal Tower (AI Hub)
- **Primary Responsibility:** Centralize AI model governance, provider credentials, latency/cost routing, fallbacks, and token consumption across all 27 Worlds.
- **Owned Entities:** `AIProvider`, `ModelEndpoint`, `RoutingPolicy`, `FallbackChain`, `InferenceQuota`, `TokenLedger`
- **Inbound:** The Crew District (agent inference calls) · The Workshop (code completions) · The Circuit Lab (AI workflow nodes) · The Observatory (analytical queries)
- **Outbound:** The Observatory (token & latency metrics) · The Treasury (AI vendor spend summaries) · The Cloudworks (self-hosted inference clusters)
- **Explicit Exclusions:** Does NOT manage AI agent personas, schedules, or org charts (owned by The Crew District) | Does NOT store business SOPs or vector knowledge bases (owned by The Archive / Nexus Memory) | Does NOT manage general non-AI SaaS webhooks/integrations (owned by The Portal Gate)
- **Overlap Mitigation:** Risk of overlapping with Crew District (AI Hub vs Agent OS). Boundary: Signal Tower owns the pipes—providers, models, routing, keys, and token spend; Crew District owns the workers using those models.

### 08 The Archive (Knowledge OS)
- **Primary Responsibility:** Preserve, structure, and make instantly retrievable all institutional knowledge, technical documentation, SOPs, and reusable agent skills.
- **Owned Entities:** `Document`, `WikiSpace`, `StandardOperatingProcedure`, `SkillDefinition`, `KnowledgeCollection`, `MemoryRecord`
- **Inbound:** The Town Square (archived decision records) · The Service Quarter (resolved troubleshooting articles) · The Research Lab (published research papers) · The Workshop (technical docs)
- **Outbound:** The Crew District (skills & grounded SOPs) · The Academy (source material for courses) · The Mission Yard (linked reference docs) · All 27 Worlds (universal knowledge lookup)
- **Explicit Exclusions:** Does NOT run formal courses, quizzes, LMS enrollments, or certifications (owned by The Academy) | Does NOT manage legally binding executed contracts or IP filings (owned by The Legal Hall) | Does NOT host BI dashboards or analytical SQL datasets (owned by The Observatory)
- **Overlap Mitigation:** Risk of colliding with Academy (knowledge vs structured learning) and Legal Hall (docs vs executed legal contracts). Boundary: Archive is reference knowledge, SOPs, wikis, and skills; Academy is structured learning journeys & certifications; Legal Hall is binding contracts.

### 09 The Portal Gate (Integration OS)
- **Primary Responsibility:** Connect CRAFT reliably to external software systems via APIs, MCP servers, webhooks, and connector credentials while governing core workspace technical settings.
- **Owned Entities:** `IntegrationConnector`, `MCPServer`, `WebhookEndpoint`, `WebhookDelivery`, `WorkspaceSetting`
- **Inbound:** The Bazaar (installed connector packages) · The Circuit Lab (outbound integration actions) · External Systems (incoming webhooks & API calls)
- **Outbound:** The Circuit Lab (normalized external trigger events) · The Crew District (MCP tool endpoints for agents) · The Observatory (integration health telemetry)
- **Explicit Exclusions:** Does NOT manage partner portals, customer forums, or external community relationships (owned by The Network — World 27) | Does NOT operate the extension storefront or browse third-party themes/packs (owned by The Bazaar — World 24) | Does NOT own SSO, MFA, IAM policies, or compliance audits (owned by The Guardian Citadel — World 20)
- **Overlap Mitigation:** Critical explicit separation from The Network (World 27): Portal Gate owns technical machine-to-machine plumbing (APIs, MCP, webhooks, connector auth); The Network owns human/partner external ecosystems (partner portals, developer communities, forums).

### 10 The Exchange (CRM & Sales OS)
- **Primary Responsibility:** Convert market demand into closed commercial relationships and manage the full B2B/B2C account, opportunity, quote, and renewal lifecycle.
- **Owned Entities:** `Lead`, `Account`, `Contact`, `Opportunity`, `Quotation`, `SalesOrder`, `RenewalCycle`
- **Inbound:** The Market Square (MQLs & campaign attribution) · The Service Quarter (expansion signals & renewal risks) · The Legal Hall (approved redlines)
- **Outbound:** The Commerce Harbor (sales orders & subscriptions) · The Treasury (invoicing & booked revenue) · The Legal Hall (contract execution requests) · The Observatory (pipeline & win-rate analytics)
- **Explicit Exclusions:** Does NOT operate automated brand campaigns, ad spend, or SEO content (owned by The Market Square) | Does NOT manage accounting ledgers, tax filings, or payment settlement (owned by The Treasury) | Does NOT operate online checkout carts or storefront inventory (owned by The Commerce Harbor)
- **Overlap Mitigation:** Risk of overlapping with Market Square (lead gen vs sales pipeline) and Commerce Harbor (sales orders vs storefront checkout). Boundary: Market Square generates & scores leads; Exchange closes negotiated deals/accounts; Commerce Harbor operates self-serve catalogs & checkout.

### 11 The Treasury (Finance OS)
- **Primary Responsibility:** Maintain authoritative, auditable financial books, manage cash inflows/outflows, execute billing and disbursements, and produce statutory financial statements.
- **Owned Entities:** `LedgerAccount`, `JournalEntry`, `Invoice`, `VendorBill`, `Payment`, `ExpenseClaim`, `TaxFiling`, `FinancialStatement`
- **Inbound:** The Commerce Harbor (checkout settlements) · The Exchange (sales order billing triggers) · The Supply Yard (PO & goods receipt invoices) · The People Commons (payroll batches) · The Signal Tower (AI usage bills)
- **Outbound:** The Headquarters (budget variance actuals) · The Observatory (financial KPI datasets) · The Legal Hall (tax & corporate audit evidence)
- **Explicit Exclusions:** Does NOT manage employee salaries/comp reviews or HR benefits administration (owned by The People Commons; Treasury executes disbursements) | Does NOT manage storefront pricing, discounts, or shopping carts (owned by The Commerce Harbor) | Does NOT negotiate vendor sourcing or manage physical inventory warehouses (owned by The Supply Yard)
- **Overlap Mitigation:** Risk of overlapping with Headquarters (budget envelopes) and People Commons (payroll). Boundary: Headquarters sets strategic spending envelopes, People Commons computes HR payroll earnings, Treasury books every dollar in the general ledger and executes cash movement.

### 12 The People Commons (HR & Workforce OS)
- **Primary Responsibility:** Support the entire human employee lifecycle from recruitment and onboarding through compensation, attendance, growth reviews, and workforce planning.
- **Owned Entities:** `Employee`, `Candidate`, `JobRequisition`, `OnboardingPlan`, `PayrollBatch`, `LeaveRequest`, `PerformanceReview`, `CompensationBand`
- **Inbound:** The Headquarters (approved headcount & org units) · The Academy (completed certifications & skill updates) · The Legal Hall (employment agreement templates)
- **Outbound:** The Treasury (approved payroll disbursement batches) · The Academy (new-hire onboarding course enrollments) · The Town Square (welcome & milestone announcements) · The Crew District (human operator assignments)
- **Explicit Exclusions:** Does NOT manage AI agent rosters, prompt configs, or autonomous run approvals (owned by The Crew District) | Does NOT host LMS courses, quizzes, or training content libraries (owned by The Academy) | Does NOT book corporate accounting or execute bank wire settlements (owned by The Treasury)
- **Overlap Mitigation:** Risk of colliding with Headquarters (org units), Crew District (AI workers), and Academy (training). Boundary: People Commons owns human employees, hiring, payroll, leave, and reviews; Academy owns learning courses; Crew District owns AI agents.

### 13 The Market Square (Marketing & Growth OS)
- **Primary Responsibility:** Build brand visibility, run multi-channel demand campaigns, publish editorial marketing assets, and capture attributed leads for sales and commerce.
- **Owned Entities:** `Campaign`, `MarketingAsset`, `ContentCalendarItem`, `EmailBroadcast`, `MarketingEvent`, `AttributionTouchpoint`, `LeadForm`
- **Inbound:** The Product Foundry (launch messaging & release dates) · The Observatory (funnel & cohort analytics) · The Archive (approved brand guidelines)
- **Outbound:** The Exchange (marketing-qualified leads) · The Commerce Harbor (promotional campaign traffic & coupon codes) · The Network (public community events)
- **Explicit Exclusions:** Does NOT manage individual B2B deal negotiations, quotes, or CRM account pipelines (owned by The Exchange) | Does NOT operate storefront checkout, SKUs, or fulfillment (owned by The Commerce Harbor) | Does NOT manage customer support tickets or SLAs (owned by The Service Quarter)
- **Overlap Mitigation:** Risk of colliding with Exchange (lead gen vs sales pipeline) and Commerce Harbor (promotions vs checkout). Boundary: Market Square owns top-of-funnel reach, content, campaigns, and MQL capture; once a lead enters sales negotiation it transitions to Exchange.

### 14 The Commerce Harbor (Commerce OS)
- **Primary Responsibility:** Operate customer-facing selling surfaces, product catalogs, pricing tiers, shopping carts, subscriptions, POS checkouts, and order orchestration.
- **Owned Entities:** `CatalogItem`, `SKU`, `PriceList`, `Storefront`, `Cart`, `CustomerOrder`, `Subscription`, `POSTerminal`
- **Inbound:** The Market Square (promotional traffic) · The Exchange (converted B2B orders) · The Supply Yard (real-time inventory availability) · The Product Foundry (newly launched products)
- **Outbound:** The Supply Yard (fulfillment & shipment pick orders) · The Treasury (captured payment & revenue entries) · The Service Quarter (order lookup for support agents) · The Observatory (GMV & conversion metrics)
- **Explicit Exclusions:** Does NOT manage physical warehouse bins, vendor purchase orders, or freight carriers (owned by The Supply Yard) | Does NOT maintain corporate general ledger books or tax accounting (owned by The Treasury) | Does NOT manage B2B sales lead pipelines or cold outreach (owned by The Exchange)
- **Overlap Mitigation:** Risk of colliding with Supply Yard (order vs physical fulfillment) and Treasury (checkout vs ledger). Boundary: Commerce Harbor owns the customer buying experience, catalog, cart, and order; Supply Yard physically picks/packs/ships; Treasury records settlement.

### 15 The Service Quarter (Customer Service OS)
- **Primary Responsibility:** Deliver fast, empathetic post-sale customer support, uphold SLAs, guide customer onboarding, and monitor ongoing customer health.
- **Owned Entities:** `SupportTicket`, `SLAPolicy`, `CustomerHealthScore`, `SuccessPlaybook`, `CustomerOnboarding`, `ServiceRequest`
- **Inbound:** The Commerce Harbor (customer order issues) · The Exchange (newly closed accounts entering onboarding) · The Network (community forum escalations)
- **Outbound:** The Mission Yard (escalated engineering bug issues) · The Product Foundry (aggregated customer feature feedback) · The Archive (new troubleshooting KB drafts) · The Exchange (renewal risk & expansion alerts)
- **Explicit Exclusions:** Does NOT manage internal team chat or company announcements (owned by The Town Square) | Does NOT manage sprint engineering fixes or code patches (owned by The Mission Yard & Workshop) | Does NOT operate public community forums or partner ecosystems (owned by The Network)
- **Overlap Mitigation:** Risk of overlapping with Town Square (external customer inbox vs internal team chat) and Archive (support macros vs master docs). Boundary: Service Quarter exclusively serves external customers on tickets, SLAs, and success health.

### 16 The Supply Yard (Supply Chain OS)
- **Primary Responsibility:** Source materials from vendors, track physical inventory across warehouses, coordinate freight logistics, and fulfill outbound shipments accurately.
- **Owned Entities:** `Vendor`, `PurchaseOrder`, `Warehouse`, `InventoryItem`, `StockMovement`, `Shipment`, `FulfillmentOrder`
- **Inbound:** The Commerce Harbor (outbound fulfillment orders) · The Operations Plant (raw material requisitions & finished goods intake) · The Headquarters (approved procurement caps)
- **Outbound:** The Treasury (verified POs & receiving vouchers for payment) · The Commerce Harbor (real-time stock availability & tracking numbers) · The Operations Plant (delivered manufacturing inputs) · The Observatory (inventory turn & lead-time metrics)
- **Explicit Exclusions:** Does NOT operate manufacturing factory floors, work orders, or CNC/IoT machinery (owned by The Operations Plant) | Does NOT operate online retail storefronts or shopping carts (owned by The Commerce Harbor) | Does NOT pay vendor invoices or book general ledger entries (owned by The Treasury)
- **Overlap Mitigation:** Risk of colliding with Operations Plant (inventory/logistics vs manufacturing production) and Commerce Harbor (fulfillment vs ordering). Boundary: Supply Yard moves, buys, stores, and ships goods; Operations Plant transforms raw inputs into manufactured outputs.

### 17 The Product Foundry (Product OS)
- **Primary Responsibility:** Decide what to build and why—synthesizing research, feedback, and strategic hypotheses into clear product specs, prioritized roadmaps, and design handoffs.
- **Owned Entities:** `ProductInitiative`, `UserResearchNote`, `FeedbackCluster`, `ProductSpec`, `PrioritizationScore`, `ProductExperiment`
- **Inbound:** The Research Lab (validated technical prototypes) · The Service Quarter (customer pain points & requests) · The Observatory (product usage & experiment telemetry) · The Exchange (lost-deal feature gaps)
- **Outbound:** The Mission Yard (approved specs & initiatives for sprint delivery) · The Market Square (upcoming launch briefs) · The Commerce Harbor (new product catalog entries)
- **Explicit Exclusions:** Does NOT manage day-to-day engineering sprint tasks, bug queues, or velocity cycles (owned by The Mission Yard) | Does NOT conduct fundamental scientific/deep-tech R&D simulations (owned by The Research Lab) | Does NOT host active source code editors or Git repos (owned by The Workshop & Garage)
- **Overlap Mitigation:** Risk of overlapping with Mission Yard (roadmap/specs vs execution sprints) and Research Lab (product discovery vs deep R&D). Boundary: Research Lab proves technical feasibility, Product Foundry defines customer value & product specs, Mission Yard executes delivery.

### 18 The Town Square (Communication OS)
- **Primary Responsibility:** Enable fast synchronous and asynchronous internal collaboration, channel communication, meetings, broadcasts, and traceable team decision records.
- **Owned Entities:** `Channel`, `MessageThread`, `Announcement`, `MeetingSession`, `DecisionRecord`, `Poll`
- **Inbound:** All 27 Worlds (actionable channel alerts & discussion threads) · The People Commons (team welcomes & milestones) · The Headquarters (executive town-hall broadcasts)
- **Outbound:** The Archive (ratified decision records & meeting summaries) · The Mission Yard (follow-up action items converted into tasks)
- **Explicit Exclusions:** Does NOT manage external customer support tickets or SLAs (owned by The Service Quarter) | Does NOT operate public customer forums or partner communities (owned by The Network) | Does NOT serve as long-term structured SOP/wiki storage (owned by The Archive)
- **Overlap Mitigation:** Risk of overlapping with Service Quarter (external support) and Archive (permanent docs). Boundary: Town Square owns live internal dialogue, meetings, and decision capture; ratified knowledge graduates into Archive.

### 19 The Observatory (Data & Intelligence OS)
- **Primary Responsibility:** Transform operational events and datasets from all 27 Worlds into governed metrics, interactive BI visualizations, forecasts, and executive decision intelligence.
- **Owned Entities:** `Dataset`, `MetricDefinition`, `AnalyticsReport`, `DataLineageEdge`, `ForecastModel`, `AnomalyAlert`
- **Inbound:** All 27 Worlds (operational datasets & metric feeds) · The Signal Tower (AI inference & cost metrics) · The Treasury (financial actuals) · The Garage & Cloudworks (engineering & uptime telemetry)
- **Outbound:** The Headquarters (strategic executive intelligence) · The Product Foundry (experiment & adoption analysis) · The Market Square (attribution & funnel insights)
- **Explicit Exclusions:** Does NOT modify source-of-truth transactional records (read/aggregate analytics only) | Does NOT manage low-level server logs or cloud cluster provisioning (owned by The Cloudworks) | Does NOT manage AI vendor API keys or model routing (owned by The Signal Tower)
- **Overlap Mitigation:** Risk of colliding with Cloudworks (infra monitoring) and Headquarters (executive views). Boundary: Observatory owns business/cross-world analytical datasets, governed KPIs, and forecasting; Cloudworks owns raw runtime infrastructure health.

### 20 The Guardian Citadel (Security & Governance OS)
- **Primary Responsibility:** Protect the entire CRAFT Universe through zero-trust identity governance, fine-grained access policies, compliance verification, privacy controls, and tamper-evident audit trails.
- **Owned Entities:** `SecurityPolicy`, `AccessRole`, `SSOProvider`, `ComplianceControl`, `RiskRegisterItem`, `AuditExport`, `PrivacyRequest`
- **Inbound:** The Legal Hall (regulatory & DPA obligations) · The Cloudworks (runtime security alerts) · The Portal Gate (OAuth/API token audits) · The Crew District (agent permission requests)
- **Outbound:** All 27 Worlds (enforced RBAC & security policies via Nexus) · The Legal Hall (compliance attestations) · The Observatory (risk & security posture scores)
- **Explicit Exclusions:** Does NOT draft or negotiate commercial contracts or IP filings (owned by The Legal Hall) | Does NOT manage cloud compute clusters or hosting deployments (owned by The Cloudworks) | Does NOT execute financial accounting audits or tax filings (owned by The Treasury)
- **Overlap Mitigation:** Risk of colliding with Legal Hall (compliance vs legal contracts) and Portal Gate (API security vs connector setup). Boundary: Guardian Citadel owns technical security, IAM/SSO/MFA, audit trails, and risk/compliance controls; Legal Hall owns contracts and corporate law.

### 21 The Cloudworks (Cloud & Infrastructure OS)
- **Primary Responsibility:** Provision, run, scale, and observe the cloud compute, storage, network, and deployment environments powering CRAFT and user applications.
- **Owned Entities:** `CloudCluster`, `DeploymentEnvironment`, `RuntimeService`, `StorageVolume`, `NetworkRoute`, `InfraAlert`
- **Inbound:** The Garage (packaged release artifacts to deploy) · The Signal Tower (self-hosted model cluster allocations) · The Guardian Citadel (network & encryption rules)
- **Outbound:** The Observatory (uptime, latency & infra utilization telemetry) · The Treasury (cloud infrastructure spend reports) · The Mission Yard (automated incident tickets)
- **Explicit Exclusions:** Does NOT manage Git source control, PR code reviews, or unit-test CI authoring (owned by The Garage) | Does NOT manage physical factories, trucks, or plant equipment (owned by The Operations Plant) | Does NOT configure third-party SaaS OAuth webhooks (owned by The Portal Gate)
- **Overlap Mitigation:** Risk of colliding with Garage (CI/CD release vs hosting runtime). Boundary: Garage builds and tests software into versioned releases; Cloudworks owns the live cloud servers, environments, storage, and networks where those releases run.

### 22 The Operations Plant (Physical Operations OS)
- **Primary Responsibility:** Plan, run, and maintain real-world physical production lines, equipment fleets, facilities, quality inspections, and IoT-connected operational assets.
- **Owned Entities:** `ProductionOrder`, `BillOfMaterials`, `PhysicalAsset`, `MaintenanceTicket`, `QualityInspection`, `FleetVehicle`, `IoTSensor`
- **Inbound:** The Supply Yard (raw material deliveries) · The Product Foundry (hardware BOM specifications) · The Cloudworks (IoT telemetry gateways)
- **Outbound:** The Supply Yard (finished manufactured goods stock) · The Treasury (production & asset depreciation costs) · The Observatory (OEE, yield & downtime analytics)
- **Explicit Exclusions:** Does NOT manage supplier purchase orders, retail warehousing, or eCommerce parcel shipping (owned by The Supply Yard) | Does NOT host cloud compute clusters or software repositories (owned by The Cloudworks & Garage) | Does NOT manage human shift payroll or HR leave policies (owned by The People Commons)
- **Overlap Mitigation:** Risk of colliding with Supply Yard (production vs procurement/inventory). Boundary: Supply Yard buys raw stock and ships finished inventory; Operations Plant runs the physical machinery, manufacturing work orders, maintenance, facilities, and fleet.

### 23 The Legal Hall (Legal & Contract OS)
- **Primary Responsibility:** Author, review, execute, and govern legally binding agreements, corporate filings, intellectual property records, and contractual obligations across the company.
- **Owned Entities:** `Contract`, `ClauseTemplate`, `SignatureEnvelope`, `CorporateFiling`, `IPAsset`, `LegalObligation`, `LegalMatter`
- **Inbound:** The Exchange (customer MSA/order-form review requests) · The Supply Yard (vendor agreements) · The People Commons (employment & NDA templates) · The Research Lab (patent & IP disclosures)
- **Outbound:** The Exchange (executed signed contracts) · The Guardian Citadel (regulatory & privacy obligations) · The Headquarters (board & corporate governance filings)
- **Explicit Exclusions:** Does NOT store informal engineering wikis, product notes, or team SOPs (owned by The Archive) | Does NOT configure SSO/MFA or technical IAM permissions (owned by The Guardian Citadel) | Does NOT book financial revenue or pay invoices (owned by The Treasury)
- **Overlap Mitigation:** Risk of colliding with Archive (legal contracts vs general docs) and Guardian Citadel (legal governance vs technical security). Boundary: Legal Hall owns legally binding instruments, e-signatures, corporate records, and IP.

### 24 The Bazaar (Marketplace & Extensions OS)
- **Primary Responsibility:** Enable companies and builders to discover, install, publish, and version modular extensions, templates, agent packs, and workflow packs that expand CRAFT.
- **Owned Entities:** `MarketplaceListing`, `PluginPackage`, `AgentPack`, `WorkflowPack`, `TemplateKit`, `InstalledExtension`
- **Inbound:** The Network (third-party developer submissions) · The Guardian Citadel (extension security verification) · The Legal Hall (marketplace licensing terms)
- **Outbound:** The Crew District (installed Agent Packs) · The Circuit Lab (installed Workflow Packs) · The Portal Gate (installed external integration connectors) · All 27 Worlds (templates & extensions)
- **Explicit Exclusions:** Does NOT operate the company’s own customer-facing retail eCommerce store (owned by The Commerce Harbor) | Does NOT manage runtime webhook credentials or active OAuth tunnels (owned by The Portal Gate) | Does NOT host community discussions or partner support forums (owned by The Network)
- **Overlap Mitigation:** Risk of colliding with Commerce Harbor (ecosystem extension marketplace vs customer retail store) and Portal Gate (browsing plugins vs configuring live connectors). Boundary: Bazaar is CRAFT’s modular app/extension/pack ecosystem; Commerce Harbor sells the company’s own products.

### 25 The Academy (Learning & Enablement OS)
- **Primary Responsibility:** Develop human team mastery through structured courses, role-based onboarding curricula, practical assessments, and verified skill certifications.
- **Owned Entities:** `Course`, `LessonModule`, `LearningPath`, `Enrollment`, `Assessment`, `Certification`
- **Inbound:** The People Commons (new-hire & upskilling enrollments) · The Archive (verified SOPs & technical docs used as course source) · The Product Foundry (new feature enablement briefs)
- **Outbound:** The People Commons (verified certifications & updated employee skill records) · The Observatory (enablement completion metrics)
- **Explicit Exclusions:** Does NOT serve as the live reference wiki, SOP store, or agent skill repository (owned by The Archive) | Does NOT manage HR performance reviews, compensation, or payroll (owned by The People Commons) | Does NOT run experimental R&D labs or scientific simulations (owned by The Research Lab)
- **Overlap Mitigation:** Explicit architectural distinction from The Archive (World 08): Archive is the passive/queryable library of truth (docs, wikis, SOPs, agent skills); Academy is active pedagogy (structured courses, cohorts, quizzes, certifications).

### 26 The Research Lab (Research & Development OS)
- **Primary Responsibility:** Explore high-uncertainty technical breakthroughs, run controlled experiments and simulations, document research findings, and graduate viable prototypes into Product Foundry.
- **Owned Entities:** `ResearchProject`, `Hypothesis`, `ExperimentRun`, `SimulationJob`, `PrototypeArtifact`, `LabNotebook`
- **Inbound:** The Headquarters (strategic R&D charters) · The Cloudworks (simulation compute capacity) · The Signal Tower (frontier AI models)
- **Outbound:** The Product Foundry (graduated prototypes ready for productization) · The Legal Hall (patent & IP invention disclosures) · The Archive (published internal research papers) · The Operations Plant (manufacturing process innovations)
- **Explicit Exclusions:** Does NOT manage commercial customer product roadmaps or marketing launches (owned by The Product Foundry & Market Square) | Does NOT run everyday business automation workflows (owned by The Circuit Lab) | Does NOT run production manufacturing shifts (owned by The Operations Plant)
- **Overlap Mitigation:** Explicit separation from Circuit Lab (World 06) and Product Foundry (World 17): Circuit Lab automates repeatable business workflows; Research Lab explores unproven frontier tech & simulations; Product Foundry turns validated discoveries into customer products.

### 27 The Network (External Ecosystem OS)
- **Primary Responsibility:** Cultivate and operate relationships beyond the internal company boundary—empowering partners, external developers, and customer communities to collaborate safely.
- **Owned Entities:** `PartnerOrganization`, `DeveloperApp`, `CommunityForum`, `CommunityPost`, `EcosystemEvent`, `PublicPortalSpace`
- **Inbound:** The Portal Gate (exposed public APIs & webhooks) · The Market Square (public community events & campaigns) · The Bazaar (published extension showcases)
- **Outbound:** The Bazaar (third-party developer extension submissions) · The Exchange (partner-sourced leads & co-sell deals) · The Service Quarter (escalated community support threads)
- **Explicit Exclusions:** Does NOT manage internal system-to-system OAuth connectors, MCP servers, or internal workspace admin settings (owned by The Portal Gate — World 09) | Does NOT host internal private employee chat channels (owned by The Town Square — World 18) | Does NOT operate paid retail storefront checkout (owned by The Commerce Harbor — World 14)
- **Overlap Mitigation:** Explicit non-negotiable separation from The Portal Gate (World 09): Portal Gate is technical infrastructure integration (MCP, webhooks, API plumbing); The Network is the human and organizational external ecosystem (partners, developer community, forums, events).

