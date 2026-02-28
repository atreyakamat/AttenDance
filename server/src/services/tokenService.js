const { v4: uuidv4 } = require('uuid');
const db = require('../config/database');
const config = require('../config/environment');
const { calculateConfidence } = require('./confidenceService');
const ledgerService = require('./ledgerService');
const auditService = require('./auditService');

// Token duration in seconds (10 seconds by default)
const TOKEN_DURATION = config.token.durationSeconds;

/**
 * Generate a one-time token for attendance marking
 * Token is bound to: session, student, and requesting IP
 * 
 * @param {number} sessionId - The attendance session ID
 * @param {number} studentId - The student requesting the token
 * @param {string} clientIp - The client's IP address
 * @returns {Object} Token info
 */
async function generateToken(sessionId, studentId, clientIp) {
    const client = await db.getClient();

    try {
        await client.query('BEGIN');

        // Lock the session row to prevent race conditions
        const sessionCheck = await client.query(`
      SELECT s.id, s.status, s.expires_at, te.class_id
      FROM attendance_sessions s
      JOIN timetable_entries te ON s.timetable_entry_id = te.id
      WHERE s.id = $1
      FOR SHARE
    `, [sessionId]);

        if (sessionCheck.rows.length === 0) {
            await client.query('ROLLBACK');
            throw new Error('Session not found');
        }

        const session = sessionCheck.rows[0];

        if (session.status !== 'active') {
            await client.query('ROLLBACK');
            throw new Error('Session is not active');
        }

        if (new Date(session.expires_at) <= new Date()) {
            await client.query('ROLLBACK');
            throw new Error('Session has expired');
        }

        // Verify student belongs to the class
        const studentCheck = await client.query(`
      SELECT s.id FROM students s
      WHERE s.id = $1 AND s.class_id = $2
    `, [studentId, session.class_id]);

        if (studentCheck.rows.length === 0) {
            await client.query('ROLLBACK');
            throw new Error('You are not enrolled in this class');
        }

        // Check if student already marked attendance (idempotent check)
        const existingAttendance = await client.query(`
      SELECT id FROM attendance_records
      WHERE session_id = $1 AND student_id = $2
    `, [sessionId, studentId]);

        if (existingAttendance.rows.length > 0) {
            await client.query('ROLLBACK');
            throw new Error('Attendance already marked');
        }

        // Check for existing valid token (prevent token spam)
        const existingToken = await client.query(`
      SELECT token, expires_at FROM one_time_tokens
      WHERE session_id = $1 AND student_id = $2 AND used = false AND expires_at > NOW()
    `, [sessionId, studentId]);

        if (existingToken.rows.length > 0) {
            // Return existing valid token (idempotent)
            await client.query('COMMIT');
            return {
                token: existingToken.rows[0].token,
                expiresAt: existingToken.rows[0].expires_at,
                duration: TOKEN_DURATION,
                reused: true,
            };
        }

        // Invalidate any expired unused tokens for this student/session
        await client.query(`
      DELETE FROM one_time_tokens
      WHERE session_id = $1 AND student_id = $2 AND used = false
    `, [sessionId, studentId]);

        // Generate new token
        const token = uuidv4();
        const expiresAt = new Date(Date.now() + TOKEN_DURATION * 1000);

        await client.query(`
      INSERT INTO one_time_tokens (token, session_id, student_id, client_ip, expires_at, used, created_at)
      VALUES ($1, $2, $3, $4, $5, false, NOW())
    `, [token, sessionId, studentId, clientIp, expiresAt]);

        await client.query('COMMIT');

        return {
            token,
            expiresAt,
            duration: TOKEN_DURATION,
            reused: false,
        };
    } catch (error) {
        await client.query('ROLLBACK');
        throw error;
    } finally {
        client.release();
    }
}

/**
 * Validate and consume a one-time token with idempotent attendance creation
 * If attendance already exists, returns success without error (idempotent)
 * 
 * @param {string} token - The token to validate
 * @param {number} studentId - The student using the token
 * @param {string} clientIp - The client's current IP
 * @param {boolean} biometricConfirmed - Whether biometric was confirmed
 * @returns {Object} Result data
 */
