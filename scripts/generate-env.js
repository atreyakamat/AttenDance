#!/usr/bin/env node

/**
 * AttenDance — Environment Setup & Key Generator
 * 
 * Generates cryptographically secure random keys and creates
 * a ready-to-use .env file for the server.
 * 
 * Usage:
 *   node scripts/generate-env.js              # Interactive — writes server/.env
 *   node scripts/generate-env.js --keys-only  # Just print keys to stdout
 *   node scripts/generate-env.js --force      # Overwrite existing .env
 */

const crypto = require('crypto');
const fs = require('fs');
const path = require('path');
const readline = require('readline');

// ─── Key Generation ──────────────────────────────────────────
function generateKey(bytes = 48) {
    return crypto.randomBytes(bytes).toString('base64url');
}

function generateHex(bytes = 32) {
    return crypto.randomBytes(bytes).toString('hex');
}

function generatePassword(length = 24) {
    const chars = 'abcdefghijklmnopqrstuvwxyzABCDEFGHIJKLMNOPQRSTUVWXYZ0123456789!@#$%^&*';
    const bytes = crypto.randomBytes(length);
    return Array.from(bytes).map(b => chars[b % chars.length]).join('');
}

// ─── Key Set ─────────────────────────────────────────────────
function generateAllKeys() {
    return {
        JWT_SECRET: generateKey(48),
        JWT_REFRESH_SECRET: generateKey(48),
        DEMO_SECRET: generateHex(32),
        DB_PASSWORD: generatePassword(24),
    };
}

// ─── .env Template ───────────────────────────────────────────
function buildEnvFile(keys, options = {}) {
    const dbHost = options.dbHost || 'localhost';
    const dbPort = options.dbPort || '5432';
    const dbName = options.dbName || 'attendance';
    const dbUser = options.dbUser || 'postgres';
    const frontendUrl = options.frontendUrl || 'http://localhost:5173';
    const nodeEnv = options.nodeEnv || 'development';

    return `# ─────────────────────────────────────────────────────
# AttenDance v3.0 — Auto-generated Environment Config
# Generated: ${new Date().toISOString()}
# ─────────────────────────────────────────────────────

# ── Application ──────────────────────────────────────
NODE_ENV=${nodeEnv}
APP_ENV=${nodeEnv}
PORT=3000
FRONTEND_URL=${frontendUrl}

# ── Database (PostgreSQL) ────────────────────────────
DB_HOST=${dbHost}
DB_PORT=${dbPort}
DB_NAME=${dbName}
DB_USER=${dbUser}
DB_PASSWORD=${keys.DB_PASSWORD}
DB_SSL=false
DB_POOL_MAX=20
DB_IDLE_TIMEOUT=30000
DB_CONNECT_TIMEOUT=5000

# ── JWT Authentication (auto-generated secure keys) ──
JWT_SECRET=${keys.JWT_SECRET}
JWT_REFRESH_SECRET=${keys.JWT_REFRESH_SECRET}
JWT_EXPIRES_IN=15m
JWT_REFRESH_EXPIRES_IN=7d

# ── Attendance Sessions ──────────────────────────────
ATTENDANCE_SESSION_DURATION_SECONDS=90
SESSION_EXPIRY_CHECK_MS=5000
SESSION_DEBOUNCE_MS=5000

# ── One-Time Tokens ─────────────────────────────────
ONE_TIME_TOKEN_DURATION_SECONDS=10

# ── Confidence Scoring ───────────────────────────────
CONFIDENCE_TIMING_WINDOW=60

# ── Security ─────────────────────────────────────────
BCRYPT_SALT_ROUNDS=12
TRUST_PROXY=false
CORS_ORIGIN=${frontendUrl}

# ── Logging ──────────────────────────────────────────
LOG_LEVEL=debug
STRUCTURED_LOGGING=false
AUDIT_LOGGING=true

# ── Demo Mode ────────────────────────────────────────
DEMO_MODE=false
DEMO_SECRET=${keys.DEMO_SECRET}
DEMO_SESSION_TIMEOUT_MIN=30
`;
}

// ─── CLI ─────────────────────────────────────────────
async function main() {
    const args = process.argv.slice(2);
    const keysOnly = args.includes('--keys-only');
    const force = args.includes('--force');

    console.log('');
    console.log('  ╔══════════════════════════════════════════════╗');
    console.log('  ║   AttenDance — Secure Key Generator v3.0    ║');
    console.log('  ╚══════════════════════════════════════════════╝');
    console.log('');

    const keys = generateAllKeys();

    if (keysOnly) {
        console.log('  Generated Keys:');
        console.log('  ────────────────────────────────────────────');
        console.log(`  JWT_SECRET          = ${keys.JWT_SECRET}`);
        console.log(`  JWT_REFRESH_SECRET  = ${keys.JWT_REFRESH_SECRET}`);
        console.log(`  DEMO_SECRET         = ${keys.DEMO_SECRET}`);
        console.log(`  DB_PASSWORD         = ${keys.DB_PASSWORD}`);
        console.log('');
        process.exit(0);
    }

    // Check for existing .env
    const envPath = path.join(__dirname, '..', 'server', '.env');
    if (fs.existsSync(envPath) && !force) {
        console.log(`  ⚠  server/.env already exists.`);
        console.log(`     Run with --force to overwrite, or --keys-only to just print keys.`);
        console.log('');

        const rl = readline.createInterface({ input: process.stdin, output: process.stdout });
        const answer = await new Promise(resolve => {
            rl.question('  Overwrite? (y/N): ', resolve);
        });
        rl.close();

        if (answer.toLowerCase() !== 'y') {
            console.log('  Aborted.\n');
            process.exit(0);
        }
    }

    // Write .env
    const envContent = buildEnvFile(keys);
    fs.writeFileSync(envPath, envContent, 'utf8');

    console.log('  ✓ Generated secure keys:');
    console.log('  ────────────────────────────────────────────');
    console.log(`  JWT_SECRET          = ${keys.JWT_SECRET.substring(0, 20)}...`);
    console.log(`  JWT_REFRESH_SECRET  = ${keys.JWT_REFRESH_SECRET.substring(0, 20)}...`);
    console.log(`  DEMO_SECRET         = ${keys.DEMO_SECRET.substring(0, 20)}...`);
    console.log(`  DB_PASSWORD         = ${keys.DB_PASSWORD.substring(0, 8)}...`);
    console.log('');
    console.log(`  ✓ Written to: ${path.relative(process.cwd(), envPath)}`);
    console.log('');
    console.log('  Next steps:');
    console.log('    1. Edit server/.env if you need to change DB_HOST/DB_USER');
    console.log('    2. cd server && npm run migrate:all');
    console.log('    3. cd server && npm run seed');
    console.log('    4. npm run dev');
    console.log('');
}

main().catch(err => {
    console.error('Error:', err.message);
    process.exit(1);
});
