#!/bin/zsh
set -e
cd "${0:A:h}"
export PATH="/opt/homebrew/bin:/usr/local/bin:$PATH"
if ! command -v node >/dev/null || ! command -v npm >/dev/null; then
  echo "Please install Node.js 22.19+ first."
  exit 1
fi
export PORT=4173
if ! curl --max-time 2 -fsS http://127.0.0.1:4173/api/config 2>/dev/null | grep -q human_transfer; then
  if [[ ! -d node_modules/svg-captcha ]]; then
    npm ci --omit=dev --ignore-scripts --cache "${TMPDIR:-/tmp}/humanity-npm-$UID"
  fi
  node --env-file-if-exists=.env server.js --local &
  server_pid=$!
  trap 'kill "$server_pid" 2>/dev/null || true' EXIT
  for trial in {1..30}; do
    if curl --max-time 1 -fsS http://127.0.0.1:4173/api/config 2>/dev/null | grep -q human_transfer; then break; fi
    sleep 0.2
  done
  kill -0 "$server_pid"
fi
open http://127.0.0.1:4173/
if [[ -n "$server_pid" ]]; then wait "$server_pid"; fi
