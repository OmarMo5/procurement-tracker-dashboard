// The sheet link and the logins live in secrets.local.json, which git ignores, so they never reach the repository.
// Copy secrets.example.json to secrets.local.json to start. SECRETS_PATH can point to another place on a hosted server.
import fs from 'node:fs';
import path from 'node:path';
import { fileURLToPath } from 'node:url';

const file = process.env.SECRETS_PATH || path.resolve(path.dirname(fileURLToPath(import.meta.url)), '..', 'secrets.local.json');

function read() {
  if (!fs.existsSync(file)) {
    console.warn('\nsecrets.local.json was not found: nobody can sign in yet.\nCopy secrets.example.json to secrets.local.json and fill it in.\n');
    return {};
  }
  try { return JSON.parse(fs.readFileSync(file, 'utf8')); }
  catch { // the parser's own message can quote the file, so it is not printed
    console.error('\nsecrets.local.json is not valid JSON. Check its commas and quotes.\n');
    process.exit(1);
  }
}

const secrets = read();
export const SOURCE_URL = secrets.sourceUrl || '';
export const USERS = Array.isArray(secrets.users) ? secrets.users.filter((u) => u?.username && u?.hash) : [];
