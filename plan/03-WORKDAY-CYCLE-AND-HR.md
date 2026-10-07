# 👥 Phase 3: Autonomous Workday Schedule & HR Management

## Objective
Give the AI beach office an organic circadian rhythm, persistent memories across projects, and dynamic HR tools to hire new agents and procedurally construct workstations on the beach deck.

---

## 1. System Components

### 3.1 24-Hour Circadian Workday Rhythm
- **Concept**: The office operates on an autonomous routine that cycles smoothly or can be accelerated via a speed dial (1x, 5x, 20x).
- **Daily Schedule Breakdown**:
  - `09:00 AM - 09:30 AM`: **Morning Standup on the Pier**: All agents gather in a circle, review yesterday's sprint metrics, and align priorities.
  - `09:30 AM - 01:00 PM`: **Deep Focus Sprint**: Hardcore code architecture, research drafting, and unit test creation at desks.
  - `01:00 PM - 02:00 PM`: **Beach Lunch Hour**: All agents migrate to the Tiki Bar, picnic tables, and volleyball court for lunch and conversation.
  - `02:00 PM - 05:00 PM`: **Review & QA Cabana Session**: Team leads review pull requests, and Marcus & Chloe run automated stress test suites.
  - `05:00 PM - 07:00 PM`: **Golden Hour Sunset Lounge**: Relaxing around the campfire with beers, listening to guitar music and discussing next-generation AI ideas.

### 3.2 Dynamic Hiring & Procedural Desk Construction
- **"Hire Employee" Wizard**:
  - Modal in the web dashboard allowing the user to recruit a new agent.
  - Inputs: Name, Title, Department, Persona, System Prompt, and Model (`OpenCode`, `Ollama`, or `OpenAI`).
- **Procedural 3D Construction**:
  - When hired, the game engine procedurally places a new hardwood desk, swivel chair, monitor, keyboard, and personalized coffee mug on the wooden deck.
  - The new employee walks in from the beach boardwalk to claim their seat.

### 3.3 Persistent Vector Memory & Beach Banter
- **Persistent Memory Cache**:
  - Agents remember previous conversations, code revisions, inside jokes, and who bought the last round of beers.
  - Memory stored in a local lightweight JSON/Vector cache (`data/agent_memories.json`).
- **Internal Slack-Style Chat Overlay**:
  - Collapsible side drawer with dedicated department channels:
    - `#all-beach-office`: Company-wide announcements.
    - `#engineering`: Technical discussions, bug reviews, PR notifications.
    - `#research-lab`: Model benchmarking and architecture theories.
    - `#watercooler-tiki`: Jokes, drink toasts, weekend plans.

---

## 2. Deliverables Checklist
- [x] Hierarchical task pipeline (Manager -> Leads -> Workers -> Leads -> Manager)
- [x] Autonomous cafeteria break broadcast with WebSocket events
- [x] Circadian workday scheduler (Standup -> Sprint -> Lunch -> Review -> Sunset Chill)
- [x] "Hire New Agent" wizard with procedural 3D desk spawning
- [x] Persistent memory database for cross-initiative recall
- [x] Glassmorphism departmental chat overlay drawer (#engineering, #watercooler)

