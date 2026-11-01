# Agent Office on the Beach — Character Controller Specification
## Kinematics, Dynamics & Animation Synchronization

**Document:** `CHARACTER_CONTROLLER_SPECIFICATION.md`  
**Version:** 1.0.0  
**Status:** Approved Specification

---

## 1. Character Physical Properties

| Parameter | First-Person Boss | Autonomous Voxel Agent | Units | Description |
|---|---|---|---|---|
| **Height** | 1.80 | 1.70 | meters | Total character physical height |
| **Capsule Radius** | 0.40 | 0.35 | meters | Horizontal collision radius ($r$) |
| **Eye Height** | 1.55 | 1.45 | meters | Camera / sightline elevation above ground |
| **Walk Speed** | 4.50 | 3.20 | m/s | Standard walking speed |
| **Sprint Speed** | 7.50 | N/A | m/s | First-person sprint speed (Shift held) |
| **Acceleration** | 24.0 | 16.0 | $\text{m/s}^2$ | Rate of speed increase towards target |
| **Ground Friction** | 20.0 | 18.0 | $\text{m/s}^2$ | Braking deceleration when input stops |
| **Gravity** | -18.0 | -18.0 | $\text{m/s}^2$ | Downward gravitational acceleration |
| **Terminal Velocity** | -24.0 | -20.0 | m/s | Maximum downward falling velocity |
| **Step-Up Height** | 0.40 | 0.35 | meters | Max curb / stair height navigable without jump |
| **Slope Limit** | $45^\circ$ | $40^\circ$ | degrees | Max traversable terrain incline |

---

## 2. Mathematical Dynamics & Equations of Motion

### 2.1 Horizontal Velocity Integration
For desired input direction $\vec{d}_{\text{input}}$ (normalized) and target speed $s_{\text{target}}$:
$$\vec{v}_{\text{target}} = \vec{d}_{\text{input}} \cdot s_{\text{target}}$$

When input is active ($\|\vec{d}_{\text{input}}\| > 0$):
$$\vec{v}_{t+\Delta t} = \vec{v}_t + \text{clamp}\left(\vec{v}_{\text{target}} - \vec{v}_t, -a \Delta t, a \Delta t\right)$$

When input is idle ($\vec{d}_{\text{input}} = \vec{0}$):
$$\vec{v}_{t+\Delta t} = \vec{v}_t - \text{min}\left(\|\vec{v}_t\|, d \Delta t\right) \cdot \frac{\vec{v}_t}{\|\vec{v}_t\|}$$

### 2.2 Vertical Kinematics & Ground Snapping
Vertical position and velocity:
$$v_{y, t+\Delta t} = \max\left(v_{\text{term}}, v_{y, t} + g \Delta t\right)$$
$$y_{\text{proposed}} = y_t + v_{y, t+\Delta t} \Delta t$$

Let $y_{\text{ground}} = \text{GroundHeightSolver}(x, z)$:
1. **Grounded State ($y_{\text{proposed}} \le y_{\text{ground}}$):**
   $$y_{t+\Delta t} = y_{\text{ground}}$$
   $$v_{y, t+\Delta t} = 0$$
   $$\text{isGrounded} = \text{true}$$
2. **Airborne State ($y_{\text{proposed}} > y_{\text{ground}}$):**
   $$y_{t+\Delta t} = y_{\text{proposed}}$$
   $$\text{isGrounded} = \text{false}$$
3. **Step-Up Clamping:**
   If $y_{\text{ground}} - y_t \le h_{\text{step}}$, the character smoothly steps up onto the higher elevation:
   $$y_{t+\Delta t} = y_t + \min\left(y_{\text{ground}} - y_t, 12.0 \cdot \Delta t\right)$$

---

## 3. Collision Response & Normal Deflection

When a proposed position $\vec{p}_{\text{proposed}} = \vec{p}_t + \vec{v} \Delta t$ collides with an obstacle bounding box:
1. Identify the nearest contact surface normal $\vec{n}$.
2. Project velocity along the tangent plane:
   $$\vec{v}_{\text{slide}} = \vec{v} - (\vec{v} \cdot \vec{n})\vec{n}$$
3. Test sliding displacement: $\vec{p}_{\text{slide}} = \vec{p}_t + \vec{v}_{\text{slide}} \Delta t$.
4. If $\vec{p}_{\text{slide}}$ is free of collisions, accept $\vec{p}_{t+\Delta t} = \vec{p}_{\text{slide}}$. This produces silky-smooth movement sliding along desk edges, meeting walls, and railings without snagging.

---

## 4. Autonomous Agent Steering & Obstacle Avoidance

For non-boss voxel characters navigating between workstations and meeting rooms:
1. **Target Seeking:** Calculate vector to goal $\vec{v}_{\text{seek}} = \text{normalize}(\vec{p}_{\text{target}} - \vec{p}_{\text{agent}})$.
2. **Whisker Raycasting:** Emit 3 forward sensory whiskers (center $0^\circ$, left $+30^\circ$, right $-30^\circ$ at length $1.8\text{m}$).
   - If center whisker intersects an obstacle, apply lateral steering bias $\vec{F}_{\text{avoid}}$ perpendicular to obstacle normal.
3. **Character Separation:** For all nearby agents within radius $2 \cdot r_{\text{char}}$:
   $$\vec{F}_{\text{repulse}} = \sum_{j \neq i} \frac{\vec{p}_i - \vec{p}_j}{\|\vec{p}_i - \vec{p}_j\|^2}$$
4. **Composite Steering:**
   $$\vec{d}_{\text{effective}} = \text{normalize}\left(\vec{v}_{\text{seek}} + 1.2 \vec{F}_{\text{avoid}} + 0.8 \vec{F}_{\text{repulse}}\right)$$

---

## 5. Animation Synchronization & Zero Foot-Sliding

To completely eliminate the visual artifact of foot sliding:
1. Compute the actual horizontal velocity magnitude:
   $$v_{\text{ground}} = \sqrt{v_x^2 + v_z^2}$$
2. The walking leg swing frequency $\omega_{\text{walk}}$ is dynamically scaled by actual speed:
   $$\omega_{\text{walk}} = \omega_{\text{base}} \cdot \left(\frac{v_{\text{ground}}}{v_{\text{walk, standard}}}\right)$$
   Where $\omega_{\text{base}} = 8.0\text{ rad/s}$.
3. If $v_{\text{ground}} < 0.05\text{ m/s}$, the character transitions immediately to stationary `idle` or seated `typing`/`chilling` state, guaranteeing that characters blocked by obstacles never play walking animations in place.

---

## 6. First-Person Boss Mode Camera Invariants

1. **Camera Position:**
   $$\vec{P}_{\text{camera}} = \left(p_x, p_y + h_{\text{eye}}, p_z\right)$$
2. **Head Clipping Elimination:**
   When entering First-Person Boss Mode, the Boss character's `joints.headPivot.visible` is set to `false`, eliminating internal camera clipping into the avatar's own voxel face. When exiting to third-person, head visibility is automatically restored.
3. **Preset Smoothing:**
   Switching between First-Person mode and isometric camera presets (`Office`, `Overview`, `Mission Control`) triggers a smooth camera tween over 600ms, preserving orientation without visual snapping.

