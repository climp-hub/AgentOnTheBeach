# Agent Office on the Beach — Furniture & Workstation Specification
## Physical Dimensions, Materials, Colliders & Modular Voxel Components

**Document:** `FURNITURE_AND_WORKSTATION_SPECIFICATION.md`  
**Phase:** Phase F — Office Furniture, Seating & Autonomous Workplace Behaviour  
**Date:** 2026-11-01  
**Status:** Approved Engineering Specification

---

## 1. Modular Furniture Component Catalog

All furniture components are procedurally built from voxel box primitives, sharing material parameters with the existing Three.js beach office to guarantee 100% stylistic cohesion.

### 1.1 Standard Office Desk
- **Dimensions:** Width $2.40\text{m}$, Height $0.75\text{m}$, Depth $1.20\text{m}$.
- **Composition:**
  - Tabletop: Box $(2.40 \times 0.08 \times 1.20)$ in dark slate composite (`0x1e293b`, roughness: 0.4).
  - Steel Legs: 4 cylinders $(r = 0.04\text{m}, h = 0.71\text{m})$ in anodized dark iron (`0x0f172a`, metalness: 0.8).
  - Cable Spine & Privacy Modesty Panel: Box $(2.00 \times 0.35 \times 0.03)$ in charcoal fabric (`0x334155`).
- **Static Collider:** Box bounds $X \in [-1.20, 1.20], Y \in [0.0, 0.75], Z \in [-0.60, 0.60]$.

### 1.2 Ergonomic Office Chair
- **Dimensions:** Width $0.65\text{m}$, Height $1.05\text{m}$, Depth $0.65\text{m}$.
- **Composition:**
  - 5-Star Caster Base: 5 radial spokes $(r=0.03\text{m}, l=0.30\text{m})$ with wheels in black nylon (`0x0a0f1d`).
  - Pneumatic Piston: Cylinder $(r=0.04\text{m}, h=0.42\text{m})$ in chrome (`0x94a3b8`, metalness: 0.9).
  - Contoured Seat Cushion: Box $(0.52 \times 0.08 \times 0.48)$ in breathable mesh (`0x3b82f6`, roughness: 0.8) at height $Y = 0.46\text{m}$.
  - Lumbar Backrest: Box $(0.48 \times 0.55 \times 0.06)$ inclined $8^\circ$ back.
  - 3D Adjustable Armrests: 2 L-shaped pads $(0.22 \times 0.04 \times 0.08)$ at height $Y = 0.68\text{m}$.
- **Seating Transform:** Seat cushion center at $(0, 0.48, 0)$; character facing angle matches chair rotation.

### 1.3 Computer Monitor
- **Dimensions:** Width $0.90\text{m}$, Height $0.55\text{m}$, Depth $0.15\text{m}$ (34-inch ultra-wide curved equivalent).
- **Composition:**
  - Base & Stand: Die-cast aluminum base $(0.24 \times 0.02 \times 0.20)$ with articulated arm $(h=0.35\text{m})$.
  - Bezel & Panel: Ultra-thin bezel $(0.90 \times 0.48 \times 0.03)$ in obsidian matte (`0x0f172a`).
  - Screen Surface: Emissive material with glowing cybersecurity IDE / telemetry texture (`0x38bdf8`, emissiveIntensity: 0.6).

### 1.4 Keyboard & Mouse
- **Keyboard:** Low-profile mechanical keyboard $(0.44 \times 0.02 \times 0.14)$ with RGB backlighting strip (`0x10b981`).
- **Mouse:** Ergonomic optical mouse $(0.07 \times 0.035 \times 0.12)$ on stitched neoprene desk mat $(0.80 \times 0.005 \times 0.35)$.

### 1.5 Developer Laptop
- **Dimensions (Open):** Width $0.34\text{m}$, Depth $0.24\text{m}$, Height $0.22\text{m}$ (16-inch workstation laptop).
- **Composition:**
  - Unibody Aluminum Base: Box $(0.34 \times 0.015 \times 0.24)$ in space gray (`0x475569`, metalness: 0.7).
  - Display Lid: Box $(0.34 \times 0.22 \times 0.01)$ tilted open at $110^\circ$ angle with emissive terminal display.

### 1.6 Conference Table
- **Dimensions:** Width $4.80\text{m}$, Height $0.76\text{m}$, Depth $1.80\text{m}$.
- **Composition:** Solid teak boardroom table with rounded bevel edges, central cable grommets, and conference speaker pucks.
- **Static Collider:** Box bounds $X \in [-2.40, 2.40], Y \in [0.0, 0.76], Z \in [-0.90, 0.90]$.

### 1.7 Meeting Chairs
- **Dimensions:** Width $0.58\text{m}$, Height $0.92\text{m}$, Depth $0.56\text{m}$.
- **Composition:** Cantilevered sled-base executive chairs in padded dark leather (`0x1e293b`) with brushed steel frame.

