#!/usr/bin/env bash
# Local launcher: one process serves the API and the built UI on $PORT (default 12000).
# The judged entry point is docker compose (see README); this script exists for
# environments where containers are unavailable.
set -euo pipefail
ROOT="$(cd "$(dirname "$0")/.." && pwd)"
PORT="${PORT:-12000}"
cd "$ROOT/src/backend"

# Dependencies live in a workspace-local virtualenv: container rebuilds wipe the image's
# site-packages but keep /workspace, so this is the only place that survives.
PY="$ROOT/.venv/bin/python"
if [ ! -x "$PY" ] || ! "$PY" -c "import fastapi, uvicorn" >/dev/null 2>&1; then
  echo "· preparing .venv"
  [ -x "$PY" ] || python3 -m venv "$ROOT/.venv"
  "$ROOT/.venv/bin/pip" install --quiet --disable-pip-version-check -r requirements.txt
fi

if [ ! -f kavach.db ]; then
  echo "· seeding demo database"
  "$PY" -m app.seed
fi

if [ ! -d "$ROOT/src/frontend/dist" ]; then
  echo "· building frontend"
  (cd "$ROOT/src/frontend" && npm install && npm run build)
fi

echo "· KavachKYC on http://localhost:${PORT}"
exec "$PY" -m uvicorn app.main:app --host 0.0.0.0 --port "$PORT"
