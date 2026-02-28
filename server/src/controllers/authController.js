const bcrypt = require('bcrypt');
const jwt = require('jsonwebtoken');
const db = require('../config/database');
const config = require('../config/environment');

const SALT_ROUNDS = config.security.saltRounds;
const ACCESS_TOKEN_EXPIRY = config.jwt.accessExpiry;
const REFRESH_TOKEN_EXPIRY = config.jwt.refreshExpiry;

/**
 * Login user
 */
async function login(req, res) {
    try {
        const { email, password } = req.body;

        if (!email || !password) {
            return res.status(400).json({ error: 'Email and password are required' });
        }

        // Find user
        const result = await db.query(
            'SELECT id, email, password_hash, role, is_active FROM users WHERE email = $1',
            [email.toLowerCase()]
        );

        if (result.rows.length === 0) {
            return res.status(401).json({ error: 'Invalid credentials' });
        }

        const user = result.rows[0];

        if (!user.is_active) {
            return res.status(401).json({ error: 'Account is deactivated' });
        }

        // Verify password
        const isValid = await bcrypt.compare(password, user.password_hash);
        if (!isValid) {
            return res.status(401).json({ error: 'Invalid credentials' });
        }

        // Generate tokens
        const accessToken = jwt.sign(
            { userId: user.id, email: user.email, role: user.role },
            config.jwt.secret,
            { expiresIn: ACCESS_TOKEN_EXPIRY }
        );

        const refreshToken = jwt.sign(
            { userId: user.id, type: 'refresh' },
            config.jwt.refreshSecret,
            { expiresIn: REFRESH_TOKEN_EXPIRY }
        );

        // Store refresh token
        await db.query(
            `INSERT INTO refresh_tokens (user_id, token, expires_at) 
       VALUES ($1, $2, NOW() + INTERVAL '7 days')`,
            [user.id, refreshToken]
        );

        // Get additional user info based on role
        let userInfo = { id: user.id, email: user.email, role: user.role };

        if (user.role === 'student') {
            const studentResult = await db.query(
                `SELECT s.id as student_id, s.roll_number, s.name, c.id as class_id, c.name as class_name
         FROM students s
         JOIN classes c ON s.class_id = c.id
         WHERE s.user_id = $1`,
                [user.id]
            );
            if (studentResult.rows.length > 0) {
                userInfo = { ...userInfo, ...studentResult.rows[0] };
            }
        } else if (user.role === 'teacher') {
            const teacherResult = await db.query(
                'SELECT id as teacher_id, name, employee_id FROM teachers WHERE user_id = $1',
                [user.id]
            );
            if (teacherResult.rows.length > 0) {
                userInfo = { ...userInfo, ...teacherResult.rows[0] };
            }
        }

        // Set refresh token in httpOnly cookie
        res.cookie('refreshToken', refreshToken, {
            httpOnly: true,
            secure: config.env === 'production' || config.env === 'staging',
            sameSite: config.env === 'production' ? 'strict' : 'lax',
            path: '/api/auth',
            maxAge: 7 * 24 * 60 * 60 * 1000, // 7 days
        });

        res.json({
            accessToken,
            user: userInfo,
        });
    } catch (error) {
        console.error('Login error:', error);
        res.status(500).json({ error: 'Login failed' });
    }
}

/**
 * Logout user
 */
async function logout(req, res) {
    try {
        const refreshToken = req.cookies?.refreshToken;

        if (refreshToken) {
            // Remove refresh token from database
            await db.query('DELETE FROM refresh_tokens WHERE token = $1', [refreshToken]);
        }

        // Clear cookie
        res.clearCookie('refreshToken', { path: '/api/auth' });

        res.json({ message: 'Logged out successfully' });
    } catch (error) {
        console.error('Logout error:', error);
        res.status(500).json({ error: 'Logout failed' });
    }
}

/**
 * Refresh access token
 */
async function refresh(req, res) {
    try {
        const refreshToken = req.cookies?.refreshToken;

        if (!refreshToken) {
            return res.status(401).json({ error: 'Refresh token required' });
        }

        // Verify refresh token
        let decoded;
        try {
            decoded = jwt.verify(refreshToken, config.jwt.refreshSecret);
        } catch (error) {
            return res.status(401).json({ error: 'Invalid refresh token' });
        }

        // Check if token exists in database
        const tokenResult = await db.query(
            'SELECT * FROM refresh_tokens WHERE token = $1 AND expires_at > NOW()',
            [refreshToken]
        );

        if (tokenResult.rows.length === 0) {
            return res.status(401).json({ error: 'Refresh token expired or revoked' });
        }

        // Get user
        const userResult = await db.query(
            'SELECT id, email, role, is_active FROM users WHERE id = $1',
            [decoded.userId]
        );

        if (userResult.rows.length === 0 || !userResult.rows[0].is_active) {
            return res.status(401).json({ error: 'User not found or deactivated' });
        }

        const user = userResult.rows[0];

        // Generate new access token
        const accessToken = jwt.sign(
            { userId: user.id, email: user.email, role: user.role },
            config.jwt.secret,
            { expiresIn: ACCESS_TOKEN_EXPIRY }
        );

        res.json({ accessToken });
    } catch (error) {
        console.error('Refresh error:', error);
        res.status(500).json({ error: 'Token refresh failed' });
    }
}

/**
 * Get current user info
 */
async function me(req, res) {
    try {
        const user = req.user;
        let userInfo = { id: user.id, email: user.email, role: user.role };

        if (user.role === 'student') {
            const studentResult = await db.query(
                `SELECT s.id as student_id, s.roll_number, s.name, c.id as class_id, c.name as class_name
         FROM students s
         JOIN classes c ON s.class_id = c.id
         WHERE s.user_id = $1`,
                [user.id]
            );
            if (studentResult.rows.length > 0) {
                userInfo = { ...userInfo, ...studentResult.rows[0] };
            }
        } else if (user.role === 'teacher') {
            const teacherResult = await db.query(
                'SELECT id as teacher_id, name, employee_id FROM teachers WHERE user_id = $1',
                [user.id]
            );
            if (teacherResult.rows.length > 0) {
                userInfo = { ...userInfo, ...teacherResult.rows[0] };
            }
        }

        res.json({ user: userInfo });
    } catch (error) {
        console.error('Me error:', error);
        res.status(500).json({ error: 'Failed to get user info' });
    }
}

/**
 * Hash password utility (for admin use)
 */
async function hashPassword(password) {
    return bcrypt.hash(password, SALT_ROUNDS);
}

module.exports = {
    login,
    logout,
    refresh,
    me,
    hashPassword,
};
