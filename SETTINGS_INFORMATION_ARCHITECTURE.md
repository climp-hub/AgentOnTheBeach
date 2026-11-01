# Settings Center — Information Architecture & Category Taxonomy

**Document Version**: 1.0.0  
**Phase**: UI/UX Modernization & Enterprise Settings Center  
**Date**: November 1, 2026  
**Target Application**: Agent Office on the Beach (Autonomous AI Workforce Management Platform)

---

## 1. Category Taxonomy & Structure

The Centralized Settings Center organizes configuration into 12 discrete categories grouped into 3 operational domains:

```
├── Preferences
│   ├── 1. General
│   ├── 2. Appearance
│   └── 3. Workspace
├── AI & Workforce Operations
│   ├── 4. AI Providers
│   ├── 5. Model Routing
│   ├── 6. Agents & Workforce
│   └── 7. Voice Interface
└── Platform & Governance
    ├── 8. Security & Auth
    ├── 9. Integrations Hub
    ├── 10. Memory & Learning
    ├── 11. Usage & Budgets
    └── 12. Developer & Diagnostics
```

---

## 2. Detailed Category Specifications

### Category 1: General
- **Icon**: `Settings`
- **Description**: Core system localization, time display, notification policies, and refresh cadence.
- **Fields**:
  - `language`: Select (`English (US) [Default]`, `Japanese`, `German`, `Spanish`). Default: `en`.
  - `timezone`: Select (`Asia/Kolkata (IST) [Autonomous Office Standard]`, `UTC`, `America/New_York (EST)`, `America/Los_Angeles (PST)`). Default: `Asia/Kolkata`.
  - `timeFormat`: Radio (`12-hour (09:00 AM)`, `24-hour (09:00)`). Default: `12h`.
  - `autoRefreshIntervalSec`: Number slider (`5s`, `10s`, `30s`, `60s`). Default: `10s`.
  - `desktopNotifications`: Toggle. Enables browser HTML5 notification API for task completions and blockers. Default: `false`.
  - `soundAlerts`: Toggle. Plays subtle audio chimes for approvals and emergency alerts. Default: `true`.

### Category 2: Appearance
- **Icon**: `Palette`
- **Description**: Visual styling, dark/light theme tokens, accent highlights, density, and typography scaling.
- **Fields**:
  - `theme`: Radio card (`Dark [Enterprise Standard]`, `Light [High Contrast]`, `System Synchronized`). Default: `dark`.
  - `accentColor`: Color pills (`Sky Blue [Default]`, `Emerald Green`, `Amber Gold`, `Indigo Purple`, `Rose Red`).
  - `interfaceDensity`: Radio (`Compact [High Density]`, `Normal [Balanced]`, `Spacious [Comfortable]`). Default: `normal`.
  - `fontScale`: Select (`Small (11px base)`, `Medium (13px base) [Default]`, `Large (15px base)`).
  - `reduceMotion`: Toggle. Disables non-essential 3D particle animations and UI sliding transitions. Default: `false`.

### Category 3: Workspace
- **Icon**: `Layout`
- **Description**: 3D beach environment parameters, default camera angles, Web Audio settings, and drawer persistence.
- **Fields**:
  - `defaultCameraPreset`: Select (`Closer Office View (22, 16, 26) [Default]`, `Full Island Overview (40, 28, 48)`, `Mission Control (0, 5.2, -3.2)`, `Manager Pavilion (0, 6, 4)`).
  - `ambientAudioVolume`: Slider (`0%` to `100%`). Controls procedural pink-noise ocean wave generator. Default: `18%`.
  - `ambientAudioAutoPlay`: Toggle. Automatically activates ambient audio on application launch. Default: `false`.
  - `shadowsEnabled`: Toggle. Enables real-time Three.js directional light shadows on the beach deck. Default: `true`.
  - `fpsCap`: Radio (`30 FPS (Power Saver)`, `60 FPS (Smooth) [Default]`, `Unlocked`).
  - `drawerMemory`: Toggle. Persists open/closed state of Personnel and Telemetry drawers across browser reloads. Default: `true`.

### Category 4: AI Providers
- **Icon**: `Cpu`
- **Description**: Unified account authentication, runtime status, and model discovery for Google Antigravity, Claude Code, and OpenCode.
- **Controls & Feeds**:
  - Google Antigravity Adapter: Runtime path `/home/codespace/.gemini/bin/agy`, version `1.4.12`, status `auth_required` / `connected`, terminal login instructions, Gemini API Key configuration.
  - Claude Code Adapter: Runtime path `/home/codespace/nvm/current/bin/claude`, version `2.1.295`, status `auth_required` / `connected`, Anthropic API Key configuration.
  - OpenCode Adapter: Runtime path `/home/codespace/nvm/current/bin/opencode`, version `1.18.35`, status `connected` (free-tier out-of-the-box with `mimo-v2.6-flash-free`).
  - Action buttons: `Sync Accounts`, `Connect Provider Dialog`, `Disconnect / Revoke Credentials`.

