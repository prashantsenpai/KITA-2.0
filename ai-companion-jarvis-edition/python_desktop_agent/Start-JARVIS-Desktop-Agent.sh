#!/usr/bin/env bash
set -euo pipefail
cd "$(dirname "$0")"
echo "Starting AI Companion - JARVIS Desktop Agent & Corner Window..."
python3 launch_corner_companion.py "${1:-http://localhost:3000}"
