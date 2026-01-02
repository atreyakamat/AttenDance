require('dotenv').config();

const express = require('express');
const cors = require('cors');
const cookieParser = require('cookie-parser');

// Import routes
const authRoutes = require('./routes/auth');
const studentRoutes = require('./routes/student');
const teacherRoutes = require('./routes/teacher');
const adminRoutes = require('./routes/admin');
const demoRoutes = require('./routes/demo');

// Import services
const sessionService = require('./services/sessionService');

const app = express();

// Middleware
app.use(cors({
    origin: process.env.FRONTEND_URL || 'http://localhost:5173',
    credentials: true,
}));
app.use(express.json());
app.use(cookieParser());

// Trust proxy for correct IP detection behind reverse proxies
app.set('trust proxy', true);

// Health check endpoint
app.get('/api/health', (req, res) => {
    res.json({
        status: 'ok',
        timestamp: new Date().toISOString(),
        demoMode: process.env.DEMO_MODE === 'true',
    });
});

// Routes
app.use('/api/auth', authRoutes);
app.use('/api/student', studentRoutes);
app.use('/api/teacher', teacherRoutes);
app.use('/api/admin', adminRoutes);
app.use('/api/demo', demoRoutes);

// Global error handler
app.use((err, req, res, next) => {
    console.error('Error:', err);
    res.status(err.status || 500).json({
        error: process.env.NODE_ENV === 'development' ? err.message : 'Internal server error',
    });
});

// Start session expiry checker (runs every 5 seconds)
sessionService.startExpiryChecker();

const PORT = process.env.PORT || 3000;

app.listen(PORT, () => {
    console.log(`AttenDance server running on port ${PORT}`);
    if (process.env.DEMO_MODE === 'true') {
        console.log('⚠️  DEMO MODE ENABLED - Simulated subnet contexts active');
    }
});

module.exports = app;