### Category 5: Model Routing
- **Icon**: `GitBranch`
- **Description**: Autonomous multi-model routing, fallback chains, task complexity tiering, and rate limit policies.
- **Fields**:
  - `defaultModel`: Select (`gemini-3.8-flash [Default]`, `claude-3-opus-20240229`, `opencode/mimo-v2.6-flash-free`, `mock-agent`).
  - `fallbackPolicy`: Select (`Free-Only Fallback`, `Paid Cascade with Cap`, `Fail-Closed (Pause Task)`). Default: `Fail-Closed`.
  - `taskRoutingRule`: Select (`Complexity-Based Dynamic Routing`, `Strict Department Affinity`, `User-Selected Static`). Default: `Complexity-Based`.
  - `maxContextTokens`: Number input (`8,192` to `128,000`). Default: `32,768`.

### Category 6: Agents & Workforce
- **Icon**: `Users`
- **Description**: Autonomous agent organization, Lead delegation thresholds, subagent concurrency, and personnel policies.
- **Fields**:
  - `managerAutonomyLevel`: Select (`Full Executive Authority (Ava Stone)`, `Boss Sign-Off Required for All Tasks`, `Autonomous Delegator`).
  - `maxConcurrentSubtasks`: Number input (`1` to `10`). Limits parallel worker subtask executions. Default: `4`.
  - `autoDecomposeEngagements`: Toggle. Automatically triggers Department Team Leads to generate task trees from client engagements. Default: `true`.
  - `reviewerIndependenceEnforced`: Toggle (Read-Only). Invariant `author !== reviewer` strictly enforced across all QA checks. Default: `true`.

### Category 7: Voice Interface
- **Icon**: `Mic`
- **Description**: Web Speech recognition, microphone access, transcription display, and Ava dialogue response synthesis.
- **Fields**:
  - `sttEngine`: Select (`Browser Native Web Speech API [Active]`, `Whisper API (Planned)`).
  - `micStatus`: Status indicator (`Granted` / `Prompt Required`).
  - `pushToTalkMode`: Toggle. Push and hold `Space` to speak rather than continuous listening. Default: `false`.
  - `ttsVoiceSelection`: Select. Lists detected OS voices for Ava's speech synthesizer.
  - `ttsRate`: Slider (`0.8x` to `1.4x`). Default: `1.0x`.

### Category 8: Security & Auth
- **Icon**: `ShieldCheck`
- **Description**: Secure Docker container isolation, administrative API key configuration, CIDR scope validation, and credential encryption.
- **Fields**:
  - `adminApiKeyConfigured`: Status pill (`Configured (0o600 encrypted vault)`).
  - `executionSandboxMode`: Select (`Ephemeral Docker Sandbox [Default]`, `Strict Read-Only Host Fallback`).
  - `containerCapDropAll`: Toggle (Read-Only). `--cap-drop=ALL` and `--security-opt=no-new-privileges` enforced. Default: `true`.
  - `defaultDenyNetwork`: Toggle. Default-deny container network isolation (`--network=none`). Default: `true`.
  - `secretRedactionEnabled`: Toggle (Read-Only). Automatically redacts API keys, tokens, and private keys from session transcripts. Default: `true`.

### Category 9: Integrations Hub
- **Icon**: `Plug`
- **Description**: External webhooks, GitHub repository synchronization, and third-party developer tool connectors.
- **Fields**:
  - `githubSync`: Toggle. Links task outputs to local repository git commits. Default: `true`.
  - `reaToolingStatus`: Status indicator (`REA Agents v6.5.0 Connected via MCP`).
  - `webhookUrl`: Text input. External notification URL for Slack/Discord alerts.
  - `corsLoopbackOnly`: Toggle (Read-Only). Rejects unapproved cross-origin requests. Default: `true`.

### Category 10: Memory & Learning
- **Icon**: `Brain`
- **Description**: Three-layer memory inspection, continuous learning lifecycle scheduler, anti-poisoning defenses, and proposal governance.
- **Fields**:
  - `continuousLearningStatus`: Status pill (`Active Sweep Engine`).
  - `staleSweepIntervalMinutes`: Number input (`10` to `120`). Default: `30m`.
  - `minPatternObservationThreshold`: Number input (Read-Only). Minimum 2 recurring occurrences required before pattern consolidation. Default: `2`.
  - `tier4HumanBossApprovalRequired`: Toggle (Read-Only). System code self-modification strictly requires Human Boss signature. Default: `true`.
  - `triggerManualSweep`: Action button. Triggers an on-demand continuous learning sweep via `POST /api/learning/sweep`.

### Category 11: Usage & Budgets
- **Icon**: `DollarSign`
- **Description**: Monthly expenditure caps, active model token consumption, rate limit tracking, and alert triggers.
- **Fields**:
  - `monthlyBudgetCap`: Currency input (`$50.00`).
  - `currentMonthSpend`: Display (`$11.00`).
  - `budgetAlertPercentage`: Slider (`50%` to `95%`). Alerts at 80% cap. Default: `80%`.
  - `autoPauseAtCap`: Toggle. Immediately pauses paid model executions when budget cap is reached. Default: `true`.

### Category 12: Developer & Diagnostics
- **Icon**: `Terminal`
- **Description**: System uptime, active background tasks, WebSocket sequence monitoring, and full diagnostic logs export.
- **Controls & Telemetry**:
  - `applicationVersion`: Display (`Agent Office v1.4.12-enterprise`).
  - `activeWebSocketEpoch`: Display (Current server epoch and sequence buffer).
  - `systemUptime`: Live counter.
  - `exportDiagnosticBundle`: Button. Downloads `diagnostics-bundle.json` with sanitized system health, taskboard counts, and provider validation records.

