"""Filter and summarise ast-grep JSON-stream output for the radar workflow.

    python3 radar.py selfcheck <fixtures.jsonl> <fixtures-dir>
        Exit 1 unless the kept hits are exactly the `// HIT <rule>` lines of the fixtures, the
        client-side fixture was dropped by the path filter and the auth-path fixture was withheld.
    python3 radar.py summarize <owner/repo> <scan.jsonl> <hits.tsv>
        Print counts by rule (the log is public: counts only) and append the kept hits to hits.tsv.

Filters, applied to every scan:
  - fetch-no-signal is kept only under a `src/` directory and outside client-side directories;
  - a hit whose path looks security-adjacent (auth, token, secret...) is counted as withheld and
    never written anywhere, so the artifact holds reliability leads only.
"""
import json
import re
import sys
from collections import Counter
from pathlib import Path

CLIENT = {"web", "frontend", "ui", "client", "browser", "components", "public", "dashboard"}
SENSITIVE = re.compile(r"auth|token|secret|passw|credential|crypto|session|login|jwt|saml|sso|"
                       r"security|permission|cookie|signature|apikey|api-key|api_key", re.I)
HIT = re.compile(r"//\s*HIT\s+([\w-]+)")


def load(path):
    """(rule, relative path, 1-based line) for each hit; the TSX/JavaScript rule copies fold back."""
    out = []
    for line in Path(path).read_text(encoding="utf-8").splitlines():
        if line.strip():
            h = json.loads(line)
            rule = re.sub(r"-(Tsx|JavaScript)$", "", h["ruleId"])
            rel = re.sub(r"^(\.\./)*(targets/[^/]+/)?", "", h["file"].replace("\\", "/"))
            out.append((rule, rel, h["range"]["start"]["line"] + 1))
    return out


def split(hits):
    """Return kept hits, client-dropped count and withheld count."""
    kept, dropped, withheld = [], 0, 0
    for rule, rel, line in hits:
        parts = rel.split("/")
        if SENSITIVE.search(rel):
            withheld += 1
        elif rule == "fetch-no-signal" and ("src" not in parts[:-1] or CLIENT & set(parts[:-1])):
            dropped += 1
        else:
            kept.append((rule, rel, line))
    return kept, dropped, withheld


def selfcheck(jsonl, fixtures):
    expected = set()
    for f in Path(fixtures).rglob("*.ts"):
        for n, text in enumerate(f.read_text(encoding="utf-8").splitlines(), 1):
            m = HIT.search(text)
            if m:
                expected.add((m.group(1), f.as_posix().split("fixtures/", 1)[-1], n))
    hits = [(r, p.split("fixtures/", 1)[-1], n) for r, p, n in load(jsonl)]
    kept, dropped, withheld = split(hits)
    got = set(kept)
    ok = got == expected and len(kept) == len(got) and dropped >= 1 and withheld >= 1
    print(f"expected {len(expected)} hits, kept {len(kept)}, client-dropped {dropped}, withheld {withheld}")
    for x in sorted(expected - got):
        print("MISSING", *x)
    for x in sorted(got - expected):
        print("UNEXPECTED", *x)
    print("self-check", "passed" if ok else "FAILED")
    return 0 if ok else 1


def summarize(repo, jsonl, tsv):
    kept, dropped, withheld = split(load(jsonl))
    print(f"{repo}: kept {len(kept)}, client-dropped {dropped}, withheld {withheld}")
    for rule, n in sorted(Counter(r for r, _, _ in kept).items()):
        print(f"    {n:5} {rule}")
    with open(tsv, "a", encoding="utf-8") as f:
        for rule, rel, line in kept:
            f.write(f"{repo}\t{rule}\t{rel}:{line}\n")
    return 0


if __name__ == "__main__":
    cmd, args = (sys.argv[1], sys.argv[2:]) if len(sys.argv) > 1 else ("", [])
    if cmd == "selfcheck" and len(args) == 2:
        sys.exit(selfcheck(*args))
    if cmd == "summarize" and len(args) == 3:
        sys.exit(summarize(*args))
    sys.exit(__doc__)
