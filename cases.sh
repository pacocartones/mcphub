#!/bin/bash
# Runs the real hub and the real CLI. One "case<TAB>result" line per case.
W=$(mktemp -d); export XDG_CONFIG_HOME=$W/cfg ADMIN_PASSWORD=Probe-pass-1 PORT=$((3200 + $$ % 700)) MCPHUB_SETTING_PATH=$W/mcp_settings.json NO_COLOR=1
echo '{"mcpServers":{},"users":[],"systemConfig":{"discovery":{"enabled":true}}}' > "$MCPHUB_SETTING_PATH"
node scripts/build-servers.js >&2
setsid npx tsx src/index.ts > "$W/hub.log" 2>&1 & HUB=$!
U=http://127.0.0.1:$PORT
for i in $(seq 60); do curl -fsS $U/discovery/categories >/dev/null 2>&1 && break; sleep 1; done
cli() { npx tsx src/cli/main.ts "$@" 2>&1 < /dev/null; }
row() { local n=$1; shift; local o; o=$("$@"); local c=$?; printf '%s\t%s (exit %s)\n' "$n" "$(printf '%s' "$o" | tr '\n\t' '  ' | tr -s ' ' | cut -c1-520)" "$c"; }
cli login --url $U --username admin --password Probe-pass-1 >&2
row "no --type" cli install fetch --dry-run
row "--type that exists" cli install fetch --dry-run --type docker
row "--type pip, server has uvx and docker" cli install fetch --dry-run --type pip
row "--type http, server has http-api-key" cli install magic-hour --dry-run --type http
row "--type npm, hosted server" cli install bitpont --dry-run --type npm
row "--type pip, file" cli install fetch --type pip --to file --out "$W/c.json"
row "  file written" bash -c "test -e $W/c.json && echo yes || echo no"
row "--type pip, hub" cli install fetch --type pip
row "--type pip, --json" cli install fetch --type pip --json
row "unknown server, --type npm" cli install nope --dry-run --type npm
row "empty --type" cli install fetch --dry-run --type ""
row "raw endpoint, status and body" curl -s -w ' %{http_code}' "$U/discovery/servers/fetch/install?type=pip"
row "raw endpoint, repeated type" bash -c "curl -s -w ' %{http_code}' '$U/discovery/servers/fetch/install?type=pip&type=npm' | head -c 200"
row "raw endpoint, a type with markup" curl -s -w ' %{http_code}' "$U/discovery/servers/fetch/install?type=%3Cb%3E"
kill -- -$HUB; sleep 2; tail -5 "$W/hub.log" >&2; rm -rf "$W"
