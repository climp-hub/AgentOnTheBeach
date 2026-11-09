# Architecture Audit & Technical Specification: Autonomous Workplace Behavior
## Agent Social Intelligence, Recreation, Meetings & Natural Work-Life Transitions (Assignment 05 — Phase A)

**Project:** Agent Office on the Beach  
**Repository:** `climp-hub/AgentOnTheBeach`  
**Branch:** `feature/agent-office-workplace-overhaul`  
**Date:** 2026-11-08  
**Status:** Phase A Complete — Technical Direction & Pre-Implementation Audit  

---

## 1. Executive Summary & Audit Baseline

Assignment 05 elevates the Agent Office on the Beach from a collection of visual animations into a believable, living autonomous company. Rather than executing scripted loops or periodic random timers, agents must autonomously evaluate their workload, fatigue vitals, corporate schedules, nearby colleagues, and recreational availability to make context-aware decisions:
- Working diligently at assigned workstations when business tasks are active.
- Taking natural social and coffee breaks at the beach tiki bar and ocean lounge when fatigue accumulates.
- Initiating and participating in peer-to-peer conversations with colleagues.
- Forming recreational beach volleyball matches with coherent court positioning and ball interaction.
- Assembling for morning standups, departmental meetings, and executive war rooms with distinct seating and speaker focus.
- Seamlessly returning to workstations upon task assignments, meeting calls, or break conclusions.

### Git State & Working-Tree Invariants
* **Current Branch**: `feature/agent-office-workplace-overhaul` (tracking `origin/feature/agent-office-workplace-overhaul`).
* **Preserved Changes**: 31 tracked files and untracked artifact directories (`docs/environment-ui-stabilization/`, `docs/movement-stabilization/`, `tests/visual/`, `tests/benchmarks/`, `vendor/references/`) are intact and strictly preserved.
* **Safety Rules**: Zero `git reset`, `git clean`, blind restores, commits, pushes, or merges will be performed. No implementation files have been modified during this audit phase.

---

## 2. Existing Reusable Systems Audit

A comprehensive code and Graphify traversal across `src/`, `public/`, and `docs/` reveals that the repository already possesses substantial foundational infrastructure that should be extended rather than duplicated.

```
                      +---------------------------------------+
                      |       WorkdayScheduler (IST)          |
                      |   Phases: STANDUP, DEEP_FOCUS, LUNCH  |
                      |   REVIEW_QA, SUNSET_LOUNGE, REST      |
                      +-------------------+-------------------+
                                          |
                                          v
+-----------------------------------------------------------------------------------+
|                                 OfficeEngine                                      |
|                                                                                   |
|  +--------------------+   +-----------------------+   +------------------------+  |
|  |      OrgChart      |   |       TaskBoard       |   |      MeetingRoom       |  |
|  |  10 Agent Profiles |   |  Tasks, Priority,     |   |  6 Conference Rooms,   |  |
|  |  Vitals & Routines |   |  Dependencies, Scope  |   |  Seats, Transcripts    |  |
|  +---------+----------+   +-----------+-----------+   +-----------+------------+  |
|            |                          |                           |               |
|            +--------------------------+---------------------------+               |
|                                       |                                           |
|                                       v                                           |
|                  +-----------------------------------------+                      |
|                  |     WorkplaceActivityStateMachine       |                      |
|                  |  (Workstations, Seating, Postures)      |                      |
|                  +--------------------+--------------------+                      |
+---------------------------------------|-------------------------------------------+
                                        |
                          WebSocket (`office_event`) & REST
                                        |
                                        v
+-----------------------------------------------------------------------------------+
|                        Browser Runtime (Three.js & DOM)                           |
|                                                                                   |
|  +--------------------+   +-----------------------+   +------------------------+  |
|  |    VoxelCharacter  |   |   routineDestinations |   |   resolveLocationPose  |  |
|  |  movement.ts (2.2) |   |   9 Calibrated Surface|   |   Seated on real seats |  |
|  |  16 Anim States    |   |   Coordinates (y=2/2.5/2.8|   |   Standing facing focus|  |
|  +--------------------+   +-----------------------+   +------------------------+  |
+-----------------------------------------------------------------------------------+
```

### A. Core Engine & Scheduling
1. **`src/core/OfficeEngine.ts`**:
   - Central backend hub linking `OrgChart`, `TaskBoard`, `WorkdayScheduler`, `ChatManager`, `MeetingRoom`, and `SkillRegistry`.
   - Houses `startAutonomousSocialLoop()` which currently runs on a 14s timer picking from a canned dialogue array. This provides an immediate extension point for a true autonomous behavior coordinator.
