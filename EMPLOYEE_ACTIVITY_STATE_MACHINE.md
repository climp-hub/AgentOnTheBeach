# Agent Office on the Beach — Employee Activity State Machine
## Autonomous Workplace Behaviour, Transitions & Invariants

**Document:** `EMPLOYEE_ACTIVITY_STATE_MACHINE.md`  
**Phase:** Phase F — Office Furniture, Seating & Autonomous Workplace Behaviour  
**Date:** 2026-11-01  
**Status:** Approved Engineering Specification

---

## 1. State Machine Overview

The **Employee Activity State Machine** models the daily operational lifecycle of autonomous employees in the firm. Every state transition is governed by actual business events—such as intake of cybersecurity assessments, task delegation from leads, meeting invitations from Ava, or biological/energy fatigue cycles.

```mermaid
stateDiagram-v2
    [*] --> WAITING_FOR_ASSIGNMENT
    
    WAITING_FOR_ASSIGNMENT --> APPROACHING_WORKSTATION: Task Assigned
    WAITING_FOR_ASSIGNMENT --> HEADING_TO_MEETING: Meeting Scheduled
    WAITING_FOR_ASSIGNMENT --> HEADING_TO_BREAK: Energy Depleted
    
    APPROACHING_WORKSTATION --> SITTING_DOWN: Reached Desk Chair Waypoint
    SITTING_DOWN --> SEATED_WORKING: Seating Transition Complete
    
    state SEATED_WORKING {
        [*] --> TYPING
        TYPING --> READING: Reviewing Docs / Spec
        READING --> THINKING: Formulating Strategy
        THINKING --> USING_LAPTOP: Secondary Telemetry
        USING_LAPTOP --> TYPING: Writing Deliverable
    }
    
    SEATED_WORKING --> STANDING_UP: Meeting Called / Task Done / Break Time
    STANDING_UP --> HEADING_TO_MEETING: Meeting Called
    STANDING_UP --> HEADING_TO_BREAK: Fatigue Threshold Reached
    STANDING_UP --> WAITING_FOR_ASSIGNMENT: All Tasks Completed
    
    HEADING_TO_MEETING --> SITTING_DOWN_MEETING: Reached Conference Chair
    SITTING_DOWN_MEETING --> IN_MEETING: Seated at Conference Table
    IN_MEETING --> STANDING_UP_MEETING: Meeting Concluded
    STANDING_UP_MEETING --> RETURNING_TO_WORKSTATION: Returning to Work
    
    HEADING_TO_BREAK --> ON_BREAK: Reached Tiki Bar / Lounge Sofa
    ON_BREAK --> RETURNING_TO_WORKSTATION: Energy Restored
    
    RETURNING_TO_WORKSTATION --> APPROACHING_WORKSTATION: Approaching Desk
```

---

## 2. Workplace Activity States

| State | Physical Posture | Velocity ($\vec{v}$) | Kinematic Animation | Business Trigger |
|---|---|---|---|---|
| `WAITING_FOR_ASSIGNMENT` | Standing upright by station | $\vec{0}$ | `waiting` (arms folded, shifting weight) | No active tasks or meetings assigned |
| `APPROACHING_WORKSTATION` | Navigating towards desk | $\le 3.2\text{ m/s}$ | `walking` (arms swinging, step sync) | Task assigned or returning from break |
| `SITTING_DOWN` | Lowering onto chair | $\vec{0}$ | `sitting_down` ($0.6\text{s}$ transition) | Arrived at chair approach waypoint |
| `SEATED_WORKING` | Seated at workstation | $\vec{0}$ | `typing`, `using_laptop`, `reading`, `thinking` | Actively processing task initiative |
| `STANDING_UP` | Rising from chair | $\vec{0}$ | `standing_up` ($0.6\text{s}$ transition) | Transitioning to meeting or break |
| `HEADING_TO_MEETING` | Navigating to conference room | $\le 3.2\text{ m/s}$ | `walking` (or `running` if emergency war room) | Meeting called in `MeetingRoom` |
| `IN_MEETING` | Seated at conference table | $\vec{0}$ | `meeting` (attentive posture, tracking speaker) | Meeting active in conference room |
| `HEADING_TO_BREAK` | Navigating to lounge/bar | $\le 2.4\text{ m/s}$ | `walking` (relaxed stride) | Energy vitals drop below threshold |
| `ON_BREAK` | Sitting on sofa / at Tiki Bar | $\vec{0}$ | `coffee_break` (sipping beverage, chilling) | Relaxing at lounge or bar |
| `RETURNING_TO_WORKSTATION` | Walking back to assigned desk | $\le 3.2\text{ m/s}$ | `walking` | Meeting concluded or break finished |

---

## 3. Strict Workplace Invariants

1. **No Seated Movement Invariant:**
   $$\text{isSeated} = \text{true} \implies \|\vec{v}_{\text{ground}}\| = 0 \quad \land \quad \text{AnimationState} \notin \{\text{walking}, \text{running}\}$$
   Under no circumstances may a seated character slide horizontally, play foot-stepping animations, or move their chair across the room while sitting.

2. **No Aimless Wandering Invariant:**
   Characters only move when an authoritative destination waypoint ($\vec{P}_{\text{target}}$) is set by the state machine. Random Brownian wandering is prohibited.

3. **Single Occupant Chair Invariant:**
   $$\forall c \in \text{Chairs}, \quad \text{Occupants}(c) \le 1$$
   No two characters may claim, approach, or occupy the same chair simultaneously.

4. **Phase E Collision & Boundary Invariant:**
   All navigation paths utilize `CollisionManager` and `KinematicCharacterController.steerTowards()`. Characters must smoothly deflect around desks, pillars, and colleagues without clipping through solid furniture.

5. **Chair-Relative Seating Alignment Invariant:**
   Before lowering into the seated posture, the character rotates to match the chair's orientation $\theta_{\text{chair}} \pm 0.05\text{ rad}$, guaranteeing that characters always face the desk or conference table rather than facing backward or sideways.

