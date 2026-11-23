# CAMPUS SPATIAL SPECIFICATION
**Project SELF — Autonomous Technology Organization**\
**Document ID:** SPEC-CAMPUS-SPATIAL-20261112\
**Author:** Mason Vance (`arch-mason`), Lead Environment Architect\
**Reviewer:** Talia Ramos (`qa-talia`), Lead Environment QA\
**Status:** Approved & Implemented\

---

## 1. Coordinate Frame & Datum

The Agent on the Beach 3D campus operates on a right-handed Cartesian coordinate system:
- **+X:** East (towards Research Wing and Coastal Loungers)
- **-X:** West (towards Engineering Bay and IT Operations)
- **+Z:** South (towards Campfire, Boardwalk Pier, and Ocean)
- **-Z:** North (towards Oceanview Collaboration Pavilion and Horizon)
- **+Y:** Elevation above sea level (Water surface: `y=0.0`, Beach sand: `y=2.0`, Central Deck: `y=2.4`, Workstation platforms: `y=2.8`)
- **Datum Origin `(0.0, 2.4, 0.0)`:** Center of the Central Wooden Deck.

---

## 2. Campus Zoning & Boundary Matrix

| Zone ID | Zone Name | X Range (m) | Z Range (m) | Floor Elevation | Purpose | Max Capacity | Status |
| :--- | :--- | :---: | :---: | :---: | :--- | :---: | :---: |
| **Zone Core** | Central Deck Hub | `[-16.0, 16.0]` | `[-12.0, 12.0]` | `y = 2.8` | Executive command, central thoroughfare, task board | 10 | Integrated |
| **Zone A** | Engineering & Spatial Reconstruction Bay | `[-28.0, -16.0]` | `[4.0, 16.0]` | `y = 2.8` | 3D environment reconstruction, architecture, physics | 4 | Reconstructed |
| **Zone B** | IT & Cloud Operations Centre | `[-28.0, -18.0]` | `[-10.0, 0.0]` | `y = 2.8` | DevOps, Colab compute coordination | 2 | Original |
| **Zone C** | Research & Threat Intelligence Lab | `[23.5, 35.5]` | `[-20.0, -8.0]` | `y = 2.8` | CVE tracking, zero-day research, threat modeling; research lounge | 4 | Reconstructed (2026-11-23: moved east off the Executive Boardroom terrace `x [13, 23]`; see `public/legacy/research-lab.js`) |
| **Zone D** | Quality Assurance & Security Centre | `[-12.0, 12.0]` | `[14.0, 26.0]` | `y = 2.5` | Security audits, fuzz testing, independent QA | 3 | Original |
| **Zone E** | The Grand Collaboration Pavilion | `[-10.0, 10.0]` | `[-24.0, -14.0]` | `y = 2.8` | All-hands strategy, cross-functional summits, incident review | 10 | Reconstructed |
| **Zone MC** | Mission Control Operational Complex | `[-12.0, 12.0]` | `[-24.0, -6.0]` | `y = 2.8` | Subsystem monitoring, command wall, 5 dual consoles | 10 | Reconstructed |

---

## 3. Detailed Spatial Specification: Zone A (Engineering Bay)

### 3.1. Architectural Layout & Boundaries
- **Footprint:** `12.0m x 12.0m` (144.0 m²).
- **Floor Deck:** High-density teakwood composite deck with waterproof satin polyurethane finish.
- **Support Stilts:** 4 heavy-duty reinforced ironwood stilts anchored into the coral shelf at `(-27, 5)`, `(-17, 5)`, `(-27, 15)`, `(-17, 15)`.
- **Perimeter Balustrades:** 1.1m tempered structural glass barriers along the West, North, and South perimeters.
- **Walkway Ingress:** Seamless 2.0m-wide teak boardwalk connection to Central Deck at `x: [-18.0, -16.0], z: [7.0, 9.0]`.

### 3.2. Workstation Spatial Coordinates & Orientations

```
  North Glass Balustrade (z = 4.0)
  +-------------------------------------------------------+
  |  [Tool Rack]                                          |
  |  (-26.5, 5.5)                                         |
  |                                                       |
  |   +-------------------+       +-------------------+   |
  |   | ws-arch-mason     |       | ws-spatial-orion  |   |
  |   | (-24.0, 2.8, 6.5) |       | (-19.0, 2.8, 6.5) |   |
  |   | rotY: 0.1 rad     |       | rotY: -0.1 rad    |   |
  |   +-------------------+       +-------------------+   |
  |             \                           /             |
  |              \    [Spinal Corridor]    /              |
  |               \      (width: 2.2m)    /               |
  |                +---------------------+                |  ===> East Walkway
W |                | Holographic Table   |                |  ===> to Central Deck
e |                | (-21.5, 2.8, 9.0)   |                |  ===> (z: 7.0 - 9.0)
s |                +---------------------+                |
t |               /                       \               |
  |              /                         \              |
  |   +-------------------+       +-------------------+   |
  |   | ws-recon-kai      |       | ws-qa-talia       |   |
  |   | (-24.0, 2.8, 11.5)|       | (-19.0, 2.8, 11.5)|   |
  |   | rotY: 0.1 rad     |       | rotY: -0.1 rad    |   |
  |   +-------------------+       +-------------------+   |
  |                                                       |
  |  [Server Tower]                                       |
  |  (-26.5, 14.5)                                        |
  +-------------------------------------------------------+
  South Glass Balustrade (z = 16.0)
```

