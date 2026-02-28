/**
 * Environment Configuration System
 * 
 * Centralized, environment-driven configuration supporting:
 * - development, demo, staging, production modes
 * - No code changes required between environments
 * - Secure defaults for production
 */

require('dotenv').config();

const ENV = process.env.NODE_ENV || 'development';
const APP_ENV = process.env.APP_ENV || ENV;

const baseConfig = {
    env: ENV,
    appEnv: APP_ENV,
    port: parseInt(process.env.PORT) || 3000,
    frontendUrl: process.env.FRONTEND_URL || 'http://localhost:5173',

    db: {
        host: process.env.DB_HOST || 'localhost',
        port: parseInt(process.env.DB_PORT) || 5432,
        database: process.env.DB_NAME || 'attendance',
        user: process.env.DB_USER || 'postgres',
        password: process.env.DB_PASSWORD || 'postgres',
        max: parseInt(process.env.DB_POOL_MAX) || 20,
        idleTimeoutMillis: parseInt(process.env.DB_IDLE_TIMEOUT) || 30000,
        connectionTimeoutMillis: parseInt(process.env.DB_CONNECT_TIMEOUT) || 5000,
    },

    jwt: {
        secret: process.env.JWT_SECRET || 'dev-secret-change-in-production',
        refreshSecret: process.env.JWT_REFRESH_SECRET || 'dev-refresh-secret-change-in-production',
        accessExpiry: process.env.JWT_EXPIRES_IN || '15m',
        refreshExpiry: process.env.JWT_REFRESH_EXPIRES_IN || '7d',
    },

    session: {
        durationSeconds: parseInt(process.env.ATTENDANCE_SESSION_DURATION_SECONDS) || 90,
        expiryCheckIntervalMs: parseInt(process.env.SESSION_EXPIRY_CHECK_MS) || 5000,
        creationDebouncMs: parseInt(process.env.SESSION_DEBOUNCE_MS) || 5000,
    },

    token: {
        durationSeconds: parseInt(process.env.ONE_TIME_TOKEN_DURATION_SECONDS) || 10,
    },

    demo: {
        enabled: process.env.DEMO_MODE === 'true',
        secret: process.env.DEMO_SECRET || 'unsafe-demo-secret-change-me',
        sessionTimeoutMinutes: parseInt(process.env.DEMO_SESSION_TIMEOUT_MIN) || 30,
    },

    logging: {
        level: process.env.LOG_LEVEL || (ENV === 'production' ? 'warn' : 'debug'),
        structured: process.env.STRUCTURED_LOGGING === 'true' || ENV === 'production',
        auditEnabled: process.env.AUDIT_LOGGING !== 'false',
    },

    confidence: {
        timingWeight: 0.55,
        sessionWeight: 0.45,
        timingWindowSeconds: parseInt(process.env.CONFIDENCE_TIMING_WINDOW) || 60,
    },

    security: {
        saltRounds: parseInt(process.env.BCRYPT_SALT_ROUNDS) || 12,
        trustProxy: process.env.TRUST_PROXY === 'true' || ENV !== 'development',
        corsOrigin: process.env.CORS_ORIGIN || process.env.FRONTEND_URL || 'http://localhost:5173',
    },
};

// Environment-specific overrides
const envOverrides = {
    development: {
        logging: { level: 'debug', structured: false },
        security: { trustProxy: false },
    },
    demo: {
        demo: { enabled: true },
        logging: { level: 'info', structured: true, auditEnabled: true },
    },
    staging: {
        logging: { level: 'info', structured: true },
        security: { trustProxy: true },
    },
    production: {
        logging: { level: 'warn', structured: true, auditEnabled: true },
        security: { trustProxy: true },
        demo: { enabled: false },
    },
};

function deepMerge(target, source) {
    const result = { ...target };
    for (const key of Object.keys(source)) {
        if (source[key] && typeof source[key] === 'object' && !Array.isArray(source[key])) {
            result[key] = deepMerge(target[key] || {}, source[key]);
        } else {
            result[key] = source[key];
        }
    }
    return result;
}

const config = deepMerge(baseConfig, envOverrides[APP_ENV] || {});

// Validation
function validateConfig() {
    const errors = [];

    if (config.env === 'production') {
        if (config.jwt.secret === 'dev-secret-change-in-production') {
            errors.push('JWT_SECRET must be set in production');
        }
        if (config.jwt.refreshSecret === 'dev-refresh-secret-change-in-production') {
            errors.push('JWT_REFRESH_SECRET must be set in production');
        }
        if (config.demo.enabled) {
            errors.push('DEMO_MODE must not be enabled in production');
        }
    }

    if (errors.length > 0) {
        console.error('Configuration validation failed:');
        errors.forEach(e => console.error(`  - ${e}`));
        if (config.env === 'production') {
            process.exit(1);
        }
    }
}

validateConfig();

// Freeze to prevent runtime mutation
function deepFreeze(obj) {
    Object.freeze(obj);
    for (const value of Object.values(obj)) {
        if (value && typeof value === 'object') {
            deepFreeze(value);
        }
    }
    return obj;
}

module.exports = deepFreeze(config);
