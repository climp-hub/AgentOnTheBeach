# 🎮 Phase 4: Boss Mode, Spatial Audio & VR Presence

## Objective
Enable the user to step directly into the beach world as the company founder/boss, walking among the agents in first-person, conversing face-to-face via voice/TTS, and experiencing the office in WebXR virtual reality.

---

## 1. Capabilities

### 4.1 First-Person "Walk the Beach as the Boss" Mode
- **Controls**:
  - Press `V` or click **"👤 Walk as Boss"** to toggle from OrbitControls to First-Person mode.
  - Movement: `W`, `A`, `S`, `D` to walk along the boardwalk, across the sand dunes, and into the pavilions.
  - Mouse look with PointerLock controls for smooth 360-degree vision.
  - Jump: `Spacebar`.
- **Proximity Interactions**:
  - Walk up to any employee at their desk or by the Tiki bar.
  - Press `E` to initiate a direct conversation.
  - An interactive dialogue bubble appears with quick prompt suggestions or a microphone button for voice input.

### 4.2 3D Spatial Audio & Agent TTS Voices
- **Spatial Audio Positioning**:
  - Three.js `AudioListener` and `PositionalAudio` nodes attached to each agent and the ocean surf.
  - Ocean waves get louder as you walk closer to the water.
  - Campfire crackles intensify as you approach the fire pit.
  - Office chatter volume drops naturally with distance.
- **Text-to-Speech (TTS) Voices**:
  - Browser Web Speech Synthesis or local Piper/Sherpa TTS.
  - Distinct voices for Ava Stone (executive leadership tone), Devon Vance (enthusiastic engineer), Elena Rostova (deep thoughtful cadence), etc.

### 4.3 WebXR & Virtual Reality Support
- **Full Immersion**:
  - Enable WebXR button for Meta Quest, Apple Vision Pro, or PC VR headsets.
  - Stand right inside the beach pavilion with 6-DOF head and hand controller tracking.
  - Physically point to review boards, high-five agents, or grab a beer mug from the Tiki counter.

---

## 2. Deliverables Checklist
- [x] OrbitControls with 7 preset camera angles (Overview, Manager, Engineering, Research, QA, Standup, Cafeteria)
- [x] Synthesized Web Audio ocean surf sound generator
- [ ] First-person PointerLock WASD controller with boardwalk collision boundaries
- [ ] Proximity-based interaction prompt (`Press E to talk`)
- [ ] 3D Positional Audio attached to ocean, fire pit, and agent avatars
- [ ] Web Speech API / TTS integration for agent spoken dialogue
- [ ] WebXR VR button and stereoscopic camera pipeline

