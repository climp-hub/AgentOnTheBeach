# 🏢 Agent Office: Autonomous Multi-Tiered Agent Ecosystem

An enterprise-grade **Autonomous Office Orchestrator** built in TypeScript & Node.js featuring a complete multi-tiered organizational hierarchy (**Office Manager ➔ Department Team Leads ➔ Specialist Worker Agents**).

Powered by pluggable LLM providers supporting **Local Open-Source Models (Ollama, LM Studio, vLLM)**, **Cloud Models (OpenAI, Groq, Mistral)**, and a **Built-in Mock Provider** for zero-configuration testing.

---

## 🏛️ Organizational Structure

The Office is organized into clear operational departments with supervisory review chains:

```
                            👔 Ava Stone
                   [General Manager & VP Operations]
                                   │
         ┌─────────────────────────┼─────────────────────────┐
         ▼                         ▼                         ▼
   💻 Alex Chen           🔬 Dr. Elena Rostova       🛡️ Marcus Brody
 [Engineering Lead]         [Research Lead]           [QA Architect]
         │                         │                         │
   ┌─────┴─────┐             ┌─────┴─────┐                   │
   ▼           ▼             ▼           ▼                   ▼
⚡ Devon     🐳 Mira       📊 Leo      🧠 Zara            🧪 Chloe
(Full-Stack) (DevOps)     (Analyst)  (Knowledge)          (Security/QA)
```

### Hierarchy Roles:
1. **Office Manager (`Ava Stone`)**:
   - Executive strategy and corporate oversight.
   - Evaluates incoming initiatives and delegates them to the appropriate Department Lead.
   - Performs final sign-off, acceptance review, and quality certification.
   - Convenes company-wide Standups.

2. **Department Team Leads (`Alex Chen`, `Dr. Elena Rostova`, `Marcus Brody`)**:
   - Decomposes high-level management initiatives into granular technical subtasks.
   - Assigns subtasks to the most qualified specialist workers.
   - Performs rigorous technical/code reviews on completed work.
   - Escalates approved deliverables up to the Office Manager.

3. **Specialist Workers (`Devon Vance`, `Mira Lin`, `Leo Zhang`, `Zara Bloom`, `Chloe Bennett`)**:
   - Direct tactical execution: writes code, produces technical benchmarks, runs security audits.
   - Reports completed subtasks back to their Team Lead.

---

## ⚡ Quick Start

### 1. Installation
```bash
npm install
```

### 2. Launch Interactive Office Console
Experience the interactive terminal dashboard:
```bash
npm run cli
# or
npm start
```

### 3. Direct CLI Commands
```bash
# View the live Organizational Hierarchy tree
npm run org

# Convene a Company Morning Standup Meeting
npm run standup

# Dispatch a specific corporate initiative
npx tsx src/index.ts dispatch "Build Redis Distributed Lock" -d Engineering -p high
```

### 4. Launch REST & WebSocket API Server
```bash
npm run server
```
Server runs on `http://localhost:3000` with WebSocket support at `ws://localhost:3000/ws`.

---

## 🌐 REST & WebSocket API Reference
 
| Method | Endpoint | Description |
|---|---|---|
| `GET` | `/api/status` | Real-time office operational metrics & agent telemetry |
| `GET` | `/api/schedule` | Authoritative circadian schedule state synchronized with Asia/Kolkata (IST) |
| `GET` | `/api/org` | Full company organizational chart hierarchy |
| `GET` | `/api/agents` | List all agent profiles, statuses, and LLM providers |
| `GET` | `/api/agents/:id` | Get individual agent profile and dossier |
| `PATCH` | `/api/agents/:id` | Update agent configuration, system prompt, or model |
| `GET` | `/api/tasks` | Query office task board with status and department filters |
| `POST` | `/api/tasks` | Create a new task on the office backlog |
| `POST` | `/api/tasks/:id/execute` | **Trigger autonomous multi-tiered delegation pipeline** |
| `POST` | `/api/meetings/standup` | Convene an all-hands morning standup meeting |
| `GET` | `/api/meetings` | View meeting history and full transcripts |
| `GET` | `/api/events` | Recent office telemetry event logs |
| `WS` | `/ws` | Real-time WebSocket event streaming |

---

## ⏰ Authoritative Real-Time Architecture (Asia/Kolkata • IST)

Agent Office on the Beach is a **real-time enterprise simulation synchronized with Asia/Kolkata (IST • UTC+05:30)**.

- **Strict Real-Time Production Runtime:** The physical 3D world (sun/moon position, ambient sky lighting, stars, campfire intensity), agent routines, Manager Ava, meeting rooms, task board, and telemetry operate strictly according to actual real-world wall-clock time in India.
- **Zero Simulation Controls in Production:** Speed multipliers, pause/resume, and artificial time offsets are omitted from the production UI and API.
- **Isolated Automated Testing:** Mock/accelerated timing exists only inside internal automated tests and development test harnesses and is not part of the production experience.

---

## 🔌 Connecting Open-Source LLMs (Ollama / vLLM / LM Studio)

Copy the `.env.example` file to `.env`:
```bash
cp .env.example .env
```

### Option A: Local Ollama (e.g., Llama 3, DeepSeek, Mistral, Qwen)
1. Run your Ollama model locally:
   ```bash
   ollama run llama3
   ```
2. Configure `.env`:
   ```env
   OLLAMA_BASE_URL=http://localhost:11434
   OLLAMA_MODEL=llama3
   ```
3. In the CLI menu, select **"Inspect Agent Dossier & Configure Models"** to switch any agent to Ollama.

### Option B: Local vLLM / LM Studio (OpenAI-compatible)
Set your endpoint in `.env`:
```env
OPENAI_BASE_URL=http://localhost:8000/v1
OPENAI_MODEL=mistralai/Mistral-7B-Instruct-v0.3
```

### Option C: Built-in Mock Mode (Default)
Runs instantly out of the box with zero external dependencies or API keys needed.

