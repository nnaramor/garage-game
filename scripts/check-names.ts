// Fails if any real player's name from the private table pack appears in a tracked file.
// The names come from the pack at check time, so they never have to be written into this repo.
// Usage: npx vite-node scripts/check-names.ts path/to/table-pack.json
import { execSync } from 'node:child_process';
import { readFileSync } from 'node:fs';

const packPath = process.argv[2];
if (!packPath) {
  console.error('Give the path to the private table pack JSON.');
  process.exit(2);
}
const pack = JSON.parse(readFileSync(packPath, 'utf8')) as { profiles: { name: string }[] };
const names = [...new Set(pack.profiles.map((p) => p.name.trim()).filter((n) => n.length >= 3))];
const files = execSync('git ls-files', { encoding: 'utf8' }).split('\n').filter((f) => /\.(ts|tsx|md|json|html|cjs|yml)$/.test(f) && !f.endsWith('package-lock.json'));

let found = 0;
for (const file of files) {
  const lines = readFileSync(file, 'utf8').split('\n');
  lines.forEach((line, i) => {
    for (const n of names) {
      if (new RegExp(`\\b${n.replace(/[.*+?^${}()|[\]\\]/g, '\\$&')}\\b`).test(line)) {
        console.log(`${file}:${i + 1}: contains a player name`);
        found++;
      }
    }
  });
}
if (found) {
  console.error(`${found} line(s) mention real players. Use placeholder names instead.`);
  process.exit(1);
}
console.log(`No real names found (${names.length} checked across ${files.length} files).`);
