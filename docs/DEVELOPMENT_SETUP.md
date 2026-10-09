# Development Setup Guide

This guide details environment setup, configuration options, and runtime commands for developers working in GitHub Codespaces or local Linux/macOS environments.

---

## 1. Prerequisites & Tooling

- **Node.js**: `v20.x` or later (tested on Node v20 & v22).
- **Package Manager**: `npm` (v10+).
- **TypeScript**: `v5.x` (installed via devDependencies).
- **Python**: `3.10+` (required for Graphify knowledge graph CLI).
- **uv**: `v0.12+` (used for running isolated Python tool environments).

---

## 2. Quickstart

```bash
# 1. Install Node.js dependencies
npm install

# 2. Build TypeScript source files
npm run build

# 3. Execute the full test suite
npm test

# 4. Start the development server (runs at http://localhost:3000)
npm start
```

Alternatively, use the project convenience runner:
```bash
./run.sh
```

---

## 3. Environment Variables

Create a `.env` file in the repository root for provider API keys. A template `.env.example` or direct configuration can be specified as follows:

| Variable | Required? | Default | Description |
|---|---|---|---|
| `PORT` | Optional | `3000` | HTTP and WebSocket listener port. |
| `NODE_ENV` | Optional | `development` | Set to `test` during test execution or `production` for deployments. |
| `AGENT_DATA_DIR` | Optional | `./data` | Custom storage directory for JSON database records. Automatically randomized during test runs. |
| `GEMINI_API_KEY` | Optional | *Unset* | API key for Google Gemini models (`gemini-3.8-flash`, etc.). |
| `ANTHROPIC_API_KEY` | Optional | *Unset* | API key for Anthropic Claude models (`claude-3-opus-20240229`, etc.). |
| `OPENAI_API_KEY` | Optional | *Unset* | API key for OpenAI / OpenCode integration. |
| `OLLAMA_BASE_URL` | Optional | `http://localhost:11434`| Endpoint for local self-hosted LLM instances. |

> [!NOTE]
> If LLM API keys are not supplied, the application automatically falls back to `MockProvider` or grounded executive synthesis in `ManagerAgent`, ensuring all UI and firm operations remain functional offline.

---

## 4. Graphify Knowledge Graph Setup

Graphify is used to maintain an architectural graph and query codebase topology.

```bash
# Install uv tool if not present
pip install uv

# Install graphify in an isolated tool environment
uv tool install graphifyy

# Verify graphify CLI is available
export PATH="$HOME/.local/bin:$PATH"
graphify --version

# Register Google Antigravity hooks & rules
graphify antigravity install
```

---

## 5. Directory Structure Overview

```
AgentOnTheBeach/
├── .agents/                 # Antigravity rules and workflow definitions
├── data/                    # Production persistent JSON records
├── docs/                    # Living system documentation
├── graphify-out/            # Knowledge graph outputs (graph.json, report, html)
├── plan/                    # Initial architectural milestone plans
├── public/                  # Three.js 3D beach office frontend assets & scripts
├── src/
│   ├── agents/              # Autonomous agent classes (Manager, Lead, Worker)
│   ├── cli/                 # Terminal interactive CLI mode
│   ├── core/                # Core domain engines, types, validator, schedulers
│   ├── integrations/        # Phase K CLI & Gateway adapters (OpenCode, Claude Code, OmniRouter)
│   ├── presets/             # Default office layout & agent roster
│   ├── providers/           # LLM provider implementations (Gemini, Claude, Mock)
│   ├── server/              # Express REST server & WebSocket streaming manager
│   └── tools/               # Security tooling implementations
├── tests/                   # End-to-end and regression test suites (Phase A–K)
├── .graphifyignore          # Graph exclusion rules (excludes data, workspace, scratch)
└── package.json             # Scripts and Node dependencies
```

---

## 6. Phase K Tooling & Adapters Setup

### 6.1 OpenCode AI CLI
OpenCode provides local headless agentic coding and free community model discovery:
```bash
# Install globally
npm install -g opencode-ai@1.18.35

# Verify installation
opencode --version

# List discovered models
opencode models
```
The application executes tasks in bounded workspace subdirectories (`workspace/<taskId>`) with a 512KB output buffer cap and timeout abort signal.

### 6.2 Claude Code CLI
Anthropic's official agentic CLI:
```bash
# Install globally
npm install -g @anthropic-ai/claude-code@2.1.295

# Verify installation & doctor diagnostics
claude --version
claude doctor
```
Runs in non-interactive print mode (`claude -p "<prompt>"`) within isolated workspace paths. Never bypasses user authorization or uses `--dangerously-skip-permissions`.

### 6.3 OmniRouter AI Gateway
Connects to a local loopback OpenAI-compatible multi-LLM router:
- **Default Loopback Endpoint**: `http://127.0.0.1:20128/v1`
- **Candidate Evaluation**:
  - `omniroute` on npm (v3.8.51): Desktop application with heavy frontend stack (Next.js 16, React 19, Playwright, ngrok) and default credentials (`CHANGEME`). Too resource-intensive and insecure for automated background launch in Codespaces.
  - Academic paper "OmniRouter: Budget and Performance Controllable Multi-LLM Routing" (KDD-25): Research benchmark, not a packaged service.
- **Architectural Solution**: The project implements `OmniRouterGatewayAdapter` connecting cleanly over HTTP loopback. When a gateway instance is started on port `20128`, the system discovers `/models` and routes requests through `/chat/completions` with AES-256 encrypted authentication tokens. When offline, it honestly reports `unavailable`.


