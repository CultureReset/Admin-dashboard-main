#!/usr/bin/env node
// Every <Component> used in a .jsx file must be imported or defined in that file.
// The linter does not catch this, and a missing import only fails when the screen opens
// (TripSwipe > Tourists crashed in production with "Stat is not defined").
import { readdirSync, readFileSync, statSync } from 'node:fs';
import { join } from 'node:path';
const files = [];
const walk = (d) => { for (const n of readdirSync(d)) { const p = join(d, n); if (statSync(p).isDirectory()) walk(p); else if (p.endsWith('.jsx')) files.push(p); } };
walk('src');
const problems = [];
for (const f of files) {
  const code = readFileSync(f, 'utf8').replace(/\/\*[\s\S]*?\*\//g, '').replace(/\/\/.*$/gm, '');
  const tags = new Set([...code.matchAll(/<([A-Z][A-Za-z0-9_]*)[\s/>.]/g)].map((m) => m[1]));
  for (const t of tags) {
    const re = new RegExp(`\\b(import\\b[^;]*\\b${t}\\b|function\\s+${t}\\b|(const|let|var|class)\\s+${t}\\b|\\{[^}]*\\b${t}\\b[^}]*\\}\\s*=)`);
    if (!re.test(code)) problems.push(`${f}: <${t}> is used but never imported or defined`);
  }
}
if (problems.length) { console.error(problems.join('\n')); process.exit(1); }
console.log(`jsx components: ${files.length} files checked, all defined`);
