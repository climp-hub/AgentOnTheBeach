#!/usr/bin/env bash
set -e

# Change directory to the repository root
cd "$(dirname "$0")"
export PATH="/usr/local/bin:$PATH"

echo "========================================="
echo "🏢 Agent Office Orchestrator"
echo "========================================="

MODE="${1:-server}"

if [ "$MODE" = "help" ] || [ "$MODE" = "--help" ] || [ "$MODE" = "-h" ]; then
  echo "Usage: ./run.sh [mode]"
  echo ""
  echo "Available modes:"
  echo "  server   (Default) Start Web UI & REST/WebSocket server on http://localhost:3000"
  echo "  cli      Start interactive terminal dashboard"
  echo "  org      Display organizational hierarchy"
  echo "  standup  Convene morning standup meeting"
  echo "  help     Show this help message"
  exit 0
fi

# 1. Ensure .env exists
if [ ! -f .env ]; then
  if [ -f .env.example ]; then
    echo "⚙️  .env not found. Creating from .env.example..."
    cp .env.example .env
  else
    echo "⚠️  Neither .env nor .env.example found."
  fi
fi

# 2. Check and install dependencies if node_modules is missing
if [ ! -d "node_modules" ]; then
  echo "📦 node_modules not found. Running npm install..."
  npm install
fi

case "$MODE" in
  server)
    echo "🚀 Starting Agent Office Server & Web Dashboard..."
    echo "👉 Open: http://localhost:3000"
    echo "👉 Press Ctrl+C to stop"
    echo ""
    npm run server
    ;;
  cli)
    echo "💻 Launching Interactive Terminal Console..."
    npm start
    ;;
  org)
    echo "🏛️  Displaying Organizational Hierarchy..."
    npm run org
    ;;
  standup)
    echo "☕ Convening Company Standup Meeting..."
    npm run standup
    ;;
  *)
    echo "❓ Unknown command: '$MODE'"
    echo "Run './run.sh help' for usage instructions."
    exit 1
    ;;
esac
