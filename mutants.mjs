import fs from 'node:fs';
import { spawnSync } from 'node:child_process';
const sha = process.argv[2]; let bad = 0;
for (const m of JSON.parse(fs.readFileSync(process.env.GITHUB_WORKSPACE + '/kit/mutants.json')).filter((x) => x.sha === sha)) {
  const s = fs.readFileSync(m.file, 'utf8'); let t;
  const k = /^(KNOWN|SHARED):(.*)$/.exec(m.from);
  if (k) { const p = s.split(`  '${k[2]}',\n`); if (p.length !== 3) throw new Error(m.name); t = k[1] === 'KNOWN' ? p[0] + p[1] + `  '${k[2]}',\n` + p[2] : p[0] + `  '${k[2]}',\n` + p[1] + p[2]; }
  else { if (s.split(m.from).length !== 2) throw new Error(m.name); t = s.replace(m.from, () => m.to); }
  fs.writeFileSync(m.file, t);
  const r = spawnSync('pnpm', ['exec', 'jest', '--ci', '--watchAll=false', m.test], { encoding: 'utf8' });
  fs.writeFileSync(m.file, s);
  const o = r.stdout + r.stderr, killed = r.status !== 0 && /^Tests:.*failed/m.test(o); if (!killed) bad++;
  console.log(`MUTANT ${m.name}\t${killed ? 'KILLED' : 'SURVIVED or not run'} ${(o.match(/^\s+\u25cf .*$/gm) ?? []).slice(0, 2).map((x) => x.trim()).join(' | ')}`);
}
process.exit(bad ? 1 : 0);
