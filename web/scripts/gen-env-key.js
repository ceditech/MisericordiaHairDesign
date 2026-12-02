const fs = require('fs');
const path = require('path');

// Usage: node scripts/gen-env-key.js <path to the service account key file, kept outside the repo>
const keyArg = process.argv[2];
if (!keyArg) {
    console.error('Usage: node scripts/gen-env-key.js <path to the service account key .json>');
    process.exit(1);
}
const keyPath = path.resolve(process.cwd(), keyArg);
const key = JSON.parse(fs.readFileSync(keyPath, 'utf8'));

// Firebase Admin expects newlines in the private key.
// When stored in .env, we want it to be a single line JSON string.
// So we want the newlines to be escaped as \n inside the JSON string.
const minified = JSON.stringify(key);

console.log('--- Copy this to .env.local ---');
console.log(`FIREBASE_SERVICE_ACCOUNT_KEY='${minified}'`);
