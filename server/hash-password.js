// Usage:  npm run hash -- "the-password"
// Prints the hash to paste into secrets.local.json
import { hashPassword } from './auth.js';

const pw = process.argv[2];
if (!pw) {
  console.error('Usage: npm run hash -- "password"');
  process.exit(1);
}
console.log(hashPassword(pw));
