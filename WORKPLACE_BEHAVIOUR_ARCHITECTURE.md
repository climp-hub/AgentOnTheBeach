# Agent Office on the Beach — Workplace Behaviour Architecture
## Modular Furniture, Seating Mechanics & Autonomous Employee Systems

**Document:** `WORKPLACE_BEHAVIOUR_ARCHITECTURE.md`  
**Phase:** Phase F — Office Furniture, Seating & Autonomous Workplace Behaviour  
**Date:** 2026-11-01  
**Status:** Architecture Specification

---

## 1. Executive Summary & Vision

The objective of Phase F is to transform **Agent Office on the Beach** from an open 3D space with wandering characters into an authentic, functioning virtual workplace. Employees in an engineering and cybersecurity organization do not aimlessly wander; they report to dedicated physical workstations, sit in ergonomic office chairs, collaborate in conference rooms, take intentional breaks at coffee stations and lounge sofas, and transition between purposeful workplace activities driven by actual business tasks and meetings.

This architecture decouples workplace entities into cohesive subsystems built directly atop the Phase E physics simulation (`CollisionManager`, `GroundDetector`, `EnvironmentBoundaryManager`, `KinematicCharacterController`).

```mermaid
graph TD
    subgraph Workplace Domain [src/workplace/]
        MFF[ModularFurnitureFactory<br/>13 Voxel Components] --> WM[WorkstationManager<br/>1:1 Assignment & Zones]
        WM --> SM[SeatingManager<br/>Chair Transforms & Alignment]
        SM --> WASM[WorkplaceActivityStateMachine<br/>Task-Driven Employee Lifecycle]
        WASM --> MCS[MeetingCoordinationService<br/>Room Reservation & Routing]
    end

    subgraph Physics Integration [src/physics/]
        WM --> CM[CollisionManager<br/>SpatialHashGrid & Obstacles]
        SM --> KCC[KinematicCharacterController<br/>Approach Waypoints & Clamping]
        KCC --> GD[GroundDetector<br/>Elevation & Step-Climbing]
    end

    subgraph Animation & Presentation [src/character/ & 3D Scene]
        WASM --> CASM[CharacterAnimationStateMachine<br/>14 Workplace Animation States]
        CASM --> VC[VoxelCharacter 3D Meshes]
        WM --> HUD[Employee Inspector Modal<br/>Status, Station ID, Zone, Activity]
    end
```

---

## 2. Architectural Pillars

### 2.1 1:1 Workstation Allocation Invariant
Every employee in the organization is assigned a unique, dedicated workstation ($WS_i$).
$$\forall e_1, e_2 \in \text{Employees}, \quad e_1 \neq e_2 \implies \text{Workstation}(e_1) \neq \text{Workstation}(e_2)$$
Each workstation comprises:
1. **Desk Entity:** Static timber/carbon desk surface, legs, and privacy divider.
2. **Ergonomic Chair:** Seating target with approach vector $\vec{p}_{\text{approach}}$, seating transform $\vec{p}_{\text{seat}}$, and facing angle $\theta_{\text{chair}}$.
3. **Computer Hardware:** Dual monitors or ultra-wide curved screen, keyboard, optical mouse, and optional developer laptop.
4. **Personal Accessories:** Department-accented ceramic coffee mug, pen caddy, and holographic task terminal billboard.

### 2.2 Chair-Relative Seating Transformation
A common defect in 3D office simulations is "lowering" the character into a desk, resulting in feet clipping through the floor, torso penetrating the tabletop, or knees floating in the air. 
Phase F establishes a formal, chair-relative seating transform:
$$\vec{P}_{\text{seated}} = \vec{P}_{\text{chair}} + \vec{O}_{\text{seat}}$$
$$\vec{O}_{\text{seat}} = \left(0, h_{\text{cushion}}, z_{\text{offset}}\right)$$
$$\text{Yaw}_{\text{character}} = \text{Yaw}_{\text{chair}}$$