2. **`src/core/WorkdayScheduler.ts`**:
   - Manages real-time Asia/Kolkata (IST) schedule and simulated test harness clocks.
   - Drives 6 standard workday phases: `STANDUP` (09:00), `DEEP_FOCUS` (09:30), `LUNCH` (13:00), `REVIEW_QA` (14:00), `SUNSET_LOUNGE` (17:00), and `NIGHT_REST` (19:00).
   - Invariant: Never interrupts an agent who is actively working on a task or urgent initiative.
3. **`src/agents/BaseAgent.ts` & `src/core/types.ts`**:
   - Every agent profile includes:
     - `vitals`: `energy` (0-100), `focus` (0-100), `stress` (0-100), `mood`, `productivity`, `consecutiveWorkMinutes`, `totalWorkMinutesToday`, `totalBreakMinutesToday`.
     - `routine`: `currentActivity` (`AgentActivityType`), `activityReason`, `destination` (`RoutineDestination`), `activityStartedAt`, `targetPartnerId`.
     - `personality`: `archetype`, `traits` (`curiosity`, `sociability`, `riskTolerance`, `discipline`, `creativity`, `patience`), `preferredHangout`, `favoriteDrink`, `quirk`.

### B. Workplace Physical State Machine (`src/workplace/`)
1. **`WorkplaceActivityStateMachine.ts`**:
   - Models physical transitions: `waiting_for_assignment`, `approaching_workstation`, `sitting_down`, `seated_working`, `standing_up`, `heading_to_meeting`, `in_meeting`, `heading_to_break`, `on_break`, `returning_to_workstation`.
   - Incorporates a 0.6s animated transition timer for sitting down and standing up.
   - Enforces the strict **Zero Velocity While Seated** invariant.
2. **`WorkstationManager.ts` & `SeatingManager.ts`**:
   - Tracks 1:1 workstation assignments and chair claims (`claimSeat`, `releaseSeat`, `getAvailableSeatsInRoom`).
   - Prevents multi-agent chair conflicts.
3. **`MeetingCoordinationService.ts` & `src/core/MeetingRoom.ts`**:
   - Configures 6 physical rooms: `room-exec` (Boardroom), `room-1on1`, `room-security` (War Room), `room-eng`, `room-research`, and `room-qa`.
   - Contains explicit 3D table centers, screen coordinates, and seat arrays with designated facing angles.

### C. Locomotion & Physics (Assignments 03 & 04)
1. **Locomotion Model (`src/character/movement.ts` & `public/voxel-characters.js`)**:
   - Constant-speed stepping: `WALK_SPEED_MPS = 2.2`.
   - Frame delta clamping: `MAX_FRAME_DT_S = 0.1` (&le; 0.22m per frame).
   - Arrival hysteresis: `START_MOVING_DISTANCE = 0.32m`, `ARRIVAL_EPSILON = 0.001m`.
2. **Surface Geometry Calibration (`src/physics/GroundDetection.ts` & `public/index.html`)**:
   - Main Office Deck: $y = 2.8\text{m}$.
   - Pier Deck & Walkway: $y = 2.5\text{m}$.
   - Cafeteria & Lounge Deck: $y = 2.5\text{m}$.
   - Island Sand: $y = 2.0\text{m}$.
   - Zero mesh overlap regressions (`overlaps: []`).
3. **Browser Scene Harness (`public/index.html`)**:
   - `routineDestinations`: Authoritative surface coordinates for all 9 destinations: `workstation`, `pier_standup`, `collab_table`, `meeting_room`, `tiki_bar`, `campfire`, `volleyball`, `pier_edge`, `beach_exit`.
   - `routineFocus`: Facing vectors for stationary activities (e.g. volleyball players face net at $x = -24$; campfire faces fire pit at $19, 13$).
   - `resolveLocationPose`: Enforces that sitting animations only play when physically on a valid seat (bar stool, picnic bench, lounger); standing spots remain standing.

### D. Communication & WebSocket Backbone
1. **`src/server/ws.ts` (`OfficeWebSocketManager`)**:
   - Broadcasts `office_event` with monotonic `seq` numbers, server `epoch`, and bounded 500-event circular replay buffer.
   - Supported event types: `agent:status_changed`, `agent:chatter`, `schedule:phase_change`, `task:*`, `meeting:*`.