async function validateAndConsumeToken(token, studentId, clientIp, biometricConfirmed = false) {
    const client = await db.getClient();

    try {
        await client.query('BEGIN');

        // Lock the token row and fetch it
        const result = await client.query(`
      SELECT t.*, s.status as session_status, s.expires_at as session_expires_at, te.class_id
      FROM one_time_tokens t
      JOIN attendance_sessions s ON t.session_id = s.id
      JOIN timetable_entries te ON s.timetable_entry_id = te.id
      WHERE t.token = $1
      FOR UPDATE
    `, [token]);

        if (result.rows.length === 0) {
            await client.query('ROLLBACK');
            throw new Error('Invalid token');
        }

        const tokenData = result.rows[0];

        // Validate token ownership
        if (tokenData.student_id !== studentId) {
            await client.query('ROLLBACK');
            throw new Error('Token does not belong to you');
        }

        // Check if attendance already exists (idempotent handling)
        const existingAttendance = await client.query(`
      SELECT id, marked_at FROM attendance_records
      WHERE session_id = $1 AND student_id = $2
    `, [tokenData.session_id, studentId]);

        if (existingAttendance.rows.length > 0) {
            // Already marked - return success (idempotent)
            await client.query('COMMIT');
            return {
                sessionId: tokenData.session_id,
                studentId: studentId,
                alreadyMarked: true,
                markedAt: existingAttendance.rows[0].marked_at,
            };
        }

        // Validate token not already used
        if (tokenData.used) {
            await client.query('ROLLBACK');
            throw new Error('Token already used');
        }

        // Validate token not expired
        if (new Date(tokenData.expires_at) <= new Date()) {
            await client.query('ROLLBACK');
            throw new Error('Token expired');
        }

        // Validate session still active
        if (tokenData.session_status !== 'active') {
            await client.query('ROLLBACK');
            throw new Error('Session is no longer active');
        }

        if (new Date(tokenData.session_expires_at) <= new Date()) {
            await client.query('ROLLBACK');
            throw new Error('Session has expired');
        }

        // Log IP mismatch but don't fail
        if (tokenData.client_ip !== clientIp) {
            console.warn(`IP mismatch: token created with ${tokenData.client_ip}, used with ${clientIp}`);
        }

        // Mark token as used
        await client.query(`
      UPDATE one_time_tokens
      SET used = true, used_at = NOW()
      WHERE token = $1
    `, [token]);

        // Calculate confidence score
        const sessionInfo = await client.query(`
      SELECT ats.created_at as session_created, ats.expires_at as session_expires,
             (SELECT COUNT(*) FROM attendance_records WHERE session_id = ats.id) as marked_count,
             (SELECT COUNT(*) FROM students WHERE class_id = te.class_id) as total_students
      FROM attendance_sessions ats
      JOIN timetable_entries te ON ats.timetable_entry_id = te.id
      WHERE ats.id = $1
    `, [tokenData.session_id]);

        const sInfo = sessionInfo.rows[0];
        const now = new Date();
        const confidenceResult = calculateConfidence({
            sessionCreatedAt: sInfo.session_created,
            sessionExpiresAt: sInfo.session_expires,
            markedAt: now,
            clientIp,
            isDemoMode: false,
            activeStudentCount: parseInt(sInfo.marked_count),
            totalStudents: parseInt(sInfo.total_students),
        });

        // Create immutable ledger entry
        const ledgerEntry = await ledgerService.createLedgerEntry(client, {
            sessionId: tokenData.session_id,
            studentId,
            ipAddress: clientIp,
            biometricConfirmed,
            confidenceScore: confidenceResult.overall,
            confidenceBreakdown: confidenceResult,
        });

        // Update session marked count
        await client.query(`
      UPDATE attendance_sessions SET total_marked = COALESCE(total_marked, 0) + 1
      WHERE id = $1
    `, [tokenData.session_id]);

        await client.query('COMMIT');

        // Log attendance event asynchronously
        auditService.logAttendanceEvent('attendance_marked', {
            sessionId: tokenData.session_id,
            studentId,
            ip: clientIp,
            details: {
                confidence: confidenceResult.overall,
                tier: confidenceResult.tier,
                recordHash: ledgerEntry.record_hash,
            },
        }).catch(() => {});

        return {
            sessionId: tokenData.session_id,
            studentId: studentId,
            attendanceId: ledgerEntry.id,
            markedAt: ledgerEntry.marked_at,
            alreadyMarked: false,
            confidence: {
                score: confidenceResult.overall,
                tier: confidenceResult.tier,
                breakdown: confidenceResult.breakdown,
            },
        };
    } catch (error) {
        await client.query('ROLLBACK');
        throw error;
    } finally {
        client.release();
    }
}

/**
 * Clean up expired tokens (can be run periodically)
 */
async function cleanupExpiredTokens() {
    const result = await db.query(`
    DELETE FROM one_time_tokens
    WHERE expires_at < NOW() AND used = false
  `);

    return result.rowCount;
}

module.exports = {
    generateToken,
    validateAndConsumeToken,
    cleanupExpiredTokens,
    TOKEN_DURATION,
};
