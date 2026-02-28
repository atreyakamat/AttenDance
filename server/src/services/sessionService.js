const db = require('../config/database');
const config = require('../config/environment');
const auditService = require('./auditService');

// Session duration in seconds (90 seconds by default)
const SESSION_DURATION = config.session.durationSeconds;

// Debounce duration to prevent rapid duplicate session creation
const SESSION_CREATION_DEBOUNCE_MS = config.session.creationDebouncMs;

// In-memory debounce cache (for single-server deployment)
const sessionCreationDebounce = new Map();

/**
 * Create a new attendance session with concurrency protection
 * Uses PostgreSQL advisory locks to prevent race conditions
 * 
 * @param {number} timetableEntryId - The timetable entry ID
 * @param {number} teacherId - The teacher creating the session
 * @returns {Object} Created session
 */
async function createSession(timetableEntryId, teacherId) {
    // Check debounce first (fast path)
    const debounceKey = `${timetableEntryId}-${new Date().toISOString().split('T')[0]}`;
    const lastCreation = sessionCreationDebounce.get(debounceKey);
    if (lastCreation && Date.now() - lastCreation < SESSION_CREATION_DEBOUNCE_MS) {
        throw new Error('Please wait a few seconds before starting another session');
    }

    const client = await db.getClient();

    try {
        await client.query('BEGIN');

        // Acquire advisory lock on timetable entry to prevent concurrent session creation
        // Advisory locks are released automatically at transaction end
        await client.query('SELECT pg_advisory_xact_lock($1)', [timetableEntryId]);

        // Verify the timetable entry exists and belongs to this teacher
        const timetableCheck = await client.query(`
      SELECT te.id, te.class_id, te.subject_id, te.classroom_id, te.day_of_week, te.start_time, te.end_time,
             s.name as subject_name, c.name as class_name
      FROM timetable_entries te
      JOIN subjects s ON te.subject_id = s.id
      JOIN classes c ON te.class_id = c.id
      WHERE te.id = $1 AND te.teacher_id = $2
    `, [timetableEntryId, teacherId]);

        if (timetableCheck.rows.length === 0) {
            await client.query('ROLLBACK');
            throw new Error('Timetable entry not found or not assigned to you');
        }

        // Check for cancelled session today
        const cancelledCheck = await client.query(`
      SELECT id FROM cancelled_sessions
      WHERE timetable_entry_id = $1 AND date = CURRENT_DATE
    `, [timetableEntryId]);

        if (cancelledCheck.rows.length > 0) {
            await client.query('ROLLBACK');
            throw new Error('This class has been cancelled for today');
        }

        // Check for holiday today
        const holidayCheck = await client.query(`
      SELECT id FROM holidays WHERE date = CURRENT_DATE
    `);

        if (holidayCheck.rows.length > 0) {
            await client.query('ROLLBACK');
            throw new Error('Cannot start session on a holiday');
        }

        // Check if there's already an active session for this timetable entry today
        const existingSession = await client.query(`
      SELECT id, status, expires_at FROM attendance_sessions
      WHERE timetable_entry_id = $1 
      AND DATE(created_at) = CURRENT_DATE
      FOR UPDATE
    `, [timetableEntryId]);

        if (existingSession.rows.length > 0) {
            const existing = existingSession.rows[0];

            // If session is active, return it (idempotent behavior)
            if (existing.status === 'active' && new Date(existing.expires_at) > new Date()) {
                await client.query('COMMIT');
                const timetable = timetableCheck.rows[0];
                const expires = new Date(existing.expires_at);
                const remainingSeconds = Math.floor((expires - new Date()) / 1000);

                return {
                    id: existing.id,
                    status: 'active',
                    expiresAt: existing.expires_at,
                    subjectName: timetable.subject_name,
                    className: timetable.class_name,
                    duration: SESSION_DURATION,
                    remainingSeconds,
                    alreadyActive: true,
                };
            }

            // Session was already created and closed
            await client.query('ROLLBACK');
            throw new Error('Attendance has already been taken for this class today');
        }

        // Create the session with expiry time
        const expiresAt = new Date(Date.now() + SESSION_DURATION * 1000);

        const result = await client.query(`
      INSERT INTO attendance_sessions (timetable_entry_id, teacher_id, status, expires_at, created_at)
      VALUES ($1, $2, 'active', $3, NOW())
      RETURNING id, status, expires_at, created_at
    `, [timetableEntryId, teacherId, expiresAt]);

        await client.query('COMMIT');

        // Update debounce cache
        sessionCreationDebounce.set(debounceKey, Date.now());

        const session = result.rows[0];
        const timetable = timetableCheck.rows[0];

        // Log session creation
        auditService.logSessionEvent('session_created', {
            sessionId: session.id,
            teacherId,
            timetableEntryId,
            details: {
                subjectName: timetable.subject_name,
                className: timetable.class_name,
                duration: SESSION_DURATION,
            },
        }).catch(() => {});

        return {
            id: session.id,
            status: session.status,
            expiresAt: session.expires_at,
            createdAt: session.created_at,
            subjectName: timetable.subject_name,
            className: timetable.class_name,
            duration: SESSION_DURATION,
            alreadyActive: false,
        };
    } catch (error) {
        await client.query('ROLLBACK');
        throw error;
    } finally {
        client.release();
    }
}

