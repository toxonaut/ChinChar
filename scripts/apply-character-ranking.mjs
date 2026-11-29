// Usage: node scripts/apply-character-ranking.mjs /path/to/sqlite.db [--apply]
// Without --apply, validates and previews only. Does not load app credentials.
import fs from 'node:fs';
import path from 'node:path';
import { fileURLToPath } from 'node:url';
import { spawnSync } from 'node:child_process';
const root = path.resolve(path.dirname(fileURLToPath(import.meta.url)), '..');
const args = process.argv.slice(2);
if (args.length < 1 || args.length > 2 || (args[1] && args[1] !== '--apply')) {
  throw Error('Usage: node scripts/apply-character-ranking.mjs /path/to/sqlite.db [--apply]');
}
const database = path.resolve(args[0]);
if (!fs.existsSync(database)) throw Error('Database does not exist');
function query(sql, readonly = true) {
  const result = spawnSync('sqlite3', [...(readonly ? ['-readonly'] : []), '-bail', '-json', database], {
    input: sql, encoding: 'utf8', maxBuffer: 32 * 1024 * 1024,
  });
  if (result.error || result.status !== 0) throw Error(result.error?.message || result.stderr);
  return result.stdout.trim() ? JSON.parse(result.stdout) : [];
}
const entries = fs.readFileSync(path.join(root, 'characters.txt'), 'utf8').split(/\r?\n/)
  .filter(line => /^\d+\t/.test(line)).map(line => {
    const [rank, hanzi, frequency] = line.split('\t');
    return { hanzi, rank: Number(rank), frequency: Number(frequency) };
  });
if (!entries.length || entries.some(r => !Number.isInteger(r.rank) || r.rank < 1 || !Number.isInteger(r.frequency) || r.frequency < 0)
    || new Set(entries.map(r => r.hanzi)).size !== entries.length
    || new Set(entries.map(r => r.rank)).size !== entries.length) throw Error('Invalid ranking file');
const ranking = new Map(entries.map(r => [r.hanzi, r]));
const before = query('SELECT * FROM character ORDER BY id;');
if (!before.length || before.some(r => !ranking.has(r.hanzi))) throw Error('Database contains no characters or characters missing from the ranking file');
const changed = before.filter(r => r.rank !== ranking.get(r.hanzi).rank || r.frequency !== ranking.get(r.hanzi).frequency).length;
console.log(`${before.length} database characters; ${changed} need updating.`);
if (!args.includes('--apply')) {
  console.log('Preview only. Add --apply to back up and update.');
  process.exit(0);
}
const backupDir = path.join(path.dirname(database), 'backups');
fs.mkdirSync(backupDir, { recursive: true });
const backup = path.join(backupDir, `before-modern-ranking-${Date.now()}.db`);
const quote = value => "'" + String(value).replaceAll("'", "''") + "'";
query(`.backup ${quote(backup)}\n`, false);
// A single transaction changes only ranking fields; IDs and progress references stay intact.
const sql = entries.map(r => `(${quote(r.hanzi)},${r.rank},${r.frequency})`).join(',');
query(`BEGIN IMMEDIATE;
CREATE TEMP TABLE new_ranking(hanzi TEXT PRIMARY KEY, rank INTEGER, frequency INTEGER);
INSERT INTO new_ranking VALUES ${sql};
UPDATE character SET rank=(SELECT rank FROM new_ranking WHERE hanzi=character.hanzi),
 frequency=(SELECT frequency FROM new_ranking WHERE hanzi=character.hanzi);
COMMIT;`, false);
const after = query('SELECT * FROM character ORDER BY id;');
const expected = before.map(r => ({ ...r, rank: ranking.get(r.hanzi).rank, frequency: ranking.get(r.hanzi).frequency }));
if (JSON.stringify(after) !== JSON.stringify(expected)) throw Error(`Verification failed. Backup: ${backup}`);
if (query('PRAGMA integrity_check;')[0].integrity_check !== 'ok') throw Error('Database integrity check failed');
console.log(`Updated and verified. Backup: ${backup}`);
