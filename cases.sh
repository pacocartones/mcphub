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
def s(env): return {'type': 'stdio', 'command': 'uvx', 'args': ['bob'], 'env': env, 'owner': 'bob', 'enabled': True}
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
OLD=540d43452e85487712a9861ed5d94aae62956d48   # the last commit before the hub fills an env from itself; tag v1.0.45
git worktree add -f --detach "$W/old" $OLD >&2 && (cd "$W/old" && pnpm install --frozen-lockfile >"$W/old-install.log" 2>&1 || tail -5 "$W/old-install.log" >&2)
start() { (cd "$1" && PATH=$W/bin:$PATH PORT=$2 MCPHUB_SETTING_PATH=$W/$3/mcp_settings.json STUB_LOG=$W/$3.log HUB_KEY=from-the-hub PLANE_API_KEY=hub-plane exec setsid node_modules/.bin/tsx src/index.ts > "$W/$3-hub.log" 2>&1) & }
: > "$W/one.log"; : > "$W/two.log"
start "$ROOT" $P1 one; start "$W/old" $P2 two
for p in $P1 $P2; do for i in $(seq 90); do curl -fsS http://127.0.0.1:$p/health >/dev/null 2>&1 && break; sleep 1; done; done
cli() { "$TSX" src/cli/main.ts "$@" 2>&1 < /dev/null; }
cli login --url http://127.0.0.1:$P2 --username admin --password Probe-pass-1 --profile-name old >&2 || { echo 'no login on the old hub' >&2; tail -20 "$W/two-hub.log" >&2; exit 1; }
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
E2B="e2b-mcp-server --yes"; KEYS="--env YOUR_API_KEY=k --env YOUR_WORKSPACE_SLUG=w --env HOST_URL_FOR_SELF_HOSTED=https://h.test"
row "e2b, key given, hub" hub $E2B --env e2bApiKey=k
row "e2b, key given, file" file $E2B --env e2bApiKey=k
row "e2b, key given, dry run" cli install $E2B --env e2bApiKey=k --dry-run --remote http://127.0.0.1:$P1
row "e2b, key given, hub v1.0.45" old $E2B --env e2bApiKey=k
row "e2b, key missing, hub" hub $E2B
row "e2b, both names given, hub" hub $E2B --env e2bApiKey=k --env E2B_API_KEY=other
row "e2b, reference to a key of the hub, hub" hub $E2B --env 'e2bApiKey=${HUB_KEY}'
row "e2b, reference to a key of the hub, hub v1.0.45" old $E2B --env 'e2bApiKey=${HUB_KEY}'
row "plane, reference to the name that the hub has, hub" hub makeplane-plane-mcp-server --yes --env 'YOUR_API_KEY=${PLANE_API_KEY}' --env YOUR_WORKSPACE_SLUG=w --env HOST_URL_FOR_SELF_HOSTED=u
row "e2b, reference to a key of the hub, file" file $E2B --env 'e2bApiKey=${HUB_KEY}'
row "e2b, a longer value with a reference, hub" hub $E2B --env 'e2bApiKey=a-${HUB_KEY}-b'
row "e2b, a secret with a dollar name, hub" hub $E2B --env 'e2bApiKey=Pa$WORD'
row "e2b, a secret with a reference to nothing, hub" hub $E2B --env 'e2bApiKey=Pa${WORD}x'
row "plane, all given, hub" hub makeplane-plane-mcp-server --yes $KEYS
row "plane, all given, hub v1.0.45" old makeplane-plane-mcp-server --yes $KEYS
row "plane, one missing, hub" hub makeplane-plane-mcp-server --yes --env YOUR_API_KEY=k --env YOUR_WORKSPACE_SLUG=w
row "4everland, given, hub" hub 4everland-hosting-mcp --yes --env 4EVERLAND_HOSTING_AUTH_TOKEN=k
row "image-generation, the two odd names given, hub" hub image-generation --yes --env REPLICATE_API_TOKEN=r --env MODEL=m --env your_replicate_api_token=k --env alternative_model_name=n
row "the same name, given, hub" hub alphavantage --env ALPHAVANTAGE_API_KEY=k
row "reference given on purpose, same name, hub" hub alphavantage --env 'ALPHAVANTAGE_API_KEY=${HUB_KEY}'
row "argument of the entry, hub" hub time --type uvx --env TZ=UTC
row "argument of the entry, hub v1.0.45" old time --type uvx --env TZ=UTC
row "made-up: argument from an env value that names another key, hub" hub chain --env apiToken=t
row "made-up: one name in two longer values, hub" hub longer --env host=h.test --env path=p
row "made-up: one name in two longer values, one missing, hub" hub longer --env host=h.test
change() {  # install, then change only e2bApiKey in the hub, as in the dashboard
  : > "$W/one.log"; cli install $E2B --env e2bApiKey=k --remote http://127.0.0.1:$P1 --profile new >&2; started one > /dev/null; sleep 2; : > "$W/one.log"
  python3 - "$W" $P1 <<'P'
import glob, json, sys, urllib.request
W, port = sys.argv[1:]
t = json.load(open(glob.glob(W + '/cfg/**/credentials.json', recursive=True)[0]))['profiles']['new']['token']
c = json.load(open(W + '/one/mcp_settings.json'))['mcpServers']['e2b-mcp-server']
c['env']['e2bApiKey'] = 'k2'
r = urllib.request.Request(f'http://127.0.0.1:{port}/api/servers/e2b-mcp-server', json.dumps({'config': {k: c[k] for k in ('type', 'command', 'args', 'env')}}).encode(), {'x-auth-token': t, 'content-type': 'application/json'}, method='PUT')
print('PUT', urllib.request.urlopen(r).status)
P
  started one; cli servers remove e2b-mcp-server --yes --profile new >&2
}
row "e2b, later only e2bApiKey is changed in the hub" change
mutant() {
  python3 - "$2" "$3" <<'P' || { echo "the line is not on this side"; return; }
import sys
p = 'src/cli/commands/install.ts'; s = open(p).read()
if s.count(sys.argv[1]) != 1: sys.exit(1)
open(p, 'w').write(s.replace(sys.argv[1], sys.argv[2]))
P
  pnpm exec jest --ci --watchAll=false --runTestsByPath tests/cli/commands/install.test.ts > "$W/m.log" 2>&1 && echo SURVIVED || { echo KILLED; grep -E '^ *●' "$W/m.log" | sort -u | head -4; }
  git checkout -q -- src/cli/commands/install.ts
}
row "mutant: a given value is filled again" mutant x 'if (!given.has(key)) env.set' 'env.set'
row "mutant: the env is not written back" mutant x '  if (snippet.env) snippet.env = Object.fromEntries(env);' ''
row "mutant: an env block for a server without one" mutant x 'if (snippet.env) snippet.env = Object' 'snippet.env = Object'
row "mutant: the arguments are filled for a hub too" mutant x "if (dest !== 'hub' && args)" 'if (args)'
row "mutant: the env is left to the hub" mutant x 'if (snippet.env) snippet.env = Object' "if (dest !== 'hub' && snippet.env) snippet.env = Object"
tail -5 "$W/two-hub.log" >&2
rm -f servers/chain.json servers/longer.json; for j in $(jobs -p); do pkill -TERM -s "$(ps -o sid= -p $j | tr -d ' ')" 2>/dev/null; kill $j 2>/dev/null; done
git worktree remove -f "$W/old" >&2; rm -rf "$W"