2. **`src/core/ChatManager.ts`**:
   - Manages team channels, direct messages, and peer-to-peer collaboration requests (`requestCollaboration`).

### E. Skill Registry Discovery
- Traversal of `src/skills/SkillRegistry.ts` identifies 12 core registered skills (`secops:threat-modeling`, `secops:web-vapt`, `eng:backend-systems`, `research:ai-evaluation`, etc.) and vendored skills (`skills/`).
- The skill framework strictly bounds active tool permissions based on employee roles; autonomous workplace behaviors (recreation, socializing, movement) operate in the ambient firm tier and do not execute cybersecurity tools.

---

## 3. Missing Capabilities & Identified Gaps

While foundational components exist, they are currently disconnected in several key areas:

| Subsystem | Current State | Missing Capability for Assignment 05 |
|---|---|---|
| **Social Loop** | Static 14s timer picking from fixed canned dialogue array in `OfficeEngine.ts`. | Dynamic proximity sensing, pairwise invitation/acceptance handshake, state-dependent rejection, conversation positioning, natural duration, and cooldowns. |
| **Autonomous Decision Engine** | Agents only switch activities during top-down schedule phase changes or explicit task delegations. | Context-aware agent-level decision loop evaluating workload, vitals (energy/stress), personality traits (`sociability`), schedule, and nearby colleagues. |
| **Volleyball Activity** | Ball bounces continuously via mathematical sine wave in Three.js; court spots exist. | Real autonomous join/leave logic, participant selection (2 to 6 players), rotation between teams, ball rally turns, and returning to work when game concludes. |
| **Tiki Bar & Lounge** | Agents can be assigned to `chillPos`, but seats are static and do not track dynamic capacity or queues. | Dynamic seat discovery, capacity management (stools, loungers, standing spots), beverage consumption lifecycle, and queueing/fallback behavior. |
| **State Machine Integration** | `WorkplaceActivityStateMachine` in `src/workplace/` was largely isolated to Phase F unit tests. | Integration into the live server heartbeat, serializing authoritative activity states to `/api/agents` and WebSocket streams. |
| **Event Definitions** | Disconnected naming (`agent:status_changed`, `schedule:phase_change`). | Standardized workplace behavior events (`agent:activity_changed`, `agent:social_started`, `agent:social_ended`, `agent:recreation_joined`, `agent:recreation_left`). |

---

## 4. Proposed Behavior Model & State Reconciliation

To satisfy Assignment 05 without duplicating existing structures, we reconcile the proposed 9 logical states with the existing `WorkplaceActivity` (`src/workplace/types.ts`) and `AgentActivityType` (`src/core/types.ts`):

```mermaid
stateDiagram-v2
    [*] --> WORKING
    
    WORKING --> IDLE: Task Completed / Standby
    WORKING --> MEETING: Scheduled Meeting Called
    WORKING --> RETURNING_TO_WORK: Break Interrupt / Urgent Task
    
    IDLE --> WORKING: Task Assigned
    IDLE --> SOCIALIZING: Colleague Proximity & Mutual Availability
    IDLE --> WALKING_TO_BREAK: Energy Depleted / Scheduled Break
    IDLE --> MEETING: Meeting Called
    
    WALKING_TO_BREAK --> AT_TIKI_BAR: Destination = Tiki Bar
    WALKING_TO_BREAK --> AT_LOUNGE: Destination = Lounge / Campfire
    WALKING_TO_BREAK --> PLAYING_VOLLEYBALL: Destination = Volleyball
    
    SOCIALIZING --> IDLE: Conversation Concluded
    SOCIALIZING --> WORKING: Urgent Task Interrupt
    
    AT_TIKI_BAR --> RETURNING_TO_WORK: Break Duration Expired / Energy Restored
    AT_LOUNGE --> RETURNING_TO_WORK: Break Duration Expired / Energy Restored
    PLAYING_VOLLEYBALL --> RETURNING_TO_WORK: Match Concluded / Fatigue
    
    MEETING --> RETURNING_TO_WORK: Meeting Concluded
    
    RETURNING_TO_WORK --> WORKING: Arrived at Workstation & Seated
    RETURNING_TO_WORK --> IDLE: Arrived at Workstation (No Active Task)
```

### Detailed State Specification

