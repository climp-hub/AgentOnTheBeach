#!/usr/bin/env bash
# Builds and starts the Minestom POC (localhost only). Usage: ./run-poc.sh [entity-count]
# Requires Java 25+ and Maven. Open http://127.0.0.1:8790/ for the Three.js test client.
set -euo pipefail
cd "$(dirname "$0")/server"
mvn -q -B package
java -cp "target/classes:target/lib/*" agentoffice.poc.SelfTest
exec env POC_ENTITIES="${1:-1}" java -cp "target/classes:target/lib/*" agentoffice.poc.PocServer
