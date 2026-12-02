#!/usr/bin/env bash
# İzole worktree'deki yerel Studio'yu başlatır: LiveKit + Studio web (3200) + Studio worker.
#   scripts/studio-local.sh <studio-worktree> <studio-model-env>
# Model anahtarları Studio'nun kendi yapılandırma dosyasında kalır; yalnızca süreç ortamına okunur, yazılmaz.
set -euo pipefail
here="$(cd "$(dirname "$0")/.." && pwd)"; wt="$(cd "$1" && pwd)"; model_env="$2"
set -a
. "$wt/.env.local"
STUDIO_BASE_URL=http://127.0.0.1:3200; STUDIO_API_URL=http://127.0.0.1:3200
for k in DEEPGRAM_API_KEY ELEVEN_API_KEY OPENAI_API_KEY; do
  v="$(sed -n "s/^$k=//p" "$model_env" | head -1)"; v="${v%\"}"; v="${v#\"}"
  [ -n "$v" ] || { echo "$k eksik: $model_env"; exit 1; }
  printf -v "$k" '%s' "$v"
done
VOLINA_AGENT_IGNORE_LOAD=1
VOLINA_AGENT_IDLE_PROCESSES=1
CASE_BACKEND_URL=http://127.0.0.1:3300
CASE_BRIDGE_SECRET="$(sed -n 's/^CASE_BRIDGE_SECRET=//p' "$here/.env.local")"
set +a
(cd "$wt" && docker compose -p fde-bridge -f infra/docker-compose.dev.yml up -d redis livekit)
trap 'kill 0' EXIT
(cd "$wt/apps/studio" && exec node_modules/.bin/next dev -p 3200 -H 127.0.0.1) &
(cd "$wt/services/agent" && unset SUPABASE_SECRET_KEY NEXT_PUBLIC_SUPABASE_URL NEXT_PUBLIC_SUPABASE_PUBLISHABLE_KEY STUDIO_ENCRYPTION_KEY \
  && exec uv run python -m livekit.agents start src/volina_agent/main.py) &
wait