| Logical State | Internal Activity (`AgentActivityType` / `WorkplaceActivity`) | Physical Posture | Destination | Exit Trigger / Condition |
|---|---|---|---|---|
| **`WORKING`** | `working_at_desk` / `typing`, `reading`, `thinking` | Seated at workstation chair | `workstation` | Task completion, urgent meeting call, fatigue threshold |
| **`IDLE`** | `arriving` / `waiting_for_assignment` | Standing or relaxed seated at desk | `workstation` | Task assignment, social invitation, scheduled break, meeting call |
| **`SOCIALIZING`** | `socializing` / `talking`, `collaborating` | Standing facing colleague (offset 1.4m) | Colleague location or `collab_table` | Conversation timer expiration (10–25s), urgent task interrupt |
| **`WALKING_TO_BREAK`** | `taking_break` / `heading_to_break` | Walking at $2.2\text{ m/s}$ | `tiki_bar`, `campfire`, `volleyball`, `pier_edge` | Arrival within $0.25\text{m}$ of destination waypoint |
| **`AT_LOUNGE`** | `taking_break` / `coffee_break` | Seated on sofa/bench/lounger | `campfire` / `lounge` | Break timer expiration (30–60s), urgent task assignment |
| **`AT_TIKI_BAR`** | `eating_lunch` / `coffee_break` | Seated on bar stool or standing at bar | `tiki_bar` | Beverage consumed (25–45s), meeting call, urgent task |
| **`PLAYING_VOLLEYBALL`** | `taking_break` / `interacting` | Standing on court facing net ($x = -24$) | `volleyball` | Match completion (60–90s / 10 volleys), fatigue limit |
| **`MEETING`** | `collaborating` / `in_meeting` | Seated at conference table | `meeting_room` / `pier_standup` | Meeting conclusion by organizer/Ava |
| **`RETURNING_TO_WORK`** | `arriving` / `returning_to_workstation` | Walking at $2.2\text{ m/s}$ | `workstation` | Arrival within $0.25\text{m}$ of desk chair waypoint |

---

## 5. Detailed Subsystem Implementation Plans

### A. Autonomous Decision Engine (`src/core/AutonomousWorkplaceManager.ts`)
We will create a centralized, deterministic coordinator on the server:
- **Decision Tick**: Runs every 3 seconds (aligned with `/api/agents` polling and schedule updates).
- **Priority Hierarchy**:
  1. **Critical/Urgent Tasks**: Active or high-priority tasks force immediate transition to `RETURNING_TO_WORK` / `WORKING`.
  2. **Active Scheduled Meetings**: Mandatory attendance in assigned room.
  3. **Standard Assigned Tasks**: Workers and leads focus on deliverables.
  4. **Active Social Conversations**: Ongoing dialog commits both participants until completion.
  5. **Scheduled Workday Phase Breaks**: Lunch (13:00) and Sunset Lounge (17:00) encourage migration to recreation.
  6. **Fatigue-Driven Autonomous Breaks**: When `vitals.energy < 30` or `vitals.stress > 70` after $\ge 45$ minutes of work, agents autonomously choose a break.
  7. **Spontaneous Socializing**: Idle agents with high `personality.traits.sociability` look for nearby available colleagues.
  8. **Default Idle**: Standing by at workstation desk.
- **Cooldown Invariants**:
  - Minimum work duration between optional breaks: $30\text{s}$ simulated / testing, preventing rapid flip-flopping.
  - Break cooldown: Agents will not take another optional break for at least $45\text{s}$ after returning.
  - Social interaction cooldown: $30\text{s}$ cooldown between conversations with the same peer.

### B. Social Intelligence & Colleague Interactions
- **Colleague Discovery**: Available agents query colleagues within proximity ($< 8\text{m}$) or departmental peers.
- **Handshake Protocol**:
  1. Agent A initiates request: `canSocialize(Agent B)`.
  2. Agent B evaluates state: Rejects if `status === 'busy'`, `in_meeting`, already in conversation, or `vitals.focus > 85`.
  3. If accepted, both enter `SOCIALIZING` state, face each other ($\theta = \text{atan2}(\Delta x, \Delta z)$), and play `'talking'` / `'collaborating'` animation.
- **Dynamic Dialogue Generation**:
  - Contextual generator combining sender/receiver personality traits, recent completed tasks, favorite drinks, and firm status (e.g. "Hey Alex, great work on the sub-millisecond caching pipeline! Let's grab a cold IPA at the tiki bar.").
  - Zero external paid LLM calls required for routine background social chatter.
