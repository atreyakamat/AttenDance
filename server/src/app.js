require('dotenv').config();

const express = require('express');
const cors = require('cors');
const cookieParser = require('cookie-parser');
const helmet = require('helmet');
const compression = require('compression');
const rateLimit = require('express-rate-limit');

// Import routes
const authRoutes = require('./routes/auth');
const studentRoutes = require('./routes/student');
const teacherRoutes = require('./routes/teacher');
const adminRoutes = require('./routes/admin');
const demoRoutes = require('./routes/demo');
const correctionRoutes = require('./routes/corrections');

// Import services
const sessionService = require('./services/sessionService');
const config = require('./config/environment');
const auditService = require('./services/auditService');
const db = require('./config/database');

const app = express();

// ──────────────────────────────────────────────
// Security & Performance Middleware
// ──────────────────────────────────────────────

// Helmet – sets security-related HTTP headers
app.use(helmet({
    contentSecurityPolicy: false, // managed by reverse proxy / frontend
    crossOriginEmbedderPolicy: false,
}));

// Gzip / Brotli compression
app.use(compression());

// CORS
app.use(cors({
    origin: config.security.corsOrigin,
    credentials: true,
}));

// Body parsing
app.use(express.json({ limit: '1mb' }));
app.use(cookieParser());

// Trust proxy for correct IP detection behind reverse proxies
app.set('trust proxy', config.security.trustProxy ? 1 : false);

// Rate limiters
const authLimiter = rateLimit({
    windowMs: 15 * 60 * 1000, // 15 minutes
    max: 30,                   // 30 attempts per window
    standardHeaders: true,
    legacyHeaders: false,
    message: { error: 'Too many authentication attempts, please try again later' },
});

const apiLimiter = rateLimit({
    windowMs: 60 * 1000,  // 1 minute
    max: 120,              // 120 requests per minute
    standardHeaders: true,
    legacyHeaders: false,
    message: { error: 'Too many requests, please slow down' },
});

// Apply rate limiters
app.use('/api/auth', authLimiter);
app.use('/api', apiLimiter);

// ──────────────────────────────────────────────
// Health Check
// ──────────────────────────────────────────────
app.get('/api/health', async (req, res) => {
    try {
        const dbResult = await db.query('SELECT 1');
        res.json({
            status: 'ok',
            timestamp: new Date().toISOString(),
            environment: config.appEnv,
            demoMode: config.demo.enabled,
            version: '3.0.0',
            database: dbResult ? 'connected' : 'error',
            uptime: Math.floor(process.uptime()),
        });
    } catch (err) {
        res.status(503).json({
            status: 'degraded',
            timestamp: new Date().toISOString(),
            environment: config.appEnv,
            version: '3.0.0',
            database: 'disconnected',
            error: config.env === 'development' ? err.message : undefined,
        });
    }
});

// ──────────────────────────────────────────────
// Routes
// ──────────────────────────────────────────────
app.use('/api/auth', authRoutes);
app.use('/api/student', studentRoutes);
app.use('/api/teacher', teacherRoutes);
app.use('/api/admin', adminRoutes);
app.use('/api/demo', demoRoutes);
app.use('/api/corrections', correctionRoutes);

// ──────────────────────────────────────────────
// Global Error Handler
// ──────────────────────────────────────────────
app.use((err, req, res, next) => {
    auditService.error('unhandled_error', {
        error: err.message,
        stack: config.env === 'development' ? err.stack : undefined,
        path: req.path,
        method: req.method,
    });
    res.status(err.status || 500).json({
        error: config.env === 'development' ? err.message : 'Internal server error',
    });
});

// ──────────────────────────────────────────────
// Server Startup & Graceful Shutdown
// ──────────────────────────────────────────────

// Start session expiry checker (skip in test environment)
if (process.env.NODE_ENV !== 'test') {
    sessionService.startExpiryChecker();
}

const PORT = config.port;
let server;

// Only start listening if not being required as a module (e.g., by tests)
if (require.main === module) {
    server = app.listen(PORT, () => {
        auditService.info('server_started', {
            port: PORT,
            environment: config.appEnv,
            demoMode: config.demo.enabled,
        });
        console.log(`AttenDance v3.0 running on port ${PORT} [${config.appEnv}]`);
        if (config.demo.enabled) {
            console.log('⚠️  DEMO MODE ENABLED');
        }
    });

    // Graceful shutdown
    const shutdown = async (signal) => {
        console.log(`\n${signal} received — shutting down gracefully...`);
        auditService.info('server_shutdown', { signal });

        server.close(async () => {
            try {
                await db.pool.end();
                console.log('Database pool closed');
            } catch (err) {
                console.error('Error closing database pool:', err.message);
            }
            process.exit(0);
        });

        // Force exit if graceful shutdown takes too long
        setTimeout(() => {
            console.error('Forced shutdown after timeout');
            process.exit(1);
        }, 10000);
    };

    process.on('SIGTERM', () => shutdown('SIGTERM'));
    process.on('SIGINT', () => shutdown('SIGINT'));
}

module.exports = app;

