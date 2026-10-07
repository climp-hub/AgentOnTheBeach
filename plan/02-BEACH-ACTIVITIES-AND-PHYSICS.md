# 🏖️ Phase 2: Beach Activities & Physical World Agency

## Objective
Enhance the beach world with interactive leisure activities, physical mini-games, dynamic weather transitions, and audio-visual atmosphere to make idle agents feel truly alive and joyful.

---

## 1. Features & Mini-Games

### 2.1 Beach Volleyball Court & Physics Mini-Game
- **Environment**:
  - Sand volleyball court with white boundary tape, wooden posts, and a checkered volleyball net located along the beach dunes.
- **Physics & Gameplay**:
  - Idle agents pair up into 2v2 teams (e.g. Engineering vs. QA).
  - A 3D volleyball with parabolic physics bounces across the net.
  - Agents move toward the ball trajectory and play bump/set/spike animations.
  - Scoreboard tracks points on the beach deck.

### 2.2 Campfire Acoustic Guitar & Jam Session
- **Environment**:
  - Log circle surrounding the beach fire pit.
- **Interactions**:
  - One idle agent holds an acoustic guitar model.
  - Dynamic strumming animation accompanied by gentle synthesized Web Audio guitar chords.
  - Other agents sit on the log benches, clapping or raising beer mugs to the melody.

### 2.3 Interactive Tiki Bar Drink Ordering Menu
- **Drink Menu**:
  - 🍺 **Cold Craft IPA**: Increases creative risk-taking and speeds up ideation.
  - ☕ **Espresso Tonic**: Boosts coding output token speed by 2x.
  - 🥥 **Coconut Mocktail**: Enhances calm, thoughtful QA bug detection.
  - 🍹 **Tropical Sunset Punch**: Sparks humorous cafeteria dialogue in the chat stream.
- **UI & Mechanism**:
  - Users can click on any agent and order them a specific beverage from the Tiki bar menu.
  - Bartender agent pours the drink and hands it to the recipient with a physical prop.

### 2.4 Dynamic Weather & Time-of-Day Engine
- **Lighting States**:
  - ☀️ **Tropical Noon Day**: Bright overhead sun, crisp azure water, high contrast palm shadows.
  - 🌅 **Golden Hour (Default)**: Amber sunset rays, long golden beach shadows, pink horizon.
  - 🌌 **Midnight Tiki Party**: Dark starlit sky, glowing string lights, neon Tiki bar signs, flickering firelight illuminating ocean waves.
- **Tropical Rain Shower**:
  - Toggle warm tropical sunshower with rain particle ripples on the water and soothing rain audio.

---

## 2. Deliverables Checklist
- [x] Cafeteria deck, thatched Tiki bar, beer mugs, beer bottles, coffee mugs, and campfire pit
- [x] Character kinematics: walking arm swing, keyboard typing, and drink sipping
- [x] 3D Volleyball court with ball bounce physics and 2v2 rally loop
- [x] Campfire acoustic guitar prop and strumming animation
- [x] Tiki Bar drink order menu modal with agent personality perks (`POST /api/cafeteria/order`)
- [x] Midnight Tiki party lighting preset with neon glow and starry sky (3-way day/sunset/midnight cycle)

