// Reset the password of an existing superuser account in data/app.db.
// Usage (stop the server first):  node tools/reset-superuser.mjs
// Backs up the database, then replaces only the chosen account's passwordHash.
import { copyFile, readFile, rename, writeFile } from 'node:fs/promises';
import path from 'node:path';
import { fileURLToPath } from 'node:url';
import readline from 'node:readline';
import { createRequire } from 'node:module';

const root = path.resolve(path.dirname(fileURLToPath(import.meta.url)), '..');
const require = createRequire(path.join(root, 'server', 'index.js'));
const bcrypt = require('bcryptjs');
const initSqlJs = require('sql.js');
const dbFile = path.join(root, 'data', 'app.db');

function ask(question, hidden = false) {
  return new Promise((resolve) => {
    const rl = readline.createInterface({ input: process.stdin, output: process.stdout, terminal: true });
    if (hidden) rl._writeToOutput = (text) => { if (text.includes(question)) rl.output.write(text); };
    rl.question(question, (answer) => { rl.close(); process.stdout.write('\n'); resolve(answer); });
  });
}

const superusers = [];
const wasmDir = path.dirname(require.resolve('sql.js/dist/sql-wasm.js'));
const SQL = await initSqlJs({ locateFile: (file) => path.join(wasmDir, file) });
const db = new SQL.Database(new Uint8Array(await readFile(dbFile)));
const result = db.exec('SELECT payload FROM app_state WHERE id = 1');
const store = JSON.parse(result[0].values[0][0]);
for (const user of store.users || []) if (user.role === 'superuser') superusers.push(user);
if (!superusers.length) { console.log('No superuser account found. Nothing changed.'); process.exit(1); }

console.log('Superuser accounts:');
superusers.forEach((user, i) => console.log(`  ${i + 1}. ${user.email}`));
const index = superusers.length === 1 ? 0 : Number(await ask('Enter the number of the account to reset: ')) - 1;
const target = superusers[index];
if (!target) { console.log('Invalid choice. Nothing changed.'); process.exit(1); }

const password = await ask(`New password for ${target.email} (12+ characters, input hidden): `, true);
if (password.length < 12 || password.length > 128) { console.log('Password must be 12 to 128 characters. Nothing changed.'); process.exit(1); }
const confirm = await ask('Type the same password again: ', true);
if (confirm !== password) { console.log('Passwords do not match. Nothing changed.'); process.exit(1); }

const backup = `${dbFile}.bak-${new Date().toISOString().replace(/[:.]/g, '-')}`;
await copyFile(dbFile, backup);

target.passwordHash = await bcrypt.hash(password, 12);
target.active = true;
db.run('INSERT OR REPLACE INTO app_state (id, payload) VALUES (1, ?)', [JSON.stringify(store)]);
const temp = `${dbFile}.tmp`;
await writeFile(temp, Buffer.from(db.export()), { mode: 0o600 });
await rename(temp, dbFile);
db.close();

console.log(`Password updated for ${target.email}.`);
console.log(`Backup saved to: ${backup}`);
console.log('Now start the app with run.bat and sign in.');
