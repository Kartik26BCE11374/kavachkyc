#!/usr/bin/env bash
# KavachKYC launcher — one process serves the API and the built UI on $PORT (default 12000).
set -euo pipefail
PORT="${PORT:-12000}"
cd "$(dirname "$0")/backend"

if [ ! -f kavach.db ]; then
  echo "· seeding demo database"
  python3 -m app.seed
fi

if [ ! -d ../frontend/dist ]; then
  echo "· building frontend"
  (cd ../frontend && npm install && npm run build)
fi

echo "· KavachKYC on http://localhost:${PORT}"
exec python3 -m uvicorn app.main:app --host 0.0.0.0 --port "$PORT"