When an employee transitions to seated:
1. **Approach Phase:** Character navigates to $\vec{P}_{\text{approach}} = \vec{P}_{\text{chair}} + 0.6 \cdot (\sin \theta, 0, \cos \theta)$.
2. **Alignment Phase:** Character rotates smoothly to match chair orientation $\theta_{\text{chair}}$.
3. **Transition Phase:** Character plays `sitting_down` animation while interpolating pelvis height from standing ($0.85\text{m}$) to cushion height ($0.52\text{m}$).
4. **Seated Phase:** Character is locked to the chair transform; horizontal velocity $\vec{v}_{\text{ground}} = \vec{0}$; walking animations are strictly prohibited.
5. **Work Kinematics:** Joint rotations play seated typing, laptop usage, reading documentation, or deep thinking.

### 2.3 Task-Driven Purposeful Navigation
Wandering without purpose is eliminated. Every spatial movement is triggered by a state change in:
- An assigned initiative or task on the `TaskBoard`.
- A calendar meeting called in `MeetingRoom`.
- A scheduled fatigue break managed by `WorkdayScheduler`.
- Boss interaction via First-Person mode or Command Center dispatch.

---

## 3. Modular Subsystem Design

### 3.1 `ModularFurnitureFactory`
A procedural voxel generator adhering strictly to the existing aesthetic:
- **Geometry:** Clean box primitives with crisp bevels and micro-chamfers matching voxel characters.
- **Materials:** `MeshStandardMaterial` palette: teak wood (`0x824b27`), matte slate carbon (`0x1e293b`), anodized aluminum (`0x334155`), glowing cyan/amber holograms (`0x38bdf8`, `0xf59e0b`), and comfortable fabric cushions (`0x475569`).
- **Colliders:** Automated bounding box extraction feeding directly into `CollisionManager`.

### 3.2 `WorkstationManager`
Maintains the firm's physical layout across 4 primary department wings:
1. **Security Operations Red-Team Enclave (South Deck):** Tactical dual-monitor stations with hardware network analyzers.
2. **Engineering & Automation Lab (West Wing):** Quad workstations with code monitors and docking laptops.
3. **Threat Intelligence & Research Pier (East Wing):** Open-air research desks overlooking the ocean.
4. **Executive & Governance Suite (North Central):** Manager Ava's command desk and Boss reception area.

### 3.3 `SeatingManager`
Tracks chair vacancy and occupancy state:
- Prevents two agents from targeting or sitting in the same chair simultaneously.
- Handles collision filtering: while an employee sits in their assigned chair, their collision hull does not deflect against the chair cushion.

### 3.4 `WorkplaceActivityStateMachine`
Governs each employee through 10 distinct operational phases:
1. `WAITING_FOR_ASSIGNMENT`
2. `APPROACHING_WORKSTATION`
3. `SITTING_DOWN`
4. `SEATED_WORKING` (`TYPING`, `USING_LAPTOP`, `READING`, `THINKING`)
5. `STANDING_UP`
6. `HEADING_TO_MEETING`
7. `IN_MEETING`
8. `HEADING_TO_BREAK`
9. `ON_BREAK` (`COFFEE_BREAK`, `LOUNGE_REST`)
10. `RETURNING_TO_WORKSTATION`

### 3.5 `MeetingCoordinationService`
Orchestrates physical meeting attendance across the 6 3D conference rooms:
1. Executive Boardroom (`room-exec`)
2. Manager 1-on-1 Room (`room-1on1`)
3. Security War Room (`room-security`)
4. Engineering Meeting Room (`room-eng`)
5. Research & Strategy Lab (`room-research`)
6. Premium Review Room (`room-premium-review`)

Participants navigate from their desks to the designated conference room, occupy available chairs, face the conference table or speaker, participate in active dialogue, and return to their assigned workstations upon meeting conclusion.

