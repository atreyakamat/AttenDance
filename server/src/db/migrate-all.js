/**
 * Run all migration phases in sequence.
 * Usage: node src/db/migrate-all.js
 */

const { execSync } = require('child_process');
const path = require('path');

const scripts = [
    { name: 'Phase 1: Core tables', file: 'migrate.js' },
    { name: 'Phase 2: Extended tables', file: 'migrate-phase2.js' },
    { name: 'Phase 3: Governance tables', file: 'migrate-phase3.js' },
];

console.log('═══════════════════════════════════════════');
console.log(' AttenDance — Running All Migrations');
console.log('═══════════════════════════════════════════\n');

for (const script of scripts) {
    console.log(`▶ ${script.name}...`);
    try {
        execSync(`node ${path.join(__dirname, script.file)}`, {
            stdio: 'inherit',
            env: process.env,
        });
        console.log(`  ✓ ${script.name} complete\n`);
    } catch (err) {
        console.error(`  ✗ ${script.name} failed`);
        process.exit(1);
    }
}

console.log('═══════════════════════════════════════════');
console.log(' All migrations complete ✓');
console.log('═══════════════════════════════════════════');