- **Natural Termination**: Conversations run for 10–25s, then both agents cleanly resume their prior or next activity.

### C. Recreational Behaviors (Tiki Bar, Lounge, Volleyball)
1. **Tiki Bar**:
   - Capacity: 3 bar stools + 2 standing service spots.
   - Agents navigate to stool waypoint, sit ($0.6\text{s}$), display drink prop (`handDrinkGroup`), and enjoy beverage.
   - If full, agents divert to the East Cafeteria picnic tables or beachfront loungers.
2. **Lounge & Campfire**:
   - 4 picnic bench slots + 6 campfire circle slots.
   - Agents sit on benches or relax near fire pit with acoustic guitar sound/animation.
3. **Beach Volleyball**:
   - Discoverable by agents on break or during `LUNCH` / `SUNSET_LOUNGE`.
   - Dynamic team formation: 2 to 6 players (1v1, 2v2, or 3v3).
   - Fixed player slots on sand court ($x = -27.5$ for West team, $x = -22.5$ for East team, $y = 2.0\text{m}$, $z \in [18, 26]$).
   - Ball rally sequence: Ball arcs across net between teams; players orient toward ball; after 8–12 rallies, point scored and players celebrate with cheer bounce.

### D. Meeting Coordination
- Seamless integration with `MeetingRoom.ts`:
  - Ava or team leads schedule standup, 1-on-1, or department briefing.
  - Participants receive `meetingId` and target seat assignment.
  - Agents stand up from desk, walk at constant speed ($2.2\text{ m/s}$), and take seat.
  - Participants orient toward speaker ($facingAngle$ defined in `seats` array).
  - Meeting conclusion unclaims seats and triggers synchronized return to workstations.

---

## 6. Relevant Files & Component Dependencies

```
Modified / Extended:
- src/core/types.ts                           (Add behavior events, social state types, activity constants)
- src/core/OfficeEngine.ts                    (Wire AutonomousWorkplaceManager into engine lifecycle)
- src/workplace/types.ts                      (Reconcile logical states with WorkplaceActivity)
- src/workplace/WorkplaceActivityStateMachine.ts (Connect state updates to server tick)
- public/index.html                           (Support new activity states, volleyball rally, social orientation)
- public/voxel-characters.js                  (Ensure parity with any new animation state mappings)

New Files (Phase B onwards):
- src/core/AutonomousWorkplaceManager.ts       (Authoritative decision engine, social pairing, volleyball referee)
- tests/phaseAutonomous_workplace.test.ts      (Comprehensive deterministic automated test suite)
- docs/autonomous-workplace/qa/               (Automated visual captures and behavior logs)
- docs/autonomous-workplace/IMPLEMENTATION_REPORT.md
```

---

## 7. Risks, Invariants & Regression-Sensitive Components

1. **Locomotion Invariant (Assignment 03)**:
   - Characters must always step using `src/character/movement.ts` / `stepTowards()` at constant $2.2\text{ m/s}$ with $\Delta t \le 0.1\text{s}$.
   - No `lerp` or distance-proportional speed jumps.
2. **Geometry & Raycasting Invariant (Assignment 04)**:
   - All destination waypoints must sit exactly at calibrated Three.js surface elevations ($2.0\text{m}$ sand, $2.5\text{m}$ pier/lounge, $2.8\text{m}$ deck).
   - Characters must never float or sink into the island cylinder.
3. **Single Chair Occupancy Invariant**:
   - `SeatingManager.claimSeat()` must be strictly atomic; two agents must never target the same chair.
4. **Security & Independent QA Invariants**:
   - Reviewer-Class restrictions, `ScopeValidator`, and `author !== reviewer` deliverable signing constraints must never be bypassed by social or break interruptions.
5. **Performance & WebSocket Invariant**:
   - Behavior decisions execute on a bounded $3\text{s}$ interval (or event-driven hooks), never inside per-frame render loops ($60\text{Hz}$).
   - WebSocket events emit only upon actual state transitions to prevent telemetry flooding.

---

## 8. Pre-Implementation Audit Sign-Off

* **Audit Status**: Complete & Verified.
* **Architecture Alignment**: The design extends existing engines (`OfficeEngine`, `WorkdayScheduler`, `WorkplaceActivityStateMachine`, `MeetingRoom`, `movement.ts`) without parallel controllers.
* **Next Step**: Proceed to **Phase B** (Social Behavior & Inter-Colleague Interactions).