### 3.3. Ergonomic Invariants
1. **Workstation Clearance:** Minimum 5.0m cross-aisle clearance between opposing desks.
2. **Pedestrian Thoroughfare:** Central spinal aisle maintains 2.2m unencumbered width.
3. **Chair Travel:** Chair offset is exactly 0.8m behind each desk, with approach waypoints positioned 1.45m behind.
4. **Collision Envelopes:** AABB bounds extend 0.2m beyond visible geometry to prevent any visual clipping.

---

## 4. Cross-Zone Thoroughfares & Pedestrian Corridors

The integrated campus features 4 primary unobstructed walkways connecting all zones with a minimum clear pedestrian width $\ge 2.0\text{m}$:

| Corridor ID | Name | From Zone | To Zone | Spatial Bounds (X, Z) | Measured Width | Clearance Standard | Surface Material |
| :--- | :--- | :--- | :--- | :---: | :---: | :---: | :--- |
| `corr-integ-zone-a-to-deck` | Zone A Connector Walkway | Zone A (Eng Bay) | Central Deck West | `x: [-18, -16], z: [7, 9]` | 2.0m | $\ge 2.0\text{m}$ (PASS) | Teak Planking & Border |
| `corr-integ-central-deck-spinal`| East-West Spinal Thoroughfare | Central Deck West | Central Deck Core | `x: [-16, 0], z: [-1, 1]` | 2.0m | $\ge 2.0\text{m}$ (PASS) | Teak Decking |
| `corr-integ-deck-to-mission-control`| North Command Approach | Central Deck Core | Mission Control Forecourt | `x: [-3, 3], z: [-9, -6]` | 6.0m | $\ge 2.0\text{m}$ (PASS) | Inlaid LED Promenade |
| `corr-integ-mc-to-collab-pavilion`| Mission Control to Zone E | Command Forecourt | Zone E Collab Deck | `x: [-2.5, 2.5], z: [-14, -12]` | 5.0m | $\ge 2.0\text{m}$ (PASS) | Covered Boardwalk |

---

## 5. Directional Wayfinding Pylons & Ground Guide Illumination

Two structural wayfinding pylons are positioned at key decision junctions to orient personnel across the 4 campus zones:

### 5.1. Pylon Directory

1. **Wayfinding Pylon 1 — Central Deck West Junction (`pylon-deck-west`):**
   - **Coordinates:** `(-15.0, 2.8, 8.0)`
   - **Illumination:** Cyan LED trim (`#06b6d4`)
   - **Signboards:**
     - `⬅ WEST (7.0m): Zone A — Engineering & Spatial Reconstruction Bay`
     - `➡ EAST (15.0m): Central Deck Core & Executive Hub`
     - `↗ NORTHEAST (21.0m): Mission Control Operational Complex`
   - **Collision Obstacle:** `minX: -15.4, maxX: -14.6, minZ: 7.6, maxZ: 8.4`

2. **Wayfinding Pylon 2 — Central Deck North Junction (`pylon-deck-north`):**
   - **Coordinates:** `(0.0, 2.8, -6.5)`
   - **Illumination:** Blue/Cyan LED trim (`#0284c7`)
   - **Signboards:**
     - `⬆ NORTH (3.9m): Mission Control Forecourt & Operations Wall`
     - `⬆ NORTH (12.5m): Zone E — Grand Collaboration Pavilion`
     - `⬇ SOUTH (6.5m): Central Deck Core & Main Beach Lounge`
     - `⬅ SOUTHWEST (27.0m): Zone A — Engineering Bay`
   - **Collision Obstacle:** `minX: -0.4, maxX: 0.4, minZ: -6.9, maxZ: -6.1`

### 5.2. Ground Guide Illumination Rails
- Inlaid surface light bars at $y = 2.81\text{m}$ provide continuous guidance along transition walkways:
  - Cyan Guide Path (`#06b6d4`): Zone A Walkway exit to Central Deck Hub.
  - Deep Blue Guide Path (`#0284c7`): Central Deck Hub to Mission Control Approach.
  - Sky Blue Guide Path (`#38bdf8`): Mission Control to Zone E Collaboration Pavilion.

---

## 6. Deterministic Employee Spatial Intelligence Matrix

Physical avatar behavior is deterministically coupled to authoritative organizational states:

```
  +-----------------------------------------------------------------------------------+
  |                                TASKBOARD / SCHEDULER                              |
  +-----------------------------------------------------------------------------------+
                                            |
                                            v
  +-----------------------------------------------------------------------------------+
  | ORGANIZATIONAL STATE: [ available | assigned | working | blocked | reviewing ]    |
  +-----------------------------------------------------------------------------------+
                                            |
                  +-------------------------+-------------------------+
                  | (Deterministic State Transition Engine)            |
                  v                                                   v
  +-------------------------------+                 +-------------------------------+
  | PHYSICAL STATE:               |                 | SPATIAL TELEMETRY:            |
  | - seated (assigned desk/chair)|                 | - assignedWorkstationId       |
  | - walking (smooth waypoint)   |                 | - activeTaskId                |
  | - meeting (conference seat)   |                 | - movementProgress (0.0..1.0) |
  | - standing (alert/discussion) |                 | - obstacleCollisionAvoidance  |
  | - idle (relaxing lounge)      |                 | - coOccupancyPrevention       |
  +-------------------------------+                 +-------------------------------+
```

### 6.1. Kinematics Invariants
- **Maximum Walk Velocity:** $2.2\text{ m/s}$ (bounded per frame: at most $0.22\text{m}$ per tick).
- **Collision Avoidance Radius:** $0.4\text{m}$ per character bounding cylinder.
- **Seat Clearance:** Minimum $0.8\text{m}$ between adjacent meeting room chairs.
- **Supervisor Recovery:** On service restart, stale intermediate walking positions are reconciled with active task contracts from the TaskBoard.
