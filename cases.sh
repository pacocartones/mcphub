#!/bin/bash
# Runs the real hub and the real CLI. One "case<TAB>result" line per case.
W=$(mktemp -d); export XDG_CONFIG_HOME=$W/cfg ADMIN_PASSWORD=Probe-pass-1 PORT=$((3200 + $$ % 700)) MCPHUB_SETTING_PATH=$W/mcp_settings.json NO_COLOR=1
echo '{"mcpServers":{},"users":[],"systemConfig":{"discovery":{"enabled":true}}}' > "$MCPHUB_SETTING_PATH"
python3 - <<'P' >&2
import json
e = json.load(open('servers/fetch.json')); e['name'] = 'chain'
e['installations'] = {'uvx': {'type': 'uvx', 'command': 'uvx', 'args': ['chain', '--auth=${TOKEN}'], 'env': {'TOKEN': '${apiToken}'}}}
json.dump(e, open('servers/chain.json', 'w'))
P
node scripts/build-servers.js >&2
# A stand-in for uvx: it writes down what the hub starts it with.
mkdir "$W/bin"; cat > "$W/bin/uvx" <<P
#!/bin/bash
echo "args: \$* | ALPHAVANTAGE_API_KEY=\${ALPHAVANTAGE_API_KEY-unset} | EXCEL_FILES_PATH=\${EXCEL_FILES_PATH-unset} | E2B_API_KEY=\${E2B_API_KEY-unset}" >> $W/uvx.log
P
chmod +x "$W/bin/uvx"
PATH=$W/bin:$PATH EXCEL_FILES_PATH=/from/the/hub setsid npx tsx src/index.ts > "$W/hub.log" 2>&1 & HUB=$!
U=http://127.0.0.1:$PORT
for i in $(seq 60); do curl -fsS $U/discovery/categories >/dev/null 2>&1 && break; sleep 1; done
cli() { npx tsx src/cli/main.ts "$@" 2>&1 < /dev/null; }
one() { tr '\n\t' '  ' | tr -s ' ' | cut -c1-520; }
row() { local n=$1; shift; local o; o=$("$@"); local c=$?; printf '%s\t%s (exit %s)\n' "$n" "$(printf '%s' "$o" | one)" "$c"; }
cli login --url $U --username admin --password Probe-pass-1 >&2
file() { rm -f "$W/c.json"; cli install "$@" --to file --out "$W/c.json" | sed "s#$W#TMP#g"; local c=${PIPESTATUS[0]}; cat "$W/c.json" 2>/dev/null; return $c; }
hub() { : > "$W/uvx.log"; cli install "$@" | grep -v 'Other installation'; local c=${PIPESTATUS[0]}; for i in $(seq 30); do [ -s "$W/uvx.log" ] && break; sleep 0.5; done; echo "STARTED WITH $(head -1 "$W/uvx.log")"; cli servers remove "$1" --yes >&2; return $c; }
out() { npx tsx src/cli/main.ts "$@" 2>/dev/null < /dev/null | python3 -c "import json,sys;print('stdout is JSON:',json.dumps(json.load(sys.stdin)))"; }
row "no placeholders, dry run" cli install fetch --dry-run
row "no placeholders, hub" hub fetch
row "required key given, file" file amap --env AMAP_MAPS_API_KEY=k
row "required key missing, file" file amap
row "required key missing, file, --yes" file amap --yes
row "required key missing, dry run" cli install amap --dry-run
row "required key missing, dry run, stdout alone" out install amap --dry-run
row "required key empty, --yes" cli install amap --dry-run --yes --env AMAP_MAPS_API_KEY=
row "required key given, hub" hub alphavantage --env ALPHAVANTAGE_API_KEY=k
row "required key missing, hub" hub alphavantage
row "optional key that the hub has in its environment, hub" hub excel
row "placeholder in the arguments, key given, hub" hub sentry --env YOUR_SENTRY_TOKEN=t
row "placeholder in the arguments, key missing, hub" hub sentry
row "placeholder in the arguments, key given, file" file sentry --env YOUR_SENTRY_TOKEN=t
row "placeholder in the arguments, key missing, file" file sentry
row "env key with another name, given, dry run" cli install e2b-mcp-server --dry-run --yes --env e2bApiKey=k --env E2B_API_KEY=k
row "env value that names another key, given by that name, hub" hub e2b-mcp-server --type uvx --yes --env e2bApiKey=k
row "env value that names another key, given by that name, file" file e2b-mcp-server --yes --env e2bApiKey=k
row "  the same by the name in the env, hub" hub e2b-mcp-server --type uvx --yes --env e2bApiKey=k --env E2B_API_KEY=other
row "placeholder in the arguments, empty value, hub" hub time --type uvx --env TZ=
row "placeholder in the arguments, dry run" cli install time --type uvx --dry-run --env TZ=UTC
row "a reference given on purpose, hub" hub alphavantage --env 'ALPHAVANTAGE_API_KEY=${EXCEL_FILES_PATH}'
row "PATH in the env of the server, hub" hub cfbd-api --type uvx --env CFB_API_KEY=k --env CFBD_API_KEY=k
row "made-up entry, argument from an env value that names another key, hub" hub chain --env apiToken=t
row "  the same, file" file chain --env apiToken=t
row "secret with a dollar name, file" file sentry --env 'YOUR_SENTRY_TOKEN=Pa$WORD'
row "secret with a dollar name, hub" hub sentry --env 'YOUR_SENTRY_TOKEN=Pa$WORD'
row "own reference given on purpose, hub" hub sentry --env 'YOUR_SENTRY_TOKEN=${YOUR_SENTRY_TOKEN}'
row "docker, key in args and env, given" cli install github --type docker --dry-run --env GITHUB_PERSONAL_ACCESS_TOKEN=k
row "hosted, key missing" cli install magic-hour --dry-run
row "hosted, key given" cli install magic-hour --dry-run --env MAGIC_HOUR_API_KEY=k
row "file, server already there" bash -c "echo '{\"mcpServers\":{\"amap\":{}}}' > $W/d.json; npx tsx src/cli/main.ts install amap --to file --out $W/d.json 2>&1 | sed 's#$W#TMP#g'"
curl -s "$U/discovery/servers?limit=1000" | python3 -c "
import json,sys
l=[s['name'] for s in (lambda d:d if isinstance(d,list) else d.get('servers') or d.get('items') or list(d.values())[0])(json.load(sys.stdin)['data'])]
print(len(l),file=sys.stderr)" >&2
rm -f servers/chain.json; kill -- -$HUB; sleep 2; tail -5 "$W/hub.log" >&2; rm -rf "$W"