### 1.8 Reception Desk
- **Dimensions:** Width $3.20\text{m}$, Height $1.15\text{m}$, Depth $1.40\text{m}$.
- **Composition:** L-shaped counter with lower ADA check-in ledge ($0.75\text{m}$) and raised executive privacy facade ($1.15\text{m}$) with backlit company logo.

### 1.9 Bookshelves
- **Dimensions:** Width $1.60\text{m}$, Height $2.10\text{m}$, Depth $0.45\text{m}$.
- **Composition:** 5-tier open shelving unit housing cybersecurity reference manuals, threat intelligence dossiers, and indoor tropical plants.
- **Static Collider:** Box bounds $X \in [-0.80, 0.80], Y \in [0.0, 2.10], Z \in [-0.225, 0.225]$.

### 1.10 Storage Cabinets
- **Dimensions:** Width $1.20\text{m}$, Height $0.90\text{m}$, Depth $0.50\text{m}$.
- **Composition:** 2-door credenza with aluminum recessed pulls and locking mechanism for secure evidence storage.

### 1.11 Lounge Sofas
- **Dimensions:** Width $2.20\text{m}$, Height $0.78\text{m}$, Depth $0.95\text{m}$ (3-seater lounge sofa).
- **Composition:** Deep-seat modular sofa with weather-resistant sunbrella fabric (`0x0284c7`, sky blue) and solid teak feet.
- **Seating Capacity:** 3 designated seating positions at $X = -0.65\text{m}, 0.0\text{m}, 0.65\text{m}$.

### 1.12 Coffee Tables
- **Dimensions:** Width $1.20\text{m}$, Height $0.42\text{m}$, Depth $0.65\text{m}$.
- **Composition:** Low teak table with tempered smoked glass top, holding coffee mugs, carafes, and technical periodicals.

### 1.13 Magnetic Glass Whiteboards
- **Dimensions:** Width $2.40\text{m}$, Height $1.60\text{m}$, Depth $0.08\text{m}$.
- **Composition:** Floor-standing mobile whiteboard on lockable casters with dry-erase architecture diagrams and threat models.

---

## 2. Workstation Specification Schema

```typescript
export interface WorkstationDef {
  id: string;               // e.g. "ws-dev-devon"
  department: string;       // e.g. "Engineering & Automation"
  zone: string;             // e.g. "West Wing Systems Lab"
  deskPosition: THREE.Vector3;
  deskRotation: number;     // Yaw in radians
  chairPosition: THREE.Vector3;
  chairRotation: number;
  monitorPosition: THREE.Vector3;
  assignedEmployeeId?: string;
  hardwareType: 'dual_monitor' | 'ultrawide' | 'laptop_dock' | 'executive';
}
```

---

## 3. Physical Placement & Zone Layout

| Station ID | Assigned Employee | Department | Desk Position (X, Y, Z) | Facing / Yaw | Zone Description |
|---|---|---|---|---|---|
| `ws-mgr-ava` | Ava Stone (`mgr-ava`) | Executive | $(0.0, 2.8, -6.0)$ | $0.0\text{ rad}$ ($0^\circ$) | Executive Command Desk |
| `ws-lead-alex` | Alex Chen (`lead-alex`) | Engineering | $(-10.0, 2.8, -6.0)$ | $0.3\text{ rad}$ ($17^\circ$) | Systems Lead Station |
| `ws-dev-devon` | Devon Vance (`dev-devon`) | Engineering | $(-10.0, 2.8, 0.0)$ | $0.1\text{ rad}$ ($6^\circ$) | Software Dev Workstation |
| `ws-ops-mira` | Mira Patel (`ops-mira`) | IT Operations | $(-10.0, 2.8, 6.0)$ | $-0.2\text{ rad}$ ($-11^\circ$) | Infrastructure & Cloud Station |
| `ws-lead-elena` | Dr. Elena Rostova (`lead-elena`) | Research | $(10.0, 2.8, -6.0)$ | $-0.3\text{ rad}$ ($-17^\circ$) | Threat Intel Lead Station |
| `ws-res-leo` | Leo Sterling (`res-leo`) | Research | $(10.0, 2.8, 0.0)$ | $-0.1\text{ rad}$ ($-6^\circ$) | Security Research Workstation |
| `ws-res-zara` | Zara Bloom (`res-zara`) | Research | $(10.0, 2.8, 6.0)$ | $0.2\text{ rad}$ ($11^\circ$) | Vulnerability Analyst Station |
| `ws-lead-marcus` | Marcus Vance (`lead-marcus`) | Security Operations | $(-4.0, 2.8, 4.0)$ | $\pi\text{ rad}$ ($180^\circ$) | SecOps Team Lead Station |
| `ws-qa-chloe` | Chloe Bennett (`qa-chloe`) | Security Operations | $(4.0, 2.8, 4.0)$ | $\pi\text{ rad}$ ($180^\circ$) | QA & Verification Station |

