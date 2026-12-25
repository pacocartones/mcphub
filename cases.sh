#!/bin/bash
# Runs the real hub, an older real hub and the real CLI. One "case<TAB>result" line per case.
ROOT=$PWD; W=$(mktemp -d); export XDG_CONFIG_HOME=$W/cfg XDG_DATA_HOME=$W/cfg ADMIN_PASSWORD=Probe-pass-1 NO_COLOR=1
P1=$((3200 + $$ % 300)); P2=$((P1 + 400)); TSX=$ROOT/node_modules/.bin/tsx
export ADMIN_HASH=$(node -e "import('bcryptjs').then(b=>(b.default??b).hash('Probe-pass-1',10)).then(h=>console.log(h))")
mkdir -p "$W/bin" "$W/one" "$W/two"
# Two servers of a user who is no administrator: the entry as the CLI stores it before and after the change.
python3 - "$W" <<'P' >&2
import json, os, sys
W = sys.argv[1]
def s(env): return {'type': 'stdio', 'command': 'uvx', 'args': ['bob'], 'env': {**env, 'STUB_LOG': W + '/one.log'}, 'owner': 'bob', 'enabled': True}
bob = {'bob-ref': s({'WHO': 'ref', 'E2B_API_KEY': '${e2bApiKey}', 'e2bApiKey': 'k'}), 'bob-value': s({'WHO': 'value', 'E2B_API_KEY': 'k', 'e2bApiKey': 'k'})}
base = {'users': [{'username': 'admin', 'password': os.environ['ADMIN_HASH'], 'isAdmin': True}, {'username': 'bob', 'password': 'x', 'isAdmin': False, 'allowStdioInstall': True}], 'systemConfig': {'discovery': {'enabled': True}}}
json.dump({**base, 'mcpServers': bob}, open(W + '/one/mcp_settings.json', 'w'))
json.dump({**base, 'mcpServers': {}}, open(W + '/two/mcp_settings.json', 'w'))
e = json.load(open('servers/fetch.json')); e['name'] = 'chain'
e['installations'] = {'uvx': {'type': 'uvx', 'command': 'uvx', 'args': ['chain', '--auth=${TOKEN}'], 'env': {'TOKEN': '${apiToken}'}}}
json.dump(e, open('servers/chain.json', 'w'))
e['name'] = 'longer'
e['installations'] = {'uvx': {'type': 'uvx', 'command': 'uvx', 'args': ['longer'], 'env': {'URL_A': 'https://${host}/a', 'URL_B': 'https://${host}/${path}'}}}
json.dump(e, open('servers/longer.json', 'w'))
P
node scripts/build-servers.js >&2
# A stand-in for uvx and npx: it writes down what a hub starts it with.
cat > "$W/bin/uvx" <<'P'
#!/usr/bin/python3
import os, re, sys
keep = r'^(E2B_API_KEY|e2bApiKey|PLANE_.*|YOUR_.*|TOKEN|apiToken|URL_[AB]|REPLICATE_.*|your-.*|your_.*|TZ|WHO|ALPHAVANTAGE_API_KEY)$'
open(os.environ['STUB_LOG'], 'a').write(' '.join(sys.argv[1:]) + ' | ' + ' '.join(f'{k}=<{v}>' for k, v in sorted(os.environ.items()) if re.match(keep, k)) + '\n')
P
cp "$W/bin/uvx" "$W/bin/npx"; chmod +x "$W/bin/"*
start() { (cd "$1" && PATH=$W/bin:$PATH PORT=$2 MCPHUB_SETTING_PATH=$W/$3/mcp_settings.json STUB_LOG=$W/$3.log HUB_KEY=from-the-hub PLANE_API_KEY=hub-plane exec setsid node_modules/.bin/tsx src/index.ts > "$W/$3-hub.log" 2>&1) & }
: > "$W/one.log"; : > "$W/two.log"
start "$ROOT" $P1 one
for p in $P1; do for i in $(seq 90); do curl -fsS http://127.0.0.1:$p/health >/dev/null 2>&1 && break; sleep 1; done; done
cli() { "$TSX" src/cli/main.ts "$@" 2>&1 < /dev/null; }
cli login --url http://127.0.0.1:$P1 --username admin --password Probe-pass-1 --profile-name new >&2 || { echo 'no login on the hub' >&2; tail -20 "$W/one-hub.log" >&2; exit 1; }
one() { tr '\n\t' '  ' | tr -s ' ' | cut -c1-600; }
row() { local n=$1; shift; local o; o=$("$@"); local c=$?; printf '%s\t%s (exit %s)\n' "$n" "$(printf '%s' "$o" | one)" "$c"; }
stored() { python3 -c "import json,sys;print('STORED',json.dumps(json.load(open(sys.argv[1]))['mcpServers'].get(sys.argv[2],{}).get('env')))" "$W/$1/mcp_settings.json" "$2"; }
started() { for i in $(seq 16); do [ -s "$W/$1.log" ] && break; sleep 0.5; done; echo "STARTED WITH $(tail -1 "$W/$1.log")"; }
into() { local h=$1 prof=$2; shift 2; sleep 1; : > "$W/$h.log"; cli install "$@" --remote http://127.0.0.1:$P1 --profile $prof | grep -v 'Other installation'; stored $h "$1"; started $h; cli servers remove "$1" --yes --profile $prof >&2; }
hub() { into one new "$@"; }
old() { into two old "$@"; }
file() { rm -f "$W/c.json"; cli install "$@" --remote http://127.0.0.1:$P1 --to file --out "$W/c.json" | sed "s#$W#TMP#g"; cat "$W/c.json"; }
bob() { for i in $(seq 40); do grep -m1 "WHO=<$1>" "$W/one.log" && return; sleep 0.5; done; grep -i bob "$W/one-hub.log" | tail -4; return 1; }
row "owner without rights, entry with the reference, hub" bob ref
row "owner without rights, entry with the value, hub" bob value
row "e2b, key given, hub, owner with rights" hub e2b-mcp-server --yes --env e2bApiKey=k
rm -f servers/chain.json servers/longer.json; for j in $(jobs -p); do pkill -TERM -s "$(ps -o sid= -p $j | tr -d ' ')" 2>/dev/null; kill $j 2>/dev/null; done
rm -rf "$W"