/**
 * Get session by ID with row locking for updates
 * @param {number} sessionId - Session ID
 * @param {boolean} forUpdate - Whether to lock the row
 * @returns {Object|null} Session or null
 */
async function getSession(sessionId, forUpdate = false) {
    const lockClause = forUpdate ? 'FOR UPDATE' : '';
    const result = await db.query(`
    SELECT s.*, te.class_id, te.subject_id, 
           sub.name as subject_name, c.name as class_name
    FROM attendance_sessions s
    JOIN timetable_entries te ON s.timetable_entry_id = te.id
    JOIN subjects sub ON te.subject_id = sub.id
    JOIN classes c ON te.class_id = c.id
    WHERE s.id = $1
    ${lockClause}
  `, [sessionId]);

    return result.rows[0] || null;
}

/**
 * Get active session for a class
 * @param {number} classId - Class ID
 * @returns {Object|null} Active session or null
 */
async function getActiveSessionForClass(classId) {
    const result = await db.query(`
    SELECT s.*, te.subject_id, sub.name as subject_name
    FROM attendance_sessions s
    JOIN timetable_entries te ON s.timetable_entry_id = te.id
    JOIN subjects sub ON te.subject_id = sub.id
    WHERE te.class_id = $1 
    AND s.status = 'active'
    AND s.expires_at > NOW()
    ORDER BY s.created_at DESC
    LIMIT 1
  `, [classId]);

    return result.rows[0] || null;
}

/**
 * Get all active sessions (for monitoring)
 */
async function getAllActiveSessions() {
    const result = await db.query(`
    SELECT s.*, te.class_id, sub.name as subject_name, c.name as class_name,
           t.name as teacher_name
    FROM attendance_sessions s
    JOIN timetable_entries te ON s.timetable_entry_id = te.id
    JOIN subjects sub ON te.subject_id = sub.id
    JOIN classes c ON te.class_id = c.id
    JOIN teachers t ON s.teacher_id = t.id
    WHERE s.status = 'active' AND s.expires_at > NOW()
    ORDER BY s.created_at DESC
  `);

    return result.rows;
}

/**
 * Close expired sessions (called by background job)
 */
async function closeExpiredSessions() {
    const result = await db.query(`
    UPDATE attendance_sessions
    SET status = 'closed', closed_at = NOW()
    WHERE status = 'active' AND expires_at <= NOW()
    RETURNING id
  `);

    if (result.rowCount > 0) {
        auditService.info('sessions_expired', { count: result.rowCount, ids: result.rows.map(r => r.id) });
    }

    return result.rowCount;
}

/**
 * Get session status with detailed info
 * @param {number} sessionId - Session ID
 * @returns {Object} Session status info
 */
async function getSessionStatus(sessionId) {
    const session = await getSession(sessionId);

    if (!session) {
        return { exists: false };
    }

    const now = new Date();
    const expiresAt = new Date(session.expires_at);
    const remainingSeconds = Math.max(0, Math.floor((expiresAt - now) / 1000));

    // Get attendance count
    const countResult = await db.query(`
    SELECT COUNT(*) as count FROM attendance_records WHERE session_id = $1
  `, [sessionId]);

    // Get total students in class
    const totalStudents = await db.query(`
    SELECT COUNT(*) as count FROM students WHERE class_id = $1
  `, [session.class_id]);

    return {
        exists: true,
        id: session.id,
        status: session.status,
        subjectName: session.subject_name,
        className: session.class_name,
        remainingSeconds: session.status === 'active' ? remainingSeconds : 0,
        isActive: session.status === 'active' && remainingSeconds > 0,
        attendanceCount: parseInt(countResult.rows[0].count),
        totalStudents: parseInt(totalStudents.rows[0].count),
        createdAt: session.created_at,
        expiresAt: session.expires_at,
        closedAt: session.closed_at,
    };
}

// Background job to close expired sessions
let expiryCheckInterval = null;

function startExpiryChecker() {
    if (expiryCheckInterval) {
        clearInterval(expiryCheckInterval);
    }

    // Run every 5 seconds for more accurate expiry
    expiryCheckInterval = setInterval(async () => {
        try {
            await closeExpiredSessions();
        } catch (error) {
            auditService.error('expiry_checker_error', { error: error.message });
        }
    }, config.session.expiryCheckIntervalMs);

    auditService.info('expiry_checker_started', { intervalMs: config.session.expiryCheckIntervalMs });
}

function stopExpiryChecker() {
    if (expiryCheckInterval) {
        clearInterval(expiryCheckInterval);
        expiryCheckInterval = null;
    }
}

// Clear old debounce entries periodically
setInterval(() => {
    const now = Date.now();
    for (const [key, time] of sessionCreationDebounce) {
        if (now - time > 60000) { // 1 minute
            sessionCreationDebounce.delete(key);
        }
    }
}, 60000);

module.exports = {
    createSession,
    getSession,
    getActiveSessionForClass,
    getAllActiveSessions,
    closeExpiredSessions,
    getSessionStatus,
    startExpiryChecker,
    stopExpiryChecker,
    SESSION_DURATION,
};
