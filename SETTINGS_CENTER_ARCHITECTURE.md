# Centralized Settings Center — Technical Architecture

**Document Version**: 1.0.0  
**Phase**: UI/UX Modernization & Enterprise Settings Center  
**Date**: November 1, 2026  
**Author**: Antigravity Autonomous Systems Architecture Team  
**Design Influences**: Obsidian Settings Architecture, Google Antigravity Preferences Engine, Linear Minimal Workspace, shadcn/ui Enterprise Conventions  
**Target Application**: Agent Office on the Beach (Autonomous AI Workforce Management Platform)

---

## 1. Architectural Mission & Philosophy

The Centralized Settings Center replaces fragmented ad-hoc configuration modals and overcrowded navbar buttons with a unified, high-density, accessible configuration console.

### Key Principles:
1. **Single Source of Truth**: User interface preferences, workspace defaults, runtime connection settings, agent policies, and diagnostic controls are managed through a unified controller (`SettingsManager`).
2. **Security & State Separation**:
   - **Client Preferences** (Theme, Density, Camera Default, Sound Volume, Local Time Format): Stored locally in browser `localStorage` (`beach_settings_*`), immediately applied without network calls.
   - **Executive & Security Policies** (Approval thresholds, Docker sandbox policies, Admin keys): Strictly require authorization (`requireAdminAuth`, executive grants) and synchronize with backend REST endpoints (`/api/settings`, `/api/connections`, `/api/learning/*`).
   - **Zero Credential Exposure**: Sensitive keys and secrets are never stored in `localStorage` or rendered plaintext in frontend forms.
3. **Obsidian-Inspired Three-Part Layout**:
   - **Left Navigation Rail**: Filterable search bar, categorized section list with collapsible groups and active state tracking.
   - **Main Configuration Canvas**: Title, breadcrumbs, contextual description, categorized control cards, and explicit Save/Reset actions.
   - **Contextual Inspector Rail**: Real-time service health pills, validation warnings, operational impact explanations, and documentation tips.
4. **Resilient Reactive Binding**: Changing a setting (e.g. ambient ocean volume or camera default) dispatches a decoupled custom DOM event (`beach:setting_changed`) that subscribers (e.g. `SimulationClock`, `EnvironmentManager`, `audioCtx`) consume without direct coupling.

---

## 2. Component Structure & Information Flow

```mermaid
flowchart TD
    subgraph User Interaction
        KB["Keyboard Shortcut (Cmd+, / Ctrl+,)"]
        TopNav["Top Navigation Settings Button"]
        CP["Command Palette (Cmd+K / Ctrl+K)"]
    end

    KB --> SM["SettingsManager.open()"]
    TopNav --> SM
    CP --> SM

    subgraph Settings Center Shell
        SM --> Modal["#settings-center-modal"]
        Modal --> Sidebar["Left Rail: Search & 12 Categories"]
        Modal --> Canvas["Main Canvas: Active Form Controls"]
        Modal --> ContextRail["Right Rail: Live Status & Context"]
    end

    subgraph State & Persistence
        Canvas --> FormChange["User Modifies Control"]
        FormChange --> DirtyState["Mark Unsaved Changes (*)"]
        DirtyState --> SaveAction["Click Save Changes"]
        SaveAction --> LocalStore["localStorage (Client Prefs)"]
        SaveAction --> ServerAPI["REST API (Platform / Auth)"]
        SaveAction --> EventBus["DOM Event (beach:setting_changed)"]
    end

    subgraph Active Subsystems
        EventBus --> ThemeEng["Theme & Density Engine"]
        EventBus --> AudioEng["Web Audio Ocean Synthesizer"]
        EventBus --> CameraEng["Three.js Camera Controller"]
        EventBus --> ClockEng["SimulationClock HUD"]
    end
```

---

## 3. Storage & Persistence Schema

### 3.1 Local Storage Schema (`localStorage`)
All client-side preferences use the prefix `beach_settings_`:
- `beach_settings_general`:
  ```json
  {
    "language": "en",
    "timezone": "Asia/Kolkata",
    "timeFormat": "12h",
    "autoRefreshIntervalSec": 10,
    "desktopNotifications": false,
    "soundAlerts": true
  }
  ```
- `beach_settings_appearance`:
  ```json
  {
    "theme": "dark",
    "accentColor": "sky",
    "density": "normal",
    "fontScale": "medium",
    "motionReduced": false
  }
  ```
- `beach_settings_workspace`:
  ```json
  {
    "defaultCameraPreset": "office",
    "ambientAudioVolume": 0.18,
    "ambientAudioAutoPlay": false,
    "shadowsEnabled": true,
    "fpsCap": 60,
    "drawerMemory": true
  }
  ```
- `beach_settings_voice`:
  ```json
  {
    "sttProvider": "browser_native",
    "autoListen": false,
    "pushToTalkKey": "Space",
    "ttsEnabled": true,
    "ttsRate": 1.0
  }
  ```

### 3.2 Server-Side Configuration Endpoints
Server-side policies synchronize with existing backend services:
- `GET /api/connections` & `POST /api/connections/:id/*`: AI Provider Account Connection Center.
- `GET /api/budget` & `POST /api/budget`: Monthly spend policies and model routing rules.
- `GET /api/learning/status` & `POST /api/learning/sweep`: Continuous learning engine lifecycle.
- `GET /api/status`: System health, agent counts, task statistics.

---

## 4. Security & Governance Invariants

1. **Administrative Authorization Boundary**:
   Modifying executive parameters (such as enabling active pentesting, overriding spending limits, or updating container execution policies) requires admin authentication (`x-admin-key` header).
2. **Fail-Closed Secret Sanitization**:
   API keys submitted in the AI Providers settings are vaulted via `CredentialVault` (AES-256-GCM) on the server; the frontend only receives masked keys (e.g. `sk-...7d9a`) and verification timestamps.
3. **Graceful Fallback & Offline Resilience**:
   If the backend server is unreachable or offline, the Settings Center continues to function for client preferences and truthfully displays service degradation warnings in the contextual rail.
4. **Three.js Scene Immunity**:
   The Settings Center renders inside an accessible glass overlay with `z-index: 110`. Opening or closing the Settings Center does not mutate scene meshes, reset camera coordinates, or alter voxel agent animation states.

